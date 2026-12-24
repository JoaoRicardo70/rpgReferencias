import { describe, it, expect } from 'vitest';
import { normalizarSeBloqueado, seBloqueadoDaFicha, estadosNoBloqueio, aoAcertarNoBloqueio } from './bloqueioParcial';
import { resolverPedido } from './escolhaDefesa';
import { textoDaParte, itemDoAlvoNoFeed, evasaoNoFeed } from './evasao';
import { blocosDaTecnica } from './fichaTecnica';

describe('normalizarSeBloqueado', () => {
    it('forma limpa, limites e padrao de efeitos', () => {
        expect(normalizarSeBloqueado({ dano: 50 })).toEqual({ dano: 50, efeitos: 'reduzidos' });
        expect(normalizarSeBloqueado({ dano: '33,9', efeitos: 'nenhum' })).toEqual({ dano: 33, efeitos: 'nenhum' });
        expect(normalizarSeBloqueado({ dano: 500, efeitos: 'inteiros' })).toEqual({ dano: 100, efeitos: 'inteiros' });
        expect(normalizarSeBloqueado({ dano: 10, efeitos: 'xyz' }).efeitos).toBe('reduzidos');
    });
    it.each([null, undefined, 'x', 50, {}, { dano: 0 }, { dano: -3 }, { dano: 0.5 }, { dano: 'abc' }, { dano: '' }, { dano: Infinity }])('invalido %o: null', (v) => expect(normalizarSeBloqueado(v)).toBeNull());
});

describe('seBloqueadoDaFicha', () => {
    const tec = (o) => ({ id: 't', equipado: true, ...o });
    it('pega a maior parte entre as fontes em uso', () => {
        const f = { poderes: [{ ativa: true, seBloqueado: { dano: 20 } }, { ativa: false, seBloqueado: { dano: 90 } }], ataquesElementais: [tec({ seBloqueado: { dano: 60, efeitos: 'nenhum' } }), tec({ equipado: false, seBloqueado: { dano: 99 } }), tec({ tipoMecanica: 'suporte', seBloqueado: { dano: 99 } })] };
        expect(seBloqueadoDaFicha(f)).toEqual({ dano: 60, efeitos: 'nenhum' });
    });
    it('dados invalidos', () => {
        expect(seBloqueadoDaFicha(null)).toBeNull();
        expect(seBloqueadoDaFicha({ poderes: {}, ataquesElementais: null })).toBeNull();
        expect(seBloqueadoDaFicha({ poderes: [null, { ativa: true, seBloqueado: 'x' }] })).toBeNull();
    });
    it('Tecnica anulada nao entra no golpe: nao deve dar dano atraves do bloqueio', () => {
        const f = { ataquesElementais: [tec({ seBloqueado: { dano: 50 } })], anulacoes: [{ id: 'a', ref: { campo: 'ataquesElementais', id: 't' } }] };
        expect(seBloqueadoDaFicha(f)).toBeNull();
    });
});

describe('efeitos no bloqueio', () => {
    const estados = [{ id: 'queimado', stacks: 3, duracao: 4 }, { id: 'lento', duracao: '1d4' }, null];
    it('reduzidos: metade, minimo 1, dado fica', () => {
        expect(estadosNoBloqueio(estados, 'reduzidos')).toEqual([{ id: 'queimado', stacks: 1, duracao: 2 }, { id: 'lento', stacks: 1, duracao: '1d4' }, null]);
        expect(estados[0].stacks).toBe(3);
    });
    it('nenhum / inteiros / lista nula', () => {
        expect(estadosNoBloqueio(estados, 'nenhum')).toEqual([]);
        expect(estadosNoBloqueio(estados, 'inteiros')).toBe(estados);
        expect(estadosNoBloqueio(null, 'reduzidos')).toEqual([]);
        expect(aoAcertarNoBloqueio(null, 'inteiros')).toEqual([]);
    });
    const entradas = [
        { tipo: 'executarAlvo', valor: 20 }, { tipo: 'repetirDanoAlvo', valor: 50 }, { tipo: 'reduzirCuraAlvo', fator: 0.5, duracao: 4 },
        { tipo: 'debuffAlvo', valor: 5, duracao: 3, maximo: 15 }, { tipo: 'drenarEnergiaAlvo', valor: 9 }, { tipo: 'estenderDebuffAlvo', valor: 3 },
    ];
    it('reduzidos', () => {
        expect(aoAcertarNoBloqueio(entradas, 'reduzidos')).toEqual([
            { tipo: 'repetirDanoAlvo', valor: 50 }, { tipo: 'reduzirCuraAlvo', fator: 0.5, duracao: 2 },
            { tipo: 'debuffAlvo', valor: 2, duracao: 1, maximo: 7 }, { tipo: 'drenarEnergiaAlvo', valor: 4.5 }, { tipo: 'estenderDebuffAlvo', valor: 1 },
        ]);
    });
    it('nenhum', () => expect(aoAcertarNoBloqueio(entradas, 'nenhum')).toEqual([]));
    it('inteiros: a execucao NAO acontece em golpe bloqueado (cabecalho da funcao)', () => {
        const r = aoAcertarNoBloqueio(entradas, 'inteiros');
        expect(r.some(e => e.tipo === 'executarAlvo')).toBe(false);
    });
});

describe('resolverPedido com golpe que passa pelo bloqueio', () => {
    const pendente = (o = {}) => ({ alvos: [{ nome: 'Vilao', escolher: true, automatico: {} }], acertoTotal: 10, poderAtacante: 1, seBloqueado: { dano: 40, efeitos: 'reduzidos' }, ...o });
    const rodar = (escolha, p = pendente(), defesa = 20, evasao = 0) => resolverPedido(p, { Vilao: { escolha } }, () => ({ defesa, poderAlvo: 1, evasao })).itens[0];
    it('Bloqueio que segura com seBloqueado', () => expect(rodar('resistencia')).toMatchObject({ acertou: true, bloqueado: 'reduzidos', evasao: 60, tipoDefesa: 'resistencia' }));
    it('Bloqueio que segura sem seBloqueado (ou invalido)', () => {
        for (const s of [undefined, { dano: 0 }, 'x']) {
            const i = rodar('resistencia', pendente({ seBloqueado: s }));
            expect(i.acertou).toBe(false); expect('bloqueado' in i).toBe(false);
        }
    });
    it('Esquiva nao sofre nada', () => { const i = rodar('evasiva'); expect(i.acertou).toBe(false); expect(i.bloqueado).toBeUndefined(); });
    it('1 natural nao passa', () => { const i = rodar('resistencia', pendente({ naturalD20: 1 })); expect(i.acertou).toBe(false); expect(i.bloqueado).toBeUndefined(); });
    it('20 natural acerta inteiro', () => { const i = rodar('resistencia', pendente({ naturalD20: 20 })); expect(i.acertou).toBe(true); expect(i.bloqueado).toBeUndefined(); expect(i.evasao).toBeUndefined(); });
    it('golpe que passaria de qualquer jeito vem inteiro', () => { const i = rodar('resistencia', pendente(), 5); expect(i.acertou).toBe(true); expect(i.bloqueado).toBeUndefined(); expect(i.evasao).toBeUndefined(); });
    it('dano 100: passa tudo (evasao 0)', () => expect(rodar('resistencia', pendente({ seBloqueado: { dano: 100 } }))).toMatchObject({ acertou: true, evasao: 0 }));
});

describe('Feed: textoDaParte / itemDoAlvoNoFeed', () => {
    const item = { nome: 'Vilao', acertou: true, bloqueado: 'nenhum', evasao: 60 };
    const feed = [{ tipo: 'acerto', ts: 5, nome: 'Heroi', alvosArea: [{ nome: 'Goblin', acertou: false }, item] }];
    const golpe = { golpeAcertoTs: 5, nome: 'Heroi' };
    it('textos', () => {
        expect(textoDaParte('Vilao', item)).toBe('Bloqueio: Vilao segurou 60% do golpe');
        expect(textoDaParte('Vilao', { evasao: 50 })).toBe('Evasão: Vilao escapou de 50% do dano');
        expect(() => textoDaParte('Vilao', null)).not.toThrow();
    });
    it('acha o item do alvo', () => {
        expect(itemDoAlvoNoFeed(feed, golpe, ' vilao ')).toBe(item);
        expect(evasaoNoFeed(feed, golpe, 'Vilao')).toBe(60);
    });
    it('nao achado / dados invalidos: null e 0', () => {
        expect(itemDoAlvoNoFeed(feed, golpe, 'Goblin')).toBeNull();
        expect(itemDoAlvoNoFeed(null, golpe, 'Vilao')).toBeNull();
        expect(itemDoAlvoNoFeed(feed, null, 'Vilao')).toBeNull();
        expect(itemDoAlvoNoFeed(feed, golpe, '')).toBeNull();
        expect(itemDoAlvoNoFeed([null, { tipo: 'acerto', ts: 5, nome: 'Heroi', alvosArea: null }], golpe, 'Vilao')).toBeNull();
        expect(evasaoNoFeed([], golpe, 'Vilao')).toBe(0);
    });
});

describe('ficha tecnica', () => {
    it('mostra "Se bloqueado" so quando valido', () => {
        expect(JSON.stringify(blocosDaTecnica({ seBloqueado: { dano: 50 } }))).toContain('passa 50%');
        expect(JSON.stringify(blocosDaTecnica({ seBloqueado: { dano: 0 } }))).not.toContain('Se bloqueado');
    });
});
