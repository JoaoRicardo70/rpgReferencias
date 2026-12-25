import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import useStore from '../stores/useStore';
import { enviarParaFeed, salvarCenarioCompleto } from '../services/firebase-sync';
import { concentrarSentidos } from '../services/ilusoes';
import { criarIlusao, aoSeConcentrar, normalizarGenjutsu, normalizarMapaIlusoes, resolverTeste } from './ilusoes';
import { prepararHabilidadeImportada } from './importadorHabilidades';

vi.mock('../services/firebase-sync', () => ({ salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)), enviarParaFeed: vi.fn() }));

const det = (nivel = 10) => ({ imediata: { nivel, maestria: 100, nome: 'Sexto' }, aposDano: null });
const genj = (extra = {}) => ({ id: 'g', nome: 'Nevoa', origem: 'tecnica', genjutsu: { rank: 3, sentidos: ['visao'], ...extra } });
const criar = (extra, alvo = {}) => criarIlusao({ usuario: 'Vilao', poder: genj(extra), poderUsuario: 100, alvos: [{ nome: 'Heroi', poder: 100, deteccoes: det(), ...alvo }] });

describe('regra 7: core', () => {
    it('sutil: alvo fica oculto mesmo com deteccao vencedora', () => {
        const il = criar({ concentracao: true });
        expect(il.concentracao).toBe(true);
        expect(il.alvos[0].estado).toBe('oculta');
        expect(il.alvos[0].notaNaHora).toBeUndefined();
        expect(il.alvos[0].via).toBeUndefined();
    });
    it('sem o campo: detecta na hora como antes', () => {
        for (const extra of [{}, { concentracao: false }, { concentracao: 'true' }, { concentracao: 1 }]) {
            const il = criar(extra);
            expect('concentracao' in il).toBe(false);
            expect(il.alvos[0]).toMatchObject({ estado: 'detectada', via: 'instinto', notaNaHora: true });
        }
    });
    it('alvo ciente que falha no teste de ilusao sutil fica oculto', () => {
        const il = criar({ concentracao: true }, { ciente: true });
        expect(resolverTeste(il, 'Heroi', false).alvos[0].estado).toBe('oculta');
    });
    it('aoSeConcentrar revela se a deteccao vence; se perde ou nao ha, devolve a mesma ilusao', () => {
        const il = criar({ concentracao: true });
        const r = aoSeConcentrar(il, 'Heroi', { poderUsuario: 100, poderAlvo: 100, deteccoes: det() });
        expect(r.alvos[0]).toMatchObject({ estado: 'detectada', via: 'concentracao' });
        expect(aoSeConcentrar(il, 'Heroi', { deteccoes: { imediata: { nivel: 1, maestria: 0 } } })).toBe(il);
        expect(aoSeConcentrar(il, 'Heroi', {})).toBe(il);
        expect(aoSeConcentrar(il, 'Heroi')).toBe(il);
        expect(aoSeConcentrar(il, 'Aliado', { deteccoes: det() })).toBe(il);
        expect(aoSeConcentrar(il, 'Heroi', { deteccoes: { aposDano: { nivel: 10, maestria: 100 } } })).toBe(il);
        expect(aoSeConcentrar(r, 'Heroi', { deteccoes: det() })).toBe(r);
    });
    it('normalizarGenjutsu e normalizarMapaIlusoes preservam', () => {
        expect(normalizarGenjutsu({ rank: 2, concentracao: true }).concentracao).toBe(true);
        expect('concentracao' in normalizarGenjutsu({ rank: 2 })).toBe(false);
        const il = criar({ concentracao: true });
        expect(normalizarMapaIlusoes({ [il.id]: { ...il, alvos: { Heroi: il.alvos[0] } } })[il.id].concentracao).toBe(true);
    });
    it('importador guarda a marca so quando true', () => {
        const imp = (c) => prepararHabilidadeImportada({ nome: 'Nevoa', genjutsu: { rank: 2, sentidos: ['visao'], concentracao: c } });
        const g = (x) => (x.habilidade || x).genjutsu;
        expect(g(imp(true)).concentracao).toBe(true);
        expect('concentracao' in g(imp(false))).toBe(false);
    });
});

const ficha = (nivel = 10, extra = {}) => ({
    poderes: [{ id: 'd', nome: 'Sexto', ativa: true, maestria: 100, efeitos: [{ atributo: 'detectar_ilusao', propriedade: 'base', valor: nivel }] }],
    acoes: { padrao: { max: 1, atual: 1 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } }, ...extra,
});
const ilusao = (id, over = {}) => ({ id, usuario: 'Vilao', poderId: 'g', poderNome: `Nevoa-${id}`, origem: 'tecnica', rank: 3, maestria: 0, concentracao: true, sentidos: ['visao'], alvos: { Heroi: { nome: 'Heroi', estado: 'oculta', cd: 10 } }, ...over });
const mesa = (ilusoes) => useStore.setState({ cenario: { ativa: 'default', lista: {}, ...(ilusoes ? { ilusoes } : {}) }, personagens: { Vilao: { poderes: [] } }, divisorPoderMesa: 1 });
const feeds = () => enviarParaFeed.mock.calls.map(c => c[0]);
let gastar;
beforeEach(() => { vi.clearAllMocks(); gastar = vi.fn(); salvarCenarioCompleto.mockResolvedValue(true); window.confirm = vi.fn(() => true); mesa(); });
const ir = (f = ficha()) => concentrarSentidos({ nome: 'Heroi', ficha: f, gastar });

describe('regra 7: concentrarSentidos', () => {
    it('sem ilusao: gasta 1 Acao, nao grava, resumo so privado', async () => {
        expect(await ir()).toEqual({ ok: true, percebeu: false });
        expect(gastar).toHaveBeenCalledTimes(1);
        expect(gastar).toHaveBeenCalledWith('padrao');
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        expect(feeds()).toHaveLength(1);
        expect(feeds()[0].privado).toBe(true);
    });
    it('ilusao vencedora: mesma resposta de "sem ilusao"', async () => {
        mesa({ a: ilusao('a', { rank: 10, maestria: 100 }) });
        expect(await ir(ficha(1))).toEqual({ ok: true, percebeu: false });
        expect(gastar).toHaveBeenCalledTimes(1);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        expect(feeds().every(f => f.privado === true)).toBe(true);
    });
    it('deteccao vence: grava detectada por concentracao', async () => {
        mesa({ a: ilusao('a'), b: ilusao('b', { rank: 10, maestria: 100 }) });
        expect(await ir(ficha(5))).toEqual({ ok: true, percebeu: true });
        const gravado = normalizarMapaIlusoes(salvarCenarioCompleto.mock.calls[0][0].ilusoes);
        expect(gravado.a.alvos[0]).toMatchObject({ estado: 'detectada', via: 'concentracao' });
        expect(gravado.a.concentracao).toBe(true);
        expect(gravado.b.alvos[0].estado).toBe('oculta');
        expect(feeds()[0].texto).toContain('percebeu 1 de 2');
        expect(feeds()[0].privado).toBe(true);
    });
    it('falha de gravacao: nao gasta e nao publica', async () => {
        mesa({ a: ilusao('a') });
        salvarCenarioCompleto.mockResolvedValue(false);
        const r = await ir();
        expect(r.ok).toBe(false);
        expect(r.erro).toBeTruthy();
        expect(gastar).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('ilusao ja detectada nao responde "nada"', async () => {
        mesa({ a: ilusao('a', { alvos: { Heroi: { nome: 'Heroi', estado: 'detectada', cd: 10 } } }) });
        expect(await ir()).toEqual({ ok: true, percebeu: true });
    });
    it('sem deteccao valendo ou sem nome: erro e nao gasta', async () => {
        expect((await ir({ poderes: [] })).ok).toBe(false);
        expect((await concentrarSentidos({ nome: '', ficha: ficha(), gastar })).ok).toBe(false);
        expect((await ir(null)).ok).toBe(false);
        expect(gastar).not.toHaveBeenCalled();
    });
    it('sem Acao: pergunta; recusar nao gasta, aceitar gasta', async () => {
        const sem = ficha(10, { acoes: { padrao: { max: 1, atual: 0 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } } });
        window.confirm = vi.fn(() => false);
        expect((await ir(sem)).ok).toBe(false);
        expect(gastar).not.toHaveBeenCalled();
        window.confirm = vi.fn(() => true);
        expect((await ir(sem)).ok).toBe(true);
        expect(gastar).toHaveBeenCalledTimes(1);
    });
    it('ilusoes malformadas nao quebram', async () => {
        useStore.setState({ cenario: { ilusoes: { x: null, y: 'z', w: { alvos: null }, k: ilusao('k', { rank: 'abc', maestria: NaN }) } }, personagens: null });
        await expect(ir()).resolves.toMatchObject({ ok: true });
    });
});
