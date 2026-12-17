import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useExpansoesDeDominio from './useExpansoesDeDominio';
import { enviarParaFeed } from '../services/firebase-sync';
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
const feeds = () => enviarParaFeed.mock.calls.map(c => c[0].texto);
const meu = () => useStore.getState().minhaFicha.poderes.find(p => p.id === 'e1');

function preparar({ minha, personagens = {}, isMestre = false, cena = 'c1' }) {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: minha, personagens, cenario: { ativa: cena }, isMestre, userLogado: 'u1', mesaCriador: 'u1', avisosAcao: [] });
}

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('useExpansoesDeDominio', () => {
    it('abre a area na posicao do dono e anuncia no feed', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }) });
        renderHook(() => useExpansoesDeDominio());
        const a = meu().expansaoAtiva;
        expect(a).toMatchObject({ cenaId: 'c1', x: 5, y: 5, z: 0 });
        expect(a.raio).toBeGreaterThanOrEqual(10);
        expect(a.atingidos).toContain('Heroi');
        expect(feeds().filter(t => /abriu/.test(t))).toHaveLength(1);
    });
    it('Aberta abre com raio ao menos o dobro da base', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item({ expansao: { tipo: 'aberta', areaBase: 10 } })] }) });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.raio).toBeGreaterThanOrEqual(20);
    });
    it('nao abre mais de uma vez em re-renders (um unico aviso no feed)', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }) });
        const { rerender } = renderHook(() => useExpansoesDeDominio());
        rerender(); rerender();
        act(() => { useStore.setState({ personagens: { Outro: ficha(50, 50) } }); });
        expect(feeds().filter(t => /abriu/.test(t))).toHaveLength(1);
    });
    it('sem posicao na cena ativa: avisa e nao abre', () => {
        preparar({ minha: { bio: {}, posicoes: {}, poderes: [item()] } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva).toBeUndefined();
        const avisos = useStore.getState().avisosAcao;
        expect(avisos).toHaveLength(1);
        expect(avisos[0].texto).toMatch(/Mapa/);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('o aviso de fora do mapa nao se repete', () => {
        preparar({ minha: { bio: {}, posicoes: {}, poderes: [item()] } });
        const { rerender } = renderHook(() => useExpansoesDeDominio());
        rerender();
        act(() => { useStore.setState({ cenario: { ativa: 'c1', x: 1 } }); });
        expect(useStore.getState().avisosAcao).toHaveLength(1);
    });
    it('item desligado nao abre nada', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item({ ativa: false })] }) });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva).toBeUndefined();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('ignora itens que nao sao Expansao', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item({ categoria: 'poder' })] }) });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva).toBeUndefined();
    });
    it('aplica os efeitos de entrada uma vez em cada inimigo dentro; fora e aliado ficam de fora', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }), personagens: { Vilao: npc(6, 6), Chefe: npc(60, 60), Aliado: ficha(5, 6) } });
        const { rerender } = renderHook(() => useExpansoesDeDominio());
        expect(aplicarEfeitosDaHabilidade).toHaveBeenCalledTimes(1);
        expect(aplicarEfeitosDaHabilidade.mock.calls[0][0].alvos).toEqual(['Vilao']);
        expect(meu().expansaoAtiva.atingidos).toEqual(expect.arrayContaining(['Heroi', 'Vilao']));
        expect(feeds().some(t => /atingiu Vilao/.test(t))).toBe(true);
        rerender(); rerender();
        act(() => { useStore.setState({ personagens: { ...useStore.getState().personagens } }); });
        expect(aplicarEfeitosDaHabilidade).toHaveBeenCalledTimes(1);
    });
    it('inimigo que entra depois e atingido so ele', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }), personagens: { Vilao: npc(6, 6), Chefe: npc(60, 60) } });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.getState().updateFichaAlvo('Chefe', f => { f.posicoes.c1 = { x: 7, y: 7, z: 0 }; }); });
        expect(aplicarEfeitosDaHabilidade).toHaveBeenCalledTimes(2);
        expect(aplicarEfeitosDaHabilidade.mock.calls[1][0].alvos).toEqual(['Chefe']);
    });
    it('copia remota antiga sem atingidos nao repete os efeitos', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }), personagens: { Vilao: npc(6, 6) } });
        renderHook(() => useExpansoesDeDominio());
        expect(aplicarEfeitosDaHabilidade).toHaveBeenCalledTimes(1);
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].expansaoAtiva.atingidos = []; }); });
        expect(aplicarEfeitosDaHabilidade).toHaveBeenCalledTimes(1);
    });
    it('copia remota antiga sem a area nao reabre com outro registro nem repete o aviso', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }) });
        renderHook(() => useExpansoesDeDominio());
        const original = meu().expansaoAtiva;
        act(() => { useStore.getState().updateFicha(f => { delete f.poderes[0].expansaoAtiva; }); });
        expect(meu().expansaoAtiva).toMatchObject({ em: original.em, raio: original.raio });
        expect(feeds().filter(t => /abriu/.test(t))).toHaveLength(1);
    });
    it('sem efeitos de entrada configurados nao aplica nada', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item({ expansao: { tipo: 'fechada' } })] }), personagens: { Vilao: npc(6, 6) } });
        renderHook(() => useExpansoesDeDominio());
        expect(aplicarEfeitosDaHabilidade).not.toHaveBeenCalled();
    });
    it('desfaz ao trocar de cena: desliga o item e avisa', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }) });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.setState({ cenario: { ativa: 'c2' } }); });
        expect(meu().ativa).toBe(false);
        expect(meu().expansaoAtiva).toBeUndefined();
        expect(feeds().some(t => /se desfez.*cena/.test(t))).toBe(true);
    });
    it('desfaz quando o dono e derrotado (Vida 0)', () => {
        preparar({ minha: ficha(5, 5, { vida: { atual: 10 }, poderes: [item()] }) });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.getState().updateFicha(f => { f.vida.atual = 0; }); });
        expect(meu().ativa).toBe(false);
        expect(meu().expansaoAtiva).toBeUndefined();
        expect(feeds().some(t => /se desfez.*derrotado/.test(t))).toBe(true);
    });
    it('desfaz quando o dono fica Inconsciente', () => {
        preparar({ minha: ficha(5, 5, { vida: { atual: 10 }, poderes: [item()] }) });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.getState().updateFicha(f => { f.condicoes = [{ id: 'inconsciente', stacks: 1 }]; }); });
        expect(meu().ativa).toBe(false);
    });
    it('continuaAposDerrota mantem a area', () => {
        preparar({ minha: ficha(5, 5, { vida: { atual: 10 }, poderes: [item({ expansao: { continuaAposDerrota: true } })] }) });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.getState().updateFicha(f => { f.vida.atual = 0; }); });
        expect(meu().ativa).toBe(true);
        expect(meu().expansaoAtiva).toBeTruthy();
    });
    it('limpa o registro quando o item e desligado', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }) });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva).toBeTruthy();
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].ativa = false; }); });
        expect(meu().expansaoAtiva).toBeUndefined();
    });
    it('religar depois de desligar abre uma area nova', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item()] }) });
        renderHook(() => useExpansoesDeDominio());
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].ativa = false; }); });
        act(() => { useStore.getState().updateFicha(f => { f.poderes[0].ativa = true; }); });
        expect(meu().expansaoAtiva).toBeTruthy();
        expect(feeds().filter(t => /abriu/.test(t))).toHaveLength(2);
    });
    it('Expansao de NPC so e processada pelo Mestre', () => {
        const p = { Vilao: npc(8, 8, { poderes: [item()] }) };
        preparar({ minha: ficha(5, 5), personagens: p, isMestre: false });
        const { unmount } = renderHook(() => useExpansoesDeDominio());
        expect(useStore.getState().personagens.Vilao.poderes[0].expansaoAtiva).toBeUndefined();
        unmount();
        preparar({ minha: ficha(5, 5), personagens: { Vilao: npc(8, 8, { poderes: [item()] }) }, isMestre: true });
        renderHook(() => useExpansoesDeDominio());
        const a = useStore.getState().personagens.Vilao.poderes[0].expansaoAtiva;
        expect(a).toMatchObject({ cenaId: 'c1', x: 8, y: 8, controlador: 'u1' });
        expect(feeds().some(t => /Vilao abriu/.test(t))).toBe(true);
    });
    it('jogador comum nunca mexe na Expansao de outro jogador', () => {
        preparar({ minha: ficha(5, 5), personagens: { Aliado: ficha(8, 8, { poderes: [item()] }) }, isMestre: true });
        renderHook(() => useExpansoesDeDominio());
        expect(useStore.getState().personagens.Aliado.poderes[0].expansaoAtiva).toBeUndefined();
    });
});
