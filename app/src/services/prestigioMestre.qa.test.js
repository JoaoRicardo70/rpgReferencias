import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ runTransaction: vi.fn(), ref: vi.fn((db, path) => ({ path })), push: vi.fn(() => Promise.resolve()) }));
vi.mock('firebase/database', () => ({ ref: h.ref, runTransaction: h.runTransaction, push: h.push }));
vi.mock('./firebase-config', () => ({ db: { fake: true }, auth: null }));
vi.mock('./firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));

import useStore from '../stores/useStore';
import { salvarFichaSilencioso } from './firebase-sync';
import { MARCA_FANTASMA } from '../core/ilusoes';
import { concederPrestigioEmLote } from './prestigioMestre';

// Simula o Firebase: roda o updater com o valor remoto e confirma.
const simular = (remotos = {}) => h.runTransaction.mockImplementation(async (r, fn) => {
    const v = fn(remotos[r.path]);
    return { committed: v !== undefined, snapshot: { val: () => v } };
});

function preparar(extra = {}) {
    useStore.setState({
        isMestre: true, meuNome: 'Heroi', mesaId: 'mesa1',
        minhaFicha: { prestigioPontosDisponiveis: 2 },
        personagens: { Vilao: { prestigioPontosDisponiveis: 4 }, Aliado: {} }, ...extra,
    });
}
beforeEach(() => { vi.clearAllMocks(); h.ref.mockImplementation((db, path) => ({ path })); preparar(); simular(); });
afterEach(() => vi.restoreAllMocks());

describe('concederPrestigioEmLote', () => {
    it('não-mestre: não faz nada', async () => {
        preparar({ isMestre: false });
        const r = await concederPrestigioEmLote(['Vilao'], 5);
        expect(r).toEqual({ feitos: [], falhas: [] });
        expect(h.runTransaction).not.toHaveBeenCalled();
    });
    it('delta 0 / inválido / nomes não-array: nada', async () => {
        expect(await concederPrestigioEmLote(['Vilao'], 0)).toEqual({ feitos: [], falhas: [] });
        expect(await concederPrestigioEmLote(['Vilao'], 'x')).toEqual({ feitos: [], falhas: [] });
        expect(await concederPrestigioEmLote(null, 3)).toEqual({ feitos: [], falhas: [] });
        expect(h.runTransaction).not.toHaveBeenCalled();
    });
    it('própria ficha: updateFicha + salvar com debounce, sem transação', async () => {
        const r = await concederPrestigioEmLote(['Heroi'], 3);
        expect(r).toEqual({ feitos: ['Heroi'], falhas: [] });
        expect(useStore.getState().minhaFicha.prestigioPontosDisponiveis).toBe(5);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(h.runTransaction).not.toHaveBeenCalled();
    });
    it('própria ficha: tirar não passa de 0', async () => {
        await concederPrestigioEmLote(['Heroi'], -50);
        expect(useStore.getState().minhaFicha.prestigioPontosDisponiveis).toBe(0);
    });
    it('própria ficha com nome que precisa de sanitização', async () => {
        preparar({ meuNome: 'Her.oi' });
        const r = await concederPrestigioEmLote(['Her_oi'], 1);
        expect(r.feitos).toEqual(['Her_oi']);
        expect(h.runTransaction).not.toHaveBeenCalled();
    });
    it('outro personagem: transação no caminho certo, applyLocally false', async () => {
        simular({ 'mesas/mesa1/personagens/Vilao/prestigioPontosDisponiveis': 10 });
        const r = await concederPrestigioEmLote(['Vilao'], 5);
        expect(r).toEqual({ feitos: ['Vilao'], falhas: [] });
        const [refArg, fn, opts] = h.runTransaction.mock.calls[0];
        expect(refArg.path).toBe('mesas/mesa1/personagens/Vilao/prestigioPontosDisponiveis');
        expect(opts).toEqual({ applyLocally: false });
        expect(fn(10)).toBe(15);
        expect(fn(1)).toBe(6);
    });
    it('transação: tirar mais do que tem dá 0', async () => {
        await concederPrestigioEmLote(['Vilao'], -99);
        expect(h.runTransaction.mock.calls[0][1](3)).toBe(0);
    });
    it('valor remoto ausente usa o valor conhecido do store', async () => {
        await concederPrestigioEmLote(['Vilao'], 2);
        const fn = h.runTransaction.mock.calls[0][1];
        expect(fn(null)).toBe(6);
        expect(fn(undefined)).toBe(6);
    });
    it('valor ausente e personagem sumiu: aborta (undefined) e vira falha', async () => {
        useStore.setState({ personagens: { Vilao: { prestigioPontosDisponiveis: 4 } } });
        h.runTransaction.mockImplementation(async (r, fn) => {
            useStore.setState({ personagens: {} });
            const v = fn(null);
            return { committed: v !== undefined };
        });
        const r = await concederPrestigioEmLote(['Vilao'], 2);
        expect(r).toEqual({ feitos: [], falhas: ['Vilao'] });
    });
    it('personagem fora do store: falha sem transação', async () => {
        const r = await concederPrestigioEmLote(['Fulano'], 2);
        expect(r).toEqual({ feitos: [], falhas: ['Fulano'] });
        expect(h.runTransaction).not.toHaveBeenCalled();
    });
    it('sem mesaId: falha', async () => {
        preparar({ mesaId: null });
        const r = await concederPrestigioEmLote(['Vilao'], 2);
        expect(r.falhas).toEqual(['Vilao']);
    });
    it('ignora nomes fantasma de ilusão', async () => {
        const fantasma = `Vilao${MARCA_FANTASMA}`;
        useStore.setState({ personagens: { Vilao: {}, [fantasma]: {} } });
        const r = await concederPrestigioEmLote([fantasma], 2);
        expect(r).toEqual({ feitos: [], falhas: [] });
        expect(h.runTransaction).not.toHaveBeenCalled();
    });
    it('erro na transação vira falha e não interrompe os demais', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        h.runTransaction.mockRejectedValueOnce({ code: 'PERMISSION_DENIED' });
        const r = await concederPrestigioEmLote(['Vilao', 'Aliado'], 1);
        expect(r).toEqual({ feitos: ['Aliado'], falhas: ['Vilao'] });
    });
    it('transação não confirmada (committed false) é falha', async () => {
        h.runTransaction.mockResolvedValue({ committed: false });
        const r = await concederPrestigioEmLote(['Vilao'], 1);
        expect(r.falhas).toEqual(['Vilao']);
    });
    it('retorno undefined da transação é falha', async () => {
        h.runTransaction.mockResolvedValue(undefined);
        expect((await concederPrestigioEmLote(['Vilao'], 1)).falhas).toEqual(['Vilao']);
    });
    it('nomes duplicados e vazios são processados uma vez só', async () => {
        const r = await concederPrestigioEmLote(['Vilao', 'Vilao', '', null], 1);
        expect(r.feitos).toEqual(['Vilao']);
        expect(h.runTransaction).toHaveBeenCalledTimes(1);
    });
    it('lote misto: própria + outros', async () => {
        const r = await concederPrestigioEmLote(['Heroi', 'Vilao', 'Aliado'], 1);
        expect(r.feitos).toEqual(['Heroi', 'Vilao', 'Aliado']);
        expect(h.runTransaction).toHaveBeenCalledTimes(2);
    });
    it('delta fracionário é truncado', async () => {
        await concederPrestigioEmLote(['Heroi'], 2.9);
        expect(useStore.getState().minhaFicha.prestigioPontosDisponiveis).toBe(4);
    });
});
