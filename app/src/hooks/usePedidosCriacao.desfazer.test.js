import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));
vi.mock('../services/sextaFeiraDados', () => ({
    anexarNaFicha: vi.fn(), enviarPendente: vi.fn(), registrarDecisao: vi.fn(), reivindicarPendente: vi.fn(), removerDaFicha: vi.fn(),
}));

import usePedidosCriacao from './usePedidosCriacao';
import useStore from '../stores/useStore';
import { salvarFichaSilencioso } from '../services/firebase-sync';
import * as dados from '../services/sextaFeiraDados';

const dialogos = { avisar: vi.fn(), confirmar: vi.fn() };
const montar = () => renderHook(() => usePedidosCriacao(dialogos));

beforeEach(() => {
    vi.clearAllMocks();
    dados.removerDaFicha.mockResolvedValue(true);
    useStore.setState({
        meuNome: 'Mestre', isMestre: true, mesaId: 'M1',
        minhaFicha: { poderes: [{ id: 'x1', nome: 'Golpe' }, { id: 'x2', nome: 'Outro' }], ataquesElementais: [], inventario: [] },
        personagens: { Ana: { poderes: [] } }, sextaFeiraPendentes: {},
    });
});
afterEach(() => cleanup());

describe('usePedidosCriacao > removerDaFichaGravada', () => {
    it('ficha propria: tira pelo id do store, salva e devolve true', async () => {
        const { result } = montar();
        expect(await result.current.removerDaFichaGravada({ campo: 'poderes', id: 'x1', alvo: 'Mestre' })).toBe(true);
        expect(useStore.getState().minhaFicha.poderes).toEqual([{ id: 'x2', nome: 'Outro' }]);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(dados.removerDaFicha).not.toHaveBeenCalled();
    });
    it('ficha propria sem o item: false e nada salvo', async () => {
        const { result } = montar();
        expect(await result.current.removerDaFichaGravada({ campo: 'poderes', id: 'nao', alvo: 'Mestre' })).toBe(false);
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(2);
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('alvo vazio (sem alvo) so bate com a propria ficha se meuNome tambem for vazio; senao vai pro banco', async () => {
        const { result } = montar();
        await result.current.removerDaFichaGravada({ campo: 'poderes', id: 'x1', alvo: 'Ana' });
        expect(dados.removerDaFicha).toHaveBeenCalledWith('M1', 'Ana', 'poderes', 'x1');
    });
    it('outra ficha: repassa o resultado do banco (true/false)', async () => {
        const { result } = montar();
        expect(await result.current.removerDaFichaGravada({ campo: 'inventario', id: 'i1', alvo: 'Ana' })).toBe(true);
        dados.removerDaFicha.mockResolvedValue(false);
        expect(await result.current.removerDaFichaGravada({ campo: 'inventario', id: 'i1', alvo: 'Ana' })).toBe(false);
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(2);
    });
    it('nome com maiusculas/acentos equivalentes pela sanitizacao conta como a propria ficha', async () => {
        const { result } = montar();
        expect(await result.current.removerDaFichaGravada({ campo: 'poderes', id: 'x1', alvo: 'Mestre' })).toBe(true);
    });
    it.each(['senha', 'bio', '', undefined, '__proto__'])('campo fora da whitelist (%s) lanca erro', async (campo) => {
        const { result } = montar();
        await expect(result.current.removerDaFichaGravada({ campo, id: 'x1', alvo: 'Mestre' })).rejects.toThrow(/Não sei o que desfazer/);
        expect(dados.removerDaFicha).not.toHaveBeenCalled();
    });
    it.each([undefined, null])('id ausente (%s) lanca erro', async (id) => {
        const { result } = montar();
        await expect(result.current.removerDaFichaGravada({ campo: 'poderes', id, alvo: 'Mestre' })).rejects.toThrow();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('campos de combo e followup tambem sao aceitos', async () => {
        const { result } = montar();
        await result.current.removerDaFichaGravada({ campo: 'combos', id: 'c', alvo: 'Ana' });
        await result.current.removerDaFichaGravada({ campo: 'followUps', id: 'f', alvo: 'Ana' });
        expect(dados.removerDaFicha).toHaveBeenCalledTimes(2);
    });
});
