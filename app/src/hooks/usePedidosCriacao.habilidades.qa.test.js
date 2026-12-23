import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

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
import { normalizarPoder } from '../core/sextaFeiraCriacao';

const dialogos = { avisar: vi.fn(), confirmar: vi.fn() };
const montar = () => renderHook(() => usePedidosCriacao(dialogos));
const sharingan = () => normalizarPoder({ nome: 'Sharingan', categoria: 'ocular', habilidades: [{ nome: 'Genjutsu' }, { nome: 'Ver Fraquezas', tipo: 'bonus' }] }).objeto;

beforeEach(() => {
    vi.clearAllMocks();
    dados.anexarNaFicha.mockResolvedValue();
    dados.removerDaFicha.mockResolvedValue(true);
    useStore.setState({
        meuNome: 'Mestre', isMestre: true, mesaId: 'M1', minhaFicha: { poderes: [{ id: 'velho', nome: 'Outro' }], ataquesElementais: [], inventario: [] },
        personagens: { Ana: { poderes: [] } }, sextaFeiraPendentes: {},
    });
});
afterEach(() => cleanup());

describe('Poder com habilidades de dentro', () => {
    it('ficha própria: grava 3 itens, devolve ids e o desfazer tira só eles', async () => {
        const { result } = montar();
        let g;
        await act(async () => { g = await result.current.gravarNaFicha({ tipo: 'poder', objeto: sharingan(), alvo: 'Mestre' }); });
        const poderes = useStore.getState().minhaFicha.poderes;
        expect(poderes.map(p => p.nome)).toEqual(['Outro', 'Sharingan', 'Genjutsu', 'Ver Fraquezas']);
        expect(poderes[1].habilidades).toBeUndefined();
        expect(g.ids).toEqual(poderes.slice(1).map(p => p.id));
        expect(g.id).toBe(g.ids[0]);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        let ok;
        await act(async () => { ok = await result.current.removerDaFichaGravada(g); });
        expect(ok).toBe(true);
        expect(useStore.getState().minhaFicha.poderes.map(p => p.id)).toEqual(['velho']);
        expect(await result.current.removerDaFichaGravada(g)).toBe(false);
    });
    it('desfazer depois de apagar o Poder à mão ainda tira as habilidades', async () => {
        const { result } = montar();
        let g;
        await act(async () => { g = await result.current.gravarNaFicha({ tipo: 'poder', objeto: sharingan(), alvo: 'Mestre' }); });
        act(() => { useStore.getState().updateFicha((f) => { f.poderes = f.poderes.filter(p => p.id !== g.id); }); });
        await act(async () => { expect(await result.current.removerDaFichaGravada(g)).toBe(true); });
        expect(useStore.getState().minhaFicha.poderes.map(p => p.id)).toEqual(['velho']);
    });
    it('outro jogador: uma chamada com a lista; desfazer manda todos os ids', async () => {
        const { result } = montar();
        const g = await result.current.gravarNaFicha({ tipo: 'poder', objeto: sharingan(), alvo: 'Ana' });
        expect(dados.anexarNaFicha).toHaveBeenCalledTimes(1);
        const itens = dados.anexarNaFicha.mock.calls[0][3];
        expect(itens.map(i => i.nome)).toEqual(['Sharingan', 'Genjutsu', 'Ver Fraquezas']);
        await result.current.removerDaFichaGravada(g);
        expect(dados.removerDaFicha).toHaveBeenCalledWith('M1', 'Ana', 'poderes', g.ids);
    });
    it('sem habilidades: objeto único e sem ids', async () => {
        const { result } = montar();
        const g = await result.current.gravarNaFicha({ tipo: 'poder', objeto: { nome: 'Simples' }, alvo: 'Ana' });
        expect(Array.isArray(dados.anexarNaFicha.mock.calls[0][3])).toBe(false);
        expect(g.ids).toBeUndefined();
        await result.current.removerDaFichaGravada(g);
        expect(dados.removerDaFicha).toHaveBeenCalledWith('M1', 'Ana', 'poderes', g.id);
    });
});
