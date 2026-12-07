import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)),
    salvarCamposPersonagem: vi.fn(), aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

import { salvarCenarioCompleto } from './firebase-sync';
import useStore from '../stores/useStore';
import { adicionarFeedFalso, removerFeedFalso } from './ilusoes';
import { LIMITE_FEED_FALSO } from '../core/ilusoes';

const il = (extra = {}) => ({ id: 'i1', usuario: 'Itachi', poderId: 'p1', poderNome: 'Tsukuyomi', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1, alvos: [{ nome: 'Naruto', estado: 'oculta', cd: 10 }, { nome: 'Sasuke', estado: 'pendente', cd: 12 }], ...extra });
const ff = (id, extra = {}) => ({ id, texto: `linha ${id}`, criadoEm: 1, ...extra });
const gravado = () => salvarCenarioCompleto.mock.calls.at(-1)[0];
const cheio = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, ff(`k${i}`)]));
const poe = (ilusao) => useStore.setState({ cenario: { ativa: 'c1', outro: 'x', ilusoes: { i1: ilusao } } });

beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({ cenario: {}, personagens: {} });
});

describe('services/ilusoes etapa 3 - feed falso', () => {
    it('adicionarFeedFalso grava feedFalso como MAPA por id sem mexer em alvos/mapa/mensagens', async () => {
        const mapa = { e1: { id: 'e1', tipo: 'esconder', quem: 'Sakura', cena: 'c1' } };
        const mensagens = { m1: { id: 'm1', texto: 'x', sentido: 'audicao' } };
        poe(il({ extra: 7, mapa, mensagens }));
        expect(await adicionarFeedFalso('i1', ff('f1'))).toBe(true);
        const c = gravado();
        expect(c.outro).toBe('x');
        const g = c.ilusoes.i1;
        expect(Array.isArray(g.feedFalso)).toBe(false);
        expect(g.feedFalso).toEqual({ f1: ff('f1') });
        expect(g.extra).toBe(7);
        expect(g.mapa).toEqual(mapa);
        expect(g.mensagens).toEqual(mensagens);
        expect(Object.keys(g.alvos).sort()).toEqual(['Naruto', 'Sasuke']);
        expect(g.alvos.Naruto.estado).toBe('oculta');
    });
    it('acumula linhas e nao muta o store', async () => {
        poe(il({ feedFalso: { f1: ff('f1') } }));
        await adicionarFeedFalso('i1', ff('f2'));
        expect(Object.keys(gravado().ilusoes.i1.feedFalso).sort()).toEqual(['f1', 'f2']);
        expect(useStore.getState().cenario.ilusoes.i1.feedFalso).toEqual({ f1: ff('f1') });
    });
    it('feedFalso legado em lista e tratado como vazio', async () => {
        poe(il({ feedFalso: [ff('velho')] }));
        await adicionarFeedFalso('i1', ff('f1'));
        expect(gravado().ilusoes.i1.feedFalso).toEqual({ f1: ff('f1') });
    });
    it('respeita LIMITE_FEED_FALSO (cheio nao grava; um a menos grava)', async () => {
        poe(il({ feedFalso: cheio(LIMITE_FEED_FALSO) }));
        expect(await adicionarFeedFalso('i1', ff('novo'))).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        poe(il({ feedFalso: cheio(LIMITE_FEED_FALSO - 1) }));
        expect(await adicionarFeedFalso('i1', ff('novo'))).toBe(true);
        expect(Object.keys(gravado().ilusoes.i1.feedFalso)).toHaveLength(LIMITE_FEED_FALSO);
    });
    it('entrada nula/undefined nao grava; ilusao inexistente nao grava', async () => {
        poe(il());
        expect(await adicionarFeedFalso('i1', null)).toBe(false);
        expect(await adicionarFeedFalso('i1', undefined)).toBe(false);
        expect(await adicionarFeedFalso('zz', ff('f1'))).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('mesmo id sobrescreve sem crescer', async () => {
        poe(il({ feedFalso: { f1: ff('f1') } }));
        await adicionarFeedFalso('i1', ff('f1', { texto: 'novo' }));
        expect(gravado().ilusoes.i1.feedFalso).toEqual({ f1: ff('f1', { texto: 'novo' }) });
    });
    it('removerFeedFalso tira so aquela; ao esvaziar apaga o campo', async () => {
        const mapa = { e1: { id: 'e1', tipo: 'esconder', quem: 'Sakura', cena: 'c1' } };
        poe(il({ mapa, feedFalso: { f1: ff('f1'), f2: ff('f2') } }));
        await removerFeedFalso('i1', 'f1');
        expect(gravado().ilusoes.i1.feedFalso).toEqual({ f2: ff('f2') });
        poe(il({ mapa, feedFalso: { f1: ff('f1') } }));
        await removerFeedFalso('i1', 'f1');
        const g = gravado().ilusoes.i1;
        expect('feedFalso' in g).toBe(false);
        expect(g.mapa).toEqual(mapa);
        expect(Object.keys(g.alvos)).toHaveLength(2);
    });
    it('remover linha inexistente / sem campo / ilusao inexistente nao grava', async () => {
        poe(il({ feedFalso: { f1: ff('f1') } }));
        expect(await removerFeedFalso('i1', 'nada')).toBe(false);
        expect(await removerFeedFalso('zz', 'f1')).toBe(false);
        poe(il());
        expect(await removerFeedFalso('i1', 'f1')).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
});
