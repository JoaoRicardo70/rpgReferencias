import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
    ref: vi.fn(), push: vi.fn(), update: vi.fn(), onValue: vi.fn(), query: vi.fn(), orderByKey: vi.fn(), limitToLast: vi.fn(),
    runTransaction: vi.fn(), auth: { currentUser: null },
}));
vi.mock('firebase/database', () => ({
    ref: h.ref, push: h.push, update: h.update, onValue: h.onValue, query: h.query, orderByKey: h.orderByKey,
    limitToLast: h.limitToLast, runTransaction: h.runTransaction,
}));
vi.mock('./firebase-config', () => ({ db: { fake: true }, auth: h.auth }));
vi.mock('./firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));

import useStore from '../stores/useStore';
import { concederPrestigioEmLote } from './prestigioMestre';
import { registrarPrestigio, acompanharHistoricoPrestigio, mudarMotivoPrestigio } from './prestigioHistorico';

const CAMINHO = 'mesas/mesa1/prestigioHistorico';
const gravados = () => h.push.mock.calls.map(c => c[1]);
const avisos = () => useStore.getState().avisosAcao;
const remoto = (valores) => h.runTransaction.mockImplementation(async (r, fn) => ({ committed: fn(valores[r.path.split('/')[3]]) !== undefined }));
const assentar = () => new Promise(r => setTimeout(r, 0));

beforeEach(() => {
    vi.clearAllMocks();
    h.auth.currentUser = { email: 'mestre@multiverso.rpg' };
    h.ref.mockImplementation((db, path) => ({ path }));
    h.push.mockImplementation(() => Promise.resolve());
    h.update.mockImplementation(() => Promise.resolve());
    h.query.mockImplementation((r, ...c) => ({ ...r, c }));
    h.orderByKey.mockReturnValue('porChave');
    h.limitToLast.mockImplementation(n => `ultimos:${n}`);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    useStore.setState({
        isMestre: true, meuNome: 'Heroi', mesaId: 'mesa1', minhaFicha: { prestigioPontosDisponiveis: 2 }, avisosAcao: [],
        personagens: { Vilao: { prestigioPontosDisponiveis: 4 }, Aliado: {}, Goblin: { prestigioPontosDisponiveis: 1 } },
    });
    remoto({ Vilao: 4, Aliado: 0, Goblin: 1 });
});
afterEach(() => vi.restoreAllMocks());

describe('lote grava no histórico', () => {
    it('vários personagens: um registro por personagem, com o motivo, no caminho certo', async () => {
        const r = await concederPrestigioEmLote(['Heroi', 'Vilao', 'Aliado'], 5, { motivo: 'combate', detalhe: '  arena  ' });
        expect(r).toEqual({ feitos: ['Heroi', 'Vilao', 'Aliado'], falhas: [] });
        expect(h.push.mock.calls.every(c => c[0].path === CAMINHO)).toBe(true);
        expect(gravados().map(x => [x.personagem, x.antes, x.depois, x.delta])).toEqual([['Heroi', 2, 7, 5], ['Vilao', 4, 9, 5], ['Aliado', 0, 5, 5]]);
        gravados().forEach(x => expect(x).toMatchObject({ origem: 'lote', motivo: 'combate', detalhe: 'arena', por: 'mestre' }));
    });
    it('registra cada um logo depois de receber, antes do próximo', async () => {
        const vistos = [];
        h.runTransaction.mockImplementation(async (r, fn) => { vistos.push(h.push.mock.calls.length); fn(1); return { committed: true }; });
        await concederPrestigioEmLote(['Vilao', 'Aliado', 'Goblin'], 1);
        expect(vistos).toEqual([0, 1, 2]);
    });
    it('push que nunca resolve (sem conexão) não trava o lote', async () => {
        h.push.mockImplementation(() => new Promise(() => {}));
        const r = await concederPrestigioEmLote(['Heroi', 'Vilao', 'Aliado'], 1);
        expect(r).toEqual({ feitos: ['Heroi', 'Vilao', 'Aliado'], falhas: [] });
        expect(h.push).toHaveBeenCalledTimes(3);
    });
    it('mesa muda no meio: os que faltam viram falha e o registro fica na mesa do início', async () => {
        h.runTransaction.mockImplementation(async (r, fn) => { fn(4); useStore.setState({ mesaId: 'mesa2' }); return { committed: true }; });
        const r = await concederPrestigioEmLote(['Vilao', 'Heroi', 'Aliado'], 1);
        expect(r).toEqual({ feitos: ['Vilao'], falhas: ['Heroi', 'Aliado'] });
        expect(h.runTransaction).toHaveBeenCalledTimes(1);
        expect(h.push.mock.calls.map(c => c[0].path)).toEqual([CAMINHO]);
        expect(useStore.getState().minhaFicha.prestigioPontosDisponiveis).toBe(2);
    });
    it('tirar além do que há: delta real; quem já está em 0 não gera registro', async () => {
        const r = await concederPrestigioEmLote(['Goblin', 'Aliado'], -10);
        expect(r.feitos).toEqual(['Goblin', 'Aliado']);
        expect(gravados()).toHaveLength(1);
        expect(gravados()[0]).toMatchObject({ personagem: 'Goblin', delta: -1, antes: 1, depois: 0 });
    });
    it('transação repetida com valores diferentes: vale a última tentativa', async () => {
        h.runTransaction.mockImplementation(async (r, fn) => { fn(4); fn(10); return { committed: true }; });
        await concederPrestigioEmLote(['Vilao'], 5);
        expect(gravados()).toHaveLength(1);
        expect(gravados()[0]).toMatchObject({ antes: 10, depois: 15, delta: 5 });
    });
    it('falha parcial: só registra quem recebeu', async () => {
        h.runTransaction.mockImplementation(async (r, fn) => {
            if (r.path.includes('Vilao')) throw { code: 'PERMISSION_DENIED' };
            if (r.path.includes('Goblin')) return { committed: false };
            fn(0); return { committed: true };
        });
        const r = await concederPrestigioEmLote(['Vilao', 'Goblin', 'Aliado', 'Fulano'], 2);
        expect(r.falhas).toEqual(['Vilao', 'Goblin', 'Fulano']);
        expect(gravados().map(x => x.personagem)).toEqual(['Aliado']);
    });
    it('falha do push (rejeição ou erro síncrono) não vira falha dos pontos e avisa', async () => {
        h.push.mockRejectedValueOnce({ code: 'PERMISSION_DENIED' }).mockImplementationOnce(() => { throw new Error('x'); });
        const r = await concederPrestigioEmLote(['Heroi', 'Vilao'], 1);
        await assentar();
        expect(r).toEqual({ feitos: ['Heroi', 'Vilao'], falhas: [] });
        expect(avisos().map(a => a.tipo)).toEqual(['alerta', 'alerta']);
        expect(avisos().map(a => a.texto).join(' ')).toMatch(/Heroi.*histórico não|Vilao.*histórico não/);
    });
    it('`por` é a conta logada, não o personagem (NPC) aberto', async () => {
        useStore.setState({ meuNome: 'Goblin' });
        await concederPrestigioEmLote(['Goblin', 'Vilao'], 1);
        expect(gravados().map(x => x.por)).toEqual(['mestre', 'mestre']);
    });
    it('sem conta logada cai no personagem atual', async () => {
        h.auth.currentUser = null;
        await concederPrestigioEmLote(['Vilao'], 1);
        expect(gravados()[0].por).toBe('Heroi');
    });
    it('não-mestre não muda nem grava', async () => {
        useStore.setState({ isMestre: false });
        await concederPrestigioEmLote(['Heroi', 'Vilao'], 5);
        expect(h.push).not.toHaveBeenCalled();
        expect(h.runTransaction).not.toHaveBeenCalled();
    });
});

describe('registrarPrestigio', () => {
    it('nome sanitizado', async () => {
        await registrarPrestigio({ personagem: 'Her.oi/#1', antes: 0, depois: 1 }, { origem: 'ficha' });
        expect(gravados()[0].personagem).toBe('Her_oi__1');
    });
    it('sem mudança ou sem mudança alguma: true e nada gravado', async () => {
        expect(await registrarPrestigio(undefined)).toBe(true);
        expect(await registrarPrestigio({ personagem: 'Heroi', antes: 3, depois: 3 })).toBe(true);
        expect(h.push).not.toHaveBeenCalled();
    });
    it('sem mesa: false e avisa', async () => {
        useStore.setState({ mesaId: null });
        expect(await registrarPrestigio({ personagem: 'Heroi', antes: 0, depois: 3 })).toBe(false);
        expect(h.push).not.toHaveBeenCalled();
        expect(avisos()).toHaveLength(1);
    });
    it('sucesso resolve true sem aviso', async () => {
        expect(await registrarPrestigio({ personagem: 'Heroi', antes: 0, depois: 3 })).toBe(true);
        expect(avisos()).toHaveLength(0);
    });
});

describe('acompanhar', () => {
    it('consulta os últimos N por chave, entrega {} sem dados, devolve o cancelamento e repassa erro', () => {
        const parar = vi.fn();
        h.onValue.mockReturnValue(parar);
        const cb = vi.fn(); const falha = vi.fn();
        expect(acompanharHistoricoPrestigio(cb, 50, falha)).toBe(parar);
        const [q, ok, erro] = h.onValue.mock.calls[0];
        expect(q).toEqual({ path: CAMINHO, c: ['porChave', 'ultimos:50'] });
        ok({ val: () => null });
        expect(cb).toHaveBeenCalledWith({});
        erro('e');
        expect(falha).toHaveBeenCalledWith('e');
    });
    it('não-mestre ou sem mesa não lê', () => {
        useStore.setState({ isMestre: false });
        expect(() => acompanharHistoricoPrestigio(vi.fn())()).not.toThrow();
        useStore.setState({ isMestre: true, mesaId: null });
        acompanharHistoricoPrestigio(vi.fn())();
        expect(h.onValue).not.toHaveBeenCalled();
    });
});

describe('mudarMotivo', () => {
    it('só envia motivo e detalhe (números nunca mudam)', async () => {
        expect(await mudarMotivoPrestigio('-a', { motivo: 'missao', detalhe: 'resgate', delta: 999, depois: 999, personagem: 'Vilao' })).toBe(true);
        expect(h.update).toHaveBeenCalledWith({ path: `${CAMINHO}/-a` }, { motivo: 'missao', detalhe: 'resgate' });
    });
    it('limpar motivo envia null', async () => {
        await mudarMotivoPrestigio('-a', { motivo: '', detalhe: ' ' });
        expect(h.update.mock.calls[0][1]).toEqual({ motivo: null, detalhe: null });
    });
    it('falha, sem id e não-mestre devolvem false', async () => {
        h.update.mockRejectedValueOnce(new Error('x'));
        expect(await mudarMotivoPrestigio('-a', {})).toBe(false);
        h.update.mockClear();
        expect(await mudarMotivoPrestigio('', {})).toBe(false);
        useStore.setState({ isMestre: false });
        expect(await mudarMotivoPrestigio('-a', {})).toBe(false);
        expect(h.update).not.toHaveBeenCalled();
    });
});
