import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)),
    salvarCamposPersonagem: vi.fn(), aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

import { salvarCenarioCompleto } from './firebase-sync';
import useStore from '../stores/useStore';
import { gravarIlusoes, adicionarIlusao, atualizarIlusao, removerIlusao, avisarIlusoesDoDano } from './ilusoes';
import { LIMITE_ILUSOES, quebrarAlvo } from '../core/ilusoes';
import { gravarDanoEmPersonagem } from './danoAlvo';

const il = (id = 'i1', alvos, extra = {}) => ({ id, usuario: 'Itachi', poderId: 'p1', poderNome: 'Tsukuyomi', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1, alvos: alvos || [{ nome: 'Naruto Uzumaki', estado: 'oculta', cd: 10 }, { nome: 'Sasuke', estado: 'pendente', cd: 12 }], ...extra });
const personagens = (ativa = true) => ({ Itachi: { poderes: [{ id: 'p1', nome: 'Tsukuyomi', ativa }] } });
const gravado = () => salvarCenarioCompleto.mock.calls.at(-1)[0];

beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({ cenario: { ativa: 'c1' }, personagens: personagens() });
});

describe('services/ilusoes - gravacao', () => {
    it('adicionarIlusao grava alvos como MAPA por nome sanitizado e preserva o resto do cenario', async () => {
        const ok = await adicionarIlusao(il('i1', [{ nome: 'Naruto.Uzumaki', estado: 'oculta', cd: 10 }, { nome: 'Sasuke', estado: 'oculta', cd: 9 }]));
        expect(ok).toBe(true);
        const c = gravado();
        expect(c.ativa).toBe('c1');
        const alvos = c.ilusoes.i1.alvos;
        expect(Array.isArray(alvos)).toBe(false);
        expect(Object.keys(alvos).sort()).toEqual(['Naruto_Uzumaki', 'Sasuke']);
        
        expect(Object.values(alvos).map(a => a.nome).sort()).toEqual(['Naruto.Uzumaki', 'Sasuke']);
    });
    it('nao muta o cenario do store', async () => {
        await adicionarIlusao(il());
        expect(useStore.getState().cenario.ilusoes).toBeUndefined();
    });
    it('rejeita ilusao nula, sem id, e nao grava', async () => {
        expect(await adicionarIlusao(null)).toBe(false);
        expect(await adicionarIlusao({ nome: 'x' })).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('respeita LIMITE_ILUSOES', async () => {
        const ilusoes = {};
        for (let i = 0; i < LIMITE_ILUSOES; i++) ilusoes[`x${i}`] = il(`x${i}`);
        useStore.setState({ cenario: { ilusoes } });
        expect(await adicionarIlusao(il('novo'))).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('LIMITE_ILUSOES - 1 ainda aceita a ultima', async () => {
        const ilusoes = {};
        for (let i = 0; i < LIMITE_ILUSOES - 1; i++) ilusoes[`x${i}`] = il(`x${i}`);
        useStore.setState({ cenario: { ilusoes } });
        expect(await adicionarIlusao(il('novo'))).toBe(true);
        expect(Object.keys(gravado().ilusoes)).toHaveLength(LIMITE_ILUSOES);
    });
    it('le cenario com alvos em lista ou mapa e regrava como mapa', async () => {
        useStore.setState({ cenario: { ilusoes: { i1: il('i1') , i2: { ...il('i2'), alvos: { A: { nome: 'A', estado: 'oculta', cd: 8 } } } } } });
        await atualizarIlusao('i1', x => ({ ...x, rank: 9 }));
        const c = gravado();
        expect(c.ilusoes.i1.rank).toBe(9);
        expect(Array.isArray(c.ilusoes.i2.alvos)).toBe(false);
        expect(c.ilusoes.i2.alvos.A.estado).toBe('oculta');
    });
    it('atualizarIlusao: id inexistente, fn devolve null ou o mesmo objeto => nao grava', async () => {
        useStore.setState({ cenario: { ilusoes: { i1: il('i1') } } });
        expect(await atualizarIlusao('zz', x => x)).toBe(false);
        expect(await atualizarIlusao('i1', () => null)).toBe(false);
        expect(await atualizarIlusao('i1', x => x)).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('atualizarIlusao aplica a mudanca do alvo', async () => {
        useStore.setState({ cenario: { ilusoes: { i1: il('i1') } } });
        await atualizarIlusao('i1', x => quebrarAlvo(x, 'Sasuke'));
        expect(gravado().ilusoes.i1.alvos.Sasuke.estado).toBe('quebrada');
    });
    it('removerIlusao remove a chave; ao esvaziar apaga cenario.ilusoes', async () => {
        useStore.setState({ cenario: { ativa: 'c1', ilusoes: { i1: il('i1'), i2: il('i2') } } });
        await removerIlusao('i1');
        expect(Object.keys(gravado().ilusoes)).toEqual(['i2']);
        useStore.setState({ cenario: { ativa: 'c1', ilusoes: { i2: il('i2') } } });
        await removerIlusao('i2');
        expect('ilusoes' in gravado()).toBe(false);
        expect(gravado().ativa).toBe('c1');
    });
    it('removerIlusao de id inexistente nao grava', async () => {
        expect(await removerIlusao('nada')).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('gravarIlusoes sem cenario no store funciona', async () => {
        useStore.setState({ cenario: null });
        expect(await gravarIlusoes(m => ({ ...m, a: il('a') }))).toBe(true);
        expect(gravado().ilusoes.a).toBeTruthy();
    });
});

describe('services/ilusoes - avisarIlusoesDoDano', () => {
    const cenarioCom = (alvos, extra) => useStore.setState({ cenario: { ilusoes: { i1: il('i1', alvos, extra) } } });
    const estadoGravado = (nome) => gravado().ilusoes.i1.alvos[nome];

    it('revela alvo oculta com notaAposDano e Poder ligado', () => {
        cenarioCom([{ nome: 'Naruto', estado: 'oculta', cd: 10, notaAposDano: true }]);
        avisarIlusoesDoDano('Naruto');
        expect(salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        expect(estadoGravado('Naruto')).toMatchObject({ estado: 'detectada', via: 'dano' });
    });
    it('nao revela sem notaAposDano', () => {
        cenarioCom([{ nome: 'Naruto', estado: 'oculta', cd: 10 }]);
        avisarIlusoesDoDano('Naruto');
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('nao revela com o Poder do usuario desligado, ausente ou usuario inexistente', () => {
        cenarioCom([{ nome: 'Naruto', estado: 'oculta', cd: 10, notaAposDano: true }]);
        useStore.setState({ personagens: personagens(false) });
        avisarIlusoesDoDano('Naruto');
        useStore.setState({ personagens: { Itachi: { poderes: [] } } });
        avisarIlusoesDoDano('Naruto');
        useStore.setState({ personagens: {} });
        avisarIlusoesDoDano('Naruto');
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('so afeta o alvo que levou dano; estados que nao sao oculta ficam intactos', () => {
        cenarioCom([
            { nome: 'Naruto', estado: 'oculta', cd: 10, notaAposDano: true },
            { nome: 'Sasuke', estado: 'oculta', cd: 10, notaAposDano: true },
            { nome: 'Sakura', estado: 'pendente', cd: 10, notaAposDano: true },
        ]);
        avisarIlusoesDoDano('Sakura');
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        avisarIlusoesDoDano('Naruto');
        expect(estadoGravado('Naruto').estado).toBe('detectada');
        expect(estadoGravado('Sasuke').estado).toBe('oculta');
        expect(estadoGravado('Sakura').estado).toBe('pendente');
    });
    it('ilusao ja acabada e ignorada', () => {
        cenarioCom([{ nome: 'Naruto', estado: 'quebrada', cd: 10, notaAposDano: true }]);
        avisarIlusoesDoDano('Naruto');
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('nunca lanca: nome vazio, store sem cenario/personagens, salvar lancando', () => {
        expect(() => avisarIlusoesDoDano('')).not.toThrow();
        expect(() => avisarIlusoesDoDano(undefined)).not.toThrow();
        useStore.setState({ cenario: null, personagens: null });
        expect(() => avisarIlusoesDoDano('Naruto')).not.toThrow();
        cenarioCom([{ nome: 'Naruto', estado: 'oculta', cd: 10, notaAposDano: true }]);
        useStore.setState({ personagens: personagens() });
        salvarCenarioCompleto.mockImplementationOnce(() => { throw new Error('boom'); });
        expect(() => avisarIlusoesDoDano('Naruto')).not.toThrow();
    });
    it('salvar rejeitando (promise) nao gera erro nao tratado', async () => {
        cenarioCom([{ nome: 'Naruto', estado: 'oculta', cd: 10, notaAposDano: true }]);
        salvarCenarioCompleto.mockImplementationOnce(() => Promise.reject(new Error('rede')));
        expect(() => avisarIlusoesDoDano('Naruto')).not.toThrow();
        await new Promise(r => setTimeout(r, 0));
    });
});

describe('gancho em danoAlvo.gravarEfeitosDoDano', () => {
    const fichaAlvo = { vida: { atual: 500, base: 1e9 }, combate: {}, poderes: [], inventario: [], passivas: [] };
    beforeEach(() => {
        useStore.setState({
            personagens: { ...personagens(), Naruto: fichaAlvo },
            cenario: { ilusoes: { i1: il('i1', [{ nome: 'Naruto', estado: 'oculta', cd: 10, notaAposDano: true }]) } },
        });
    });
    it('dano que reduz a Vida revela o alvo', () => {
        gravarDanoEmPersonagem('Naruto', fichaAlvo, 100);
        expect(salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        expect(gravado().ilusoes.i1.alvos.Naruto.estado).toBe('detectada');
    });
    it('golpe sem perda de Vida nao revela', () => {
        gravarDanoEmPersonagem('Naruto', fichaAlvo, 500);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('falha no servico de ilusoes nao quebra o golpe', () => {
        salvarCenarioCompleto.mockImplementation(() => { throw new Error('x'); });
        expect(() => gravarDanoEmPersonagem('Naruto', fichaAlvo, 100)).not.toThrow();
        salvarCenarioCompleto.mockImplementation(() => Promise.resolve(true));
    });
});
