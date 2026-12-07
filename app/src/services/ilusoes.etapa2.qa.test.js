import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)),
    salvarCamposPersonagem: vi.fn(), aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

import { salvarCenarioCompleto } from './firebase-sync';
import useStore from '../stores/useStore';
import { adicionarEfeitoMapa, removerEfeitoMapa, adicionarMensagemIlusao, removerMensagemIlusao } from './ilusoes';
import { LIMITE_EFEITOS_MAPA, LIMITE_MENSAGENS_ILUSAO } from '../core/ilusoes';

const il = (extra = {}) => ({ id: 'i1', usuario: 'Itachi', poderId: 'p1', poderNome: 'Tsukuyomi', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1, alvos: [{ nome: 'Naruto', estado: 'oculta', cd: 10 }, { nome: 'Sasuke', estado: 'pendente', cd: 12 }], ...extra });
const ef = (id, extra = {}) => ({ id, tipo: 'esconder', quem: 'Sakura', cena: 'c1', criadoEm: 1, ...extra });
const ms = (id, extra = {}) => ({ id, texto: `t${id}`, sentido: 'audicao', criadoEm: 1, ...extra });
const gravado = () => salvarCenarioCompleto.mock.calls.at(-1)[0];
const cheio = (fn, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, fn(`k${i}`)]));
const poe = (ilusao, extra = {}) => useStore.setState({ cenario: { ativa: 'c1', outro: 'x', ilusoes: { i1: ilusao }, ...extra } });

beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({ cenario: {}, personagens: {} });
});

describe('services/ilusoes etapa 2 - efeitos do Mapa', () => {
    it('adicionarEfeitoMapa grava mapa como MAPA por id, sem mexer em outros campos nem em alvos', async () => {
        poe(il({ extra: 7 }));
        expect(await adicionarEfeitoMapa('i1', ef('e1'))).toBe(true);
        const c = gravado();
        expect(c.ativa).toBe('c1');
        expect(c.outro).toBe('x');
        const g = c.ilusoes.i1;
        expect(Array.isArray(g.mapa)).toBe(false);
        expect(g.mapa).toEqual({ e1: ef('e1') });
        expect(g.extra).toBe(7);
        expect(g.rank).toBe(5);
        expect(Object.keys(g.alvos).sort()).toEqual(['Naruto', 'Sasuke']);
        expect(g.alvos.Naruto.estado).toBe('oculta');
        expect(g.mensagens).toBeUndefined();
    });
    it('acumula efeitos e nao muta o store', async () => {
        poe(il({ mapa: { e1: ef('e1') } }));
        await adicionarEfeitoMapa('i1', ef('e2', { quem: 'Ino' }));
        expect(Object.keys(gravado().ilusoes.i1.mapa).sort()).toEqual(['e1', 'e2']);
        expect(useStore.getState().cenario.ilusoes.i1.mapa).toEqual({ e1: ef('e1') });
    });
    it('mapa legado em lista e tratado como vazio (nao quebra)', async () => {
        poe(il({ mapa: [ef('velho')] }));
        await adicionarEfeitoMapa('i1', ef('e1'));
        expect(gravado().ilusoes.i1.mapa).toEqual({ e1: ef('e1') });
    });
    it('respeita LIMITE_EFEITOS_MAPA (cheio => nao grava; um a menos => grava)', async () => {
        poe(il({ mapa: cheio(ef, LIMITE_EFEITOS_MAPA) }));
        expect(await adicionarEfeitoMapa('i1', ef('novo'))).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        poe(il({ mapa: cheio(ef, LIMITE_EFEITOS_MAPA - 1) }));
        expect(await adicionarEfeitoMapa('i1', ef('novo'))).toBe(true);
        expect(Object.keys(gravado().ilusoes.i1.mapa)).toHaveLength(LIMITE_EFEITOS_MAPA);
    });
    it('efeito nulo/undefined nao grava; ilusao inexistente nao grava', async () => {
        poe(il());
        expect(await adicionarEfeitoMapa('i1', null)).toBe(false);
        expect(await adicionarEfeitoMapa('i1', undefined)).toBe(false);
        expect(await adicionarEfeitoMapa('zz', ef('e1'))).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('removerEfeitoMapa tira so aquele; ao esvaziar apaga o campo mapa', async () => {
        poe(il({ mapa: { e1: ef('e1'), e2: ef('e2') } }));
        await removerEfeitoMapa('i1', 'e1');
        expect(gravado().ilusoes.i1.mapa).toEqual({ e2: ef('e2') });
        poe(il({ mapa: { e1: ef('e1') } }));
        await removerEfeitoMapa('i1', 'e1');
        const g = gravado().ilusoes.i1;
        expect('mapa' in g).toBe(false);
        expect(Object.keys(g.alvos)).toHaveLength(2);
    });
    it('remover efeito inexistente / sem mapa / ilusao inexistente nao grava', async () => {
        poe(il({ mapa: { e1: ef('e1') } }));
        expect(await removerEfeitoMapa('i1', 'nada')).toBe(false);
        expect(await removerEfeitoMapa('zz', 'e1')).toBe(false);
        poe(il());
        expect(await removerEfeitoMapa('i1', 'e1')).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('remover efeito nao mexe nas mensagens', async () => {
        poe(il({ mapa: { e1: ef('e1') }, mensagens: { m1: ms('m1') } }));
        await removerEfeitoMapa('i1', 'e1');
        expect(gravado().ilusoes.i1.mensagens).toEqual({ m1: ms('m1') });
    });
});

describe('services/ilusoes etapa 2 - mensagens dos sentidos', () => {
    it('adicionarMensagemIlusao grava mensagens como mapa por id sem mexer no resto', async () => {
        poe(il({ mapa: { e1: ef('e1') } }));
        expect(await adicionarMensagemIlusao('i1', ms('m1'))).toBe(true);
        const g = gravado().ilusoes.i1;
        expect(Array.isArray(g.mensagens)).toBe(false);
        expect(g.mensagens).toEqual({ m1: ms('m1') });
        expect(g.mapa).toEqual({ e1: ef('e1') });
        expect(Object.keys(g.alvos).sort()).toEqual(['Naruto', 'Sasuke']);
        expect(gravado().outro).toBe('x');
    });
    it('respeita LIMITE_MENSAGENS_ILUSAO', async () => {
        poe(il({ mensagens: cheio(ms, LIMITE_MENSAGENS_ILUSAO) }));
        expect(await adicionarMensagemIlusao('i1', ms('novo'))).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        poe(il({ mensagens: cheio(ms, LIMITE_MENSAGENS_ILUSAO - 1) }));
        expect(await adicionarMensagemIlusao('i1', ms('novo'))).toBe(true);
        expect(Object.keys(gravado().ilusoes.i1.mensagens)).toHaveLength(LIMITE_MENSAGENS_ILUSAO);
    });
    it('mensagem nula nao grava', async () => {
        poe(il());
        expect(await adicionarMensagemIlusao('i1', null)).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('removerMensagemIlusao tira so a escolhida e apaga o campo quando vazio', async () => {
        poe(il({ mensagens: { m1: ms('m1'), m2: ms('m2') } }));
        await removerMensagemIlusao('i1', 'm2');
        expect(gravado().ilusoes.i1.mensagens).toEqual({ m1: ms('m1') });
        poe(il({ mensagens: { m1: ms('m1') } }));
        await removerMensagemIlusao('i1', 'm1');
        expect('mensagens' in gravado().ilusoes.i1).toBe(false);
    });
    it('remover mensagem inexistente nao grava', async () => {
        poe(il({ mensagens: { m1: ms('m1') } }));
        expect(await removerMensagemIlusao('i1', 'x')).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('limites sao independentes entre mapa e mensagens', async () => {
        poe(il({ mapa: cheio(ef, LIMITE_EFEITOS_MAPA) }));
        expect(await adicionarMensagemIlusao('i1', ms('m1'))).toBe(true);
    });
});
