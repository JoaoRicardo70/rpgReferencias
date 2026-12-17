import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useExpansoesDeDominio from './useExpansoesDeDominio';
import { enviarParaFeed, salvarFirebaseImediato } from '../services/firebase-sync';
import { criarTotem, removerTotem } from '../services/expansaoAcoes';
import { aplicarEfeitosDaHabilidade } from '../services/habilidadesEfeitos';

// QA - etapa 4: Disputa de Expansoes no hook.

vi.mock('../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
}));
vi.mock('../services/expansaoAcoes', () => ({
    criarTotem: vi.fn(() => Promise.resolve(true)),
    removerTotem: vi.fn(() => Promise.resolve(true)),
    apagarTentativasDe: vi.fn(),
}));
vi.mock('../services/habilidadesEfeitos', async (orig) => {
    const real = await orig();
    return { ...real, aplicarEfeitosDaHabilidade: vi.fn(() => ({ textos: ['ok'], textosMestre: [] })) };
});
vi.mock('../core/danoProporcional', async (orig) => {
    const real = await orig();
    return { ...real, getVidaMaxExibidaFicha: vi.fn(() => 200) };
});
vi.mock('../core/gavetaNpc', async (orig) => {
    const real = await orig();
    return { ...real, getVidaMaxBrutaNpc: vi.fn(() => 1000) };
});
// O Poder Calculado de cada ficha de teste vem de __p.
vi.mock('../core/disputaPoder', async (orig) => {
    const real = await orig();
    return { ...real, getPoderDeEntidade: vi.fn((f) => (f && f.__p !== undefined ? f.__p : null)) };
});

const efeitos = { dano: { valor: '10' } };
const item = (tipo = 'fechada', extra = {}) => ({ id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansao: { tipo, areaBase: 10, ...(extra.efeitos ? { efeitosInimigos: efeitos } : {}) }, ...extra.item });
const ficha = (x, y, extra = {}) => ({ bio: {}, posicoes: { c1: { x, y, z: 0 } }, poderes: [], ...extra });
const feeds = () => enviarParaFeed.mock.calls.map(c => c[0].texto);
const meu = () => useStore.getState().minhaFicha.poderes.find(p => p.id === 'e1');
const aberta = (id, nome, extra = {}, tipo = 'fechada') => ({
    id, nome, categoria: 'expansao', ativa: true, expansao: { tipo, areaBase: 10 },
    expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 10, em: 2, atingidos: [], barreira: { dentro: { max: 200, atual: 200 }, fora: { max: 100, atual: 100 }, invertida: false }, ...extra },
});

function preparar({ minha, personagens = {}, isMestre = false }) {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: minha, personagens, cenario: { ativa: 'c1' }, isMestre, userLogado: 'u1', mesaCriador: 'u1', avisosAcao: [] });
}

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('Disputa: Poder gravado ao abrir', () => {
    it('grava ativa.poder com o Poder Calculado do dono', () => {
        preparar({ minha: ficha(5, 5, { __p: 123, poderes: [item()] }) });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.poder).toBe(123);
    });
    it('Poder desconhecido ou zero nao grava o campo', () => {
        preparar({ minha: ficha(5, 5, { __p: 0, poderes: [item()] }) });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva).toBeTruthy();
        expect(meu().expansaoAtiva.poder).toBeUndefined();
    });
});

describe('Disputa: abrir dentro de uma Expansao mais forte', () => {
    it('1.5x ou mais: nao abre, desliga sem registro nem Totem e avisa no feed', () => {
        const chefe = ficha(6, 6, { isNPC: true, __p: 150, poderes: [aberta('x1', 'Cemiterio', { poder: 150 }, 'aberta')] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [item('aberta')] }), personagens: { Chefe: chefe } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva).toBeUndefined();
        expect(meu().ativa).toBe(false);
        expect(criarTotem).not.toHaveBeenCalled();
        const f = feeds();
        expect(f.filter(t => /tentou abrir.*sobrepujada/.test(t))).toHaveLength(1);
        expect(f.some(t => /Heroi abriu/.test(t))).toBe(false);
        expect(f.join('\n')).toMatch(/Cemiterio.*Chefe/);
    });
    it('nao repete o aviso em re-renders', () => {
        const chefe = ficha(6, 6, { isNPC: true, __p: 300, poderes: [aberta('x1', 'Cemiterio', { poder: 300 })] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [item()] }), personagens: { Chefe: chefe } });
        const { rerender } = renderHook(() => useExpansoesDeDominio());
        rerender(); rerender();
        act(() => { useStore.setState({ personagens: { ...useStore.getState().personagens } }); });
        expect(feeds().filter(t => /tentou abrir/.test(t))).toHaveLength(1);
    });
    it('mais forte e abre normalmente dentro de uma mais fraca (a fraca e que se desfaz depois)', () => {
        const fraco = ficha(6, 6, { isNPC: true, __p: 100, poderes: [aberta('x1', 'Cemiterio', { poder: 100 })] });
        preparar({ minha: ficha(5, 5, { __p: 150, poderes: [item()] }), personagens: { Chefe: fraco } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().ativa).toBe(true);
        expect(meu().expansaoAtiva).toBeTruthy();
        expect(feeds().some(t => /tentou abrir/.test(t))).toBe(false);
    });
    it('Poder parecido: abre normalmente', () => {
        const chefe = ficha(6, 6, { isNPC: true, __p: 120, poderes: [aberta('x1', 'Cemiterio', { poder: 120 })] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [item()] }), personagens: { Chefe: chefe } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().ativa).toBe(true);
        expect(meu().expansaoAtiva.poder).toBe(100);
    });
    it('areas que nao se cruzam: abre normalmente mesmo com Poder bem menor', () => {
        const chefe = ficha(90, 90, { isNPC: true, __p: 1000, poderes: [aberta('x1', 'Cemiterio', { poder: 1000, x: 90, y: 90 })] });
        preparar({ minha: ficha(5, 5, { __p: 1, poderes: [item()] }), personagens: { Chefe: chefe } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().ativa).toBe(true);
    });
    it('Poder 0 do dono: abre mesmo dentro de uma Expansao enorme (colisao)', () => {
        const chefe = ficha(6, 6, { isNPC: true, __p: 1e6, poderes: [aberta('x1', 'Cemiterio', { poder: 1e6 })] });
        preparar({ minha: ficha(5, 5, { __p: 0, poderes: [item()] }), personagens: { Chefe: chefe } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().ativa).toBe(true);
    });
});

describe('Disputa: Expansao ja aberta e sobrepujada', () => {
    it('se desfaz com a linha "foi sobrepujada" e limpa o registro', () => {
        const chefe = ficha(6, 6, { isNPC: true, __p: 300, poderes: [aberta('x1', 'Cemiterio', { poder: 300 })] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [aberta('e1', 'Dominio', { poder: 100 })] }), personagens: { Chefe: chefe } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().ativa).toBe(false);
        expect(meu().expansaoAtiva).toBeUndefined();
        expect(feeds().filter(t => /Dominio.*foi sobrepujada pela Expansão Cemiterio de Chefe/.test(t))).toHaveLength(1);
    });
    it('desfaz quando o Poder superior chega depois (nova Expansao entra)', () => {
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [aberta('e1', 'Dominio', { poder: 100 })] }), personagens: {} });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().ativa).toBe(true);
        act(() => { useStore.setState({ personagens: { Chefe: ficha(6, 6, { isNPC: true, __p: 150, poderes: [aberta('x1', 'Cemiterio', { poder: 150 })] }) } }); });
        expect(meu().ativa).toBe(false);
    });
    it('a mais forte permanece aberta', () => {
        const fraco = ficha(6, 6, { isNPC: true, __p: 100, poderes: [aberta('x1', 'Cemiterio', { poder: 100 })] });
        preparar({ minha: ficha(5, 5, { __p: 150, poderes: [aberta('e1', 'Dominio', { poder: 150 })] }), personagens: { Chefe: fraco } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().ativa).toBe(true);
        expect(meu().expansaoAtiva).toBeTruthy();
        expect(feeds().some(t => /sobrepujada/.test(t))).toBe(false);
    });
    it('usa ativa.poder gravado e nao o Poder vivo', () => {
        const chefe = ficha(6, 6, { isNPC: true, __p: 1, poderes: [aberta('x1', 'Cemiterio', { poder: 300 })] }); // vivo cai para 1
        preparar({ minha: ficha(5, 5, { __p: 100000, poderes: [aberta('e1', 'Dominio', { poder: 100 })] }), personagens: { Chefe: chefe } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().ativa).toBe(false);
    });
});

describe('Disputa: colisao', () => {
    const cenarioColisao = () => {
        const vilao = ficha(6, 6, { isNPC: true, __p: 110, poderes: [aberta('e1', 'Cemiterio', { poder: 110, em: 9 })] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [aberta('e1', 'Dominio', { poder: 100, em: 1 })] }), personagens: { Vilao: vilao } });
    };
    it('grava ativa.colisao com a chave da outra e anuncia uma vez', () => {
        cenarioColisao();
        renderHook(() => useExpansoesDeDominio());
        expect(meu().ativa).toBe(true);
        expect(meu().expansaoAtiva.colisao).toEqual(['e1|9']);
        expect(feeds().filter(t => /colidem/.test(t))).toHaveLength(1);
        expect(feeds().find(t => /colidem/.test(t))).toMatch(/Dominio \(Heroi\).*Cemiterio \(Vilao\)/);
    });
    it('nao regrava nem reanuncia em re-renders', () => {
        cenarioColisao();
        const { rerender } = renderHook(() => useExpansoesDeDominio());
        const gravacoes = salvarFirebaseImediato.mock.calls.length;
        rerender(); rerender();
        act(() => { useStore.setState({ personagens: { ...useStore.getState().personagens } }); });
        act(() => { useStore.setState({ minhaFicha: { ...useStore.getState().minhaFicha } }); });
        expect(salvarFirebaseImediato.mock.calls.length).toBe(gravacoes);
        expect(feeds().filter(t => /colidem/.test(t))).toHaveLength(1);
        expect(meu().expansaoAtiva.colisao).toEqual(['e1|9']);
    });
    it('so o app da chave menor anuncia', () => {
        // Chave de Heroi (e1|9) > chave do Vilao (e1|1): Heroi grava mas nao anuncia.
        const vilao = ficha(6, 6, { isNPC: true, __p: 110, poderes: [aberta('e1', 'Cemiterio', { poder: 110, em: 1 })] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [aberta('e1', 'Dominio', { poder: 100, em: 9 })] }), personagens: { Vilao: vilao } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.colisao).toEqual(['e1|1']);
        expect(feeds().filter(t => /colidem/.test(t))).toHaveLength(0);
    });
    it('limpa a colisao quando a outra Expansao some', () => {
        cenarioColisao();
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.colisao).toEqual(['e1|9']);
        act(() => { useStore.setState({ personagens: {} }); });
        expect(meu().expansaoAtiva.colisao).toEqual([]);
    });
    it('areas que nao se cruzam nao geram colisao', () => {
        const vilao = ficha(90, 90, { isNPC: true, __p: 100, poderes: [aberta('e1', 'Cemiterio', { poder: 100, x: 90, y: 90, em: 9 })] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [aberta('e1', 'Dominio', { poder: 100, em: 1 })] }), personagens: { Vilao: vilao } });
        renderHook(() => useExpansoesDeDominio());
        expect(meu().expansaoAtiva.colisao).toBeUndefined();
        expect(feeds().some(t => /colidem/.test(t))).toBe(false);
    });
});

describe('Disputa: efeitos de entrada', () => {
    const minhaComEfeitos = () => aberta('e1', 'Dominio', { poder: 100, em: 1 });
    const comEfeitos = (p) => ({ ...p, expansao: { ...p.expansao, efeitosInimigos: efeitos } });
    it('pula o dono colidente na primeira execucao (antes de o outro lado gravar colisao) e atinge os demais', () => {
        const vilao = ficha(6, 6, { isNPC: true, __p: 110, poderes: [aberta('e1', 'Cemiterio', { poder: 110, em: 9 })] });
        const chefe = ficha(7, 7, { isNPC: true, __p: 5 });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [comEfeitos(minhaComEfeitos())] }), personagens: { Vilao: vilao, Chefe: chefe } });
        renderHook(() => useExpansoesDeDominio());
        expect(aplicarEfeitosDaHabilidade).toHaveBeenCalledTimes(1);
        expect(aplicarEfeitosDaHabilidade.mock.calls[0][0].alvos).toEqual(['Chefe']);
        expect(feeds().some(t => /atingiu Vilao/.test(t))).toBe(false);
    });
    it('o dono colidente continua poupado em re-renders e nao e atingido depois', () => {
        const vilao = ficha(6, 6, { isNPC: true, __p: 110, poderes: [aberta('e1', 'Cemiterio', { poder: 110, em: 9 })] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [comEfeitos(minhaComEfeitos())] }), personagens: { Vilao: vilao } });
        const { rerender } = renderHook(() => useExpansoesDeDominio());
        rerender();
        act(() => { useStore.setState({ personagens: { ...useStore.getState().personagens } }); });
        expect(aplicarEfeitosDaHabilidade).not.toHaveBeenCalled();
    });
    it('respeita colisao ja gravada pelo outro lado', () => {
        const vilao = ficha(6, 6, { isNPC: true, __p: 110, poderes: [aberta('e1', 'Cemiterio', { poder: 110, em: 9, colisao: ['e1|1'] })] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [comEfeitos(minhaComEfeitos())] }), personagens: { Vilao: vilao } });
        renderHook(() => useExpansoesDeDominio());
        expect(aplicarEfeitosDaHabilidade).not.toHaveBeenCalled();
    });
    it('hostil dentro sem Expansao e atingido normalmente com colisao presente', () => {
        const vilao = ficha(6, 6, { isNPC: true, __p: 110, poderes: [aberta('e1', 'Cemiterio', { poder: 110, em: 9 })] });
        const chefe = ficha(7, 7, { isNPC: true });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [comEfeitos(minhaComEfeitos())] }), personagens: { Vilao: vilao, Chefe: chefe } });
        renderHook(() => useExpansoesDeDominio());
        expect(feeds().some(t => /atingiu Chefe/.test(t))).toBe(true);
    });
    it('sem colisao (area distante do outro dono): hostil dono de Expansao dentro e atingido', () => {
        const vilao = ficha(6, 6, { isNPC: true, __p: 110, poderes: [aberta('e1', 'Cemiterio', { poder: 110, em: 9, x: 90, y: 90, raio: 2 })] });
        preparar({ minha: ficha(5, 5, { __p: 100, poderes: [comEfeitos(minhaComEfeitos())] }), personagens: { Vilao: vilao } });
        renderHook(() => useExpansoesDeDominio());
        expect(aplicarEfeitosDaHabilidade.mock.calls[0][0].alvos).toEqual(['Vilao']);
    });
});
