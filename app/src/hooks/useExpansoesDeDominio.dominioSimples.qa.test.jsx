import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useExpansoesDeDominio from './useExpansoesDeDominio';
import { aplicarEfeitosDaHabilidade } from '../services/habilidadesEfeitos';

vi.mock('../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
}));
vi.mock('../services/habilidadesEfeitos', async (orig) => {
    const real = await orig();
    return { ...real, aplicarEfeitosDaHabilidade: vi.fn(() => ({ textos: ['ok'], textosMestre: [] })) };
});

const efeitos = { dano: { valor: '10' } };
const item = (extra = {}) => ({ id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansao: { tipo: 'fechada', areaBase: 10, efeitosInimigos: efeitos }, ...extra });
const ficha = (x, y, extra = {}) => ({ bio: {}, posicoes: { c1: { x, y, z: 0 } }, poderes: [], ...extra });
const npc = (x, y, extra = {}) => ficha(x, y, { isNPC: true, ...extra });
const dsItem = (extra = {}) => ({ id: 'd1', nome: 'Barreira', categoria: 'habilidade', ativa: true, dominioSimples: { raio: 2 }, ...extra });

function preparar({ minha, personagens = {} }) {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: minha, personagens, cenario: { ativa: 'c1' }, isMestre: false, userLogado: 'u1', mesaCriador: 'u1', avisosAcao: [] });
}
beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('useExpansoesDeDominio e Dominio Simples', () => {
    it('alvo com Dominio Simples ligado nao recebe os efeitos de entrada', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }), personagens: { Vilao: npc(6, 6, { poderes: [dsItem()] }) } });
        renderHook(() => useExpansoesDeDominio());
        expect(aplicarEfeitosDaHabilidade).not.toHaveBeenCalled();
    });
    it('protegido nao e afetado, mas outro inimigo dentro e', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }), personagens: { Vilao: npc(6, 6, { poderes: [dsItem()] }), Chefe: npc(7, 7) } });
        renderHook(() => useExpansoesDeDominio());
        expect(aplicarEfeitosDaHabilidade).toHaveBeenCalledTimes(1);
        expect(aplicarEfeitosDaHabilidade.mock.calls[0][0].alvos).toEqual(['Chefe']);
    });
    it('quando desliga o Dominio Simples, e atingido depois (uma unica vez)', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }), personagens: { Vilao: npc(6, 6, { poderes: [dsItem()] }) } });
        renderHook(() => useExpansoesDeDominio());
        expect(aplicarEfeitosDaHabilidade).not.toHaveBeenCalled();
        act(() => { useStore.getState().updateFichaAlvo('Vilao', f => { f.poderes[0].ativa = false; }); });
        expect(aplicarEfeitosDaHabilidade).toHaveBeenCalledTimes(1);
        expect(aplicarEfeitosDaHabilidade.mock.calls[0][0].alvos).toEqual(['Vilao']);
        act(() => { useStore.getState().updateFichaAlvo('Vilao', f => { f.poderes[0].ativa = true; }); });
        act(() => { useStore.getState().updateFichaAlvo('Vilao', f => { f.poderes[0].ativa = false; }); });
        expect(aplicarEfeitosDaHabilidade).toHaveBeenCalledTimes(1);
    });
});
