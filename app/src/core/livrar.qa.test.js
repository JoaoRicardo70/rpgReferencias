import { describe, it, expect } from 'vitest';
import {
    estadosQuePrendem, ajudaDoInstinto, melhorTesteParaSeLivrar, rolarTentativa, tentativaPendente, criarDica, dicaDoInstinto,
    restosDePrisao, listarPresos, LIMITE_DICA, TESTES_DO_CORPO
} from './livrar';

const ef = (atributo, valor = 1, extra = {}) => ({ atributo, propriedade: 'base', valor, ...extra });
const c = (id, stacks = 1, fonte) => ({ id, stacks, ...(fonte ? { fonte } : {}) });
const barra = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b });
const ficha = (condicoes = [], efeitos = [], extra = {}) => ({
    forca: { base: 1000 }, destreza: { base: 1000 }, constituicao: { base: 1000 }, stamina: { base: 1000 }, inteligencia: { base: 1000 }, sabedoria: { base: 1000 }, carisma: { base: 1000 }, energiaEsp: { base: 1000 },
    mana: barra(1000), aura: barra(1000), chakra: barra(1000), corpo: barra(1000),
    poderes: [], inventario: [], combate: {}, condicoes, passivas: efeitos.length ? [{ nome: 'Dom', efeitos }] : [], ...extra,
});
const instinto = (v = 1) => ef('instinto_superior', v);
const incap = ef('instinto_incapacitado');
const ids = (f) => estadosQuePrendem(f).map(x => x.id);
const rolar = () => 10;

describe('estadosQuePrendem', () => {
    it.each([['imobilizado', 1], ['agarrado', 1], ['impedido', 1], ['paralisado', 1], ['criogenia', 6], ['petrificado', 3]])('%s (%i) prende', (id, n) => {
        expect(ids(ficha([c(id, n)]))).toEqual([id]);
    });
    it.each([['exausto', 5], ['sangrando', 6], ['lento', 6], ['criogenia', 5], ['petrificado', 2], ['caido', 1], ['queimado', 6]])('%s (%i) não prende', (id, n) => {
        expect(ids(ficha([c(id, n)]))).toEqual([]);
    });
    it('guarda quem prendeu', () => expect(estadosQuePrendem(ficha([c('agarrado', 1, 'Goblin')]))[0].fonte).toBe('Goblin'));
    it.each(['incapacitado', 'inconsciente', 'dormindo'])('%s sem instinto_incapacitado: nada a tentar, nem o que já prendia', (id) => {
        expect(ids(ficha([c(id), c('imobilizado')], [instinto()]))).toEqual([]);
    });
    it('com Instinto e instinto_incapacitado: o incapacitado entra', () => {
        expect(ids(ficha([c('incapacitado'), c('imobilizado')], [instinto(), incap])).sort()).toEqual(['imobilizado', 'incapacitado']);
        expect(ids(ficha([c('petrificado', 4)], [instinto(), incap]))).toEqual(['petrificado']);
    });
    it('instinto_incapacitado sem o Instinto Superior não move quem está incapacitado', () => {
        expect(ids(ficha([c('incapacitado')], [incap]))).toEqual([]);
    });
    it.each([['nula', null], ['indefinida', undefined], ['vazia', {}], ['condições não são lista', { condicoes: 'agarrado' }], ['lista com lixo', { condicoes: [null, 1, {}, { id: 'inexistente', stacks: 1 }, c('agarrado', 0)] }]])('ficha %s: lista vazia', (_, f) => {
        expect(estadosQuePrendem(f)).toEqual([]);
    });
});

describe('ajuda do Instinto e teste', () => {
    it('vantagem é a força do Instinto', () => {
        expect(ajudaDoInstinto(ficha([c('agarrado')]))).toBe(0);
        expect(ajudaDoInstinto(ficha([c('agarrado')], [instinto(2)]))).toBe(2);
    });
    it('incapacitado: zero sem instinto_incapacitado, normal com', () => {
        expect(ajudaDoInstinto(ficha([c('incapacitado')], [instinto()]))).toBe(0);
        expect(ajudaDoInstinto(ficha([c('incapacitado')], [instinto(), incap]))).toBe(1);
    });
    it('a vantagem faz rolar mais dados e ficar com o maior', () => {
        const fila = (l) => () => l.shift();
        const sem = rolarTentativa(ficha([c('agarrado')]), { estado: 'agarrado', teste: 'atletismo', rolar: fila([3, 18]) });
        const com_ = rolarTentativa(ficha([c('agarrado')], [instinto()]), { estado: 'agarrado', teste: 'atletismo', rolar: fila([3, 18]) });
        expect(com_.total - sem.total).toBe(15);
        expect([sem.instinto, com_.instinto]).toEqual([false, true]);
    });
    it('aponta o teste com maior atributo', () => {
        expect(melhorTesteParaSeLivrar(ficha([c('agarrado')], [], { constituicao: { base: 900000 } }))).toBe('constituicao');
    });
    it('sempre aponta um dos testes do corpo, mesmo com ficha mínima', () => {
        expect(TESTES_DO_CORPO).toContain(melhorTesteParaSeLivrar({}));
    });
    it('não rola estado que não prende nem teste inexistente', () => {
        const f = ficha([c('agarrado')]);
        expect(rolarTentativa(f, { estado: 'lento', teste: 'forca', rolar })).toBeNull();
        expect(rolarTentativa(f, { estado: 'agarrado', teste: 'voar', rolar })).toBeNull();
        expect(rolarTentativa(f)).toBeNull();
        expect(rolarTentativa(null, { estado: 'agarrado', teste: 'forca' })).toBeNull();
    });
});

describe('tentativa pendente', () => {
    const t = { id: 'liv_1', estado: 'agarrado', teste: 'forca', total: '17' };
    const com = (tentativa, cond = [c('agarrado')]) => ficha(cond, [], { combate: { tentativaLivrar: tentativa } });
    it('devolve a cópia com total numérico', () => expect(tentativaPendente(com(t))).toEqual({ ...t, total: 17 }));
    it.each([['texto', 'x'], ['sem id', { ...t, id: '' }], ['teste inválido', { ...t, teste: 'voar' }], ['nula', null]])('%s: nenhuma', (_, v) => {
        expect(tentativaPendente(com(v))).toBeNull();
    });
    it('some quando a prisão daquele estado acaba', () => {
        expect(tentativaPendente(com(t, [c('paralisado')]))).toBeNull();
        expect(restosDePrisao(com(t, []))).toEqual(['tentativaLivrar']);
    });
});

describe('dica do Instinto', () => {
    const presa = () => ficha([c('agarrado', 1, 'Goblin')], [instinto()]);
    const comDica = (cond, dica, ef_ = [instinto()]) => ficha(cond, ef_, { combate: { dicaInstinto: dica } });
    it('corta espaços e limita a 200', () => {
        const d = criarDica(presa(), `  ${'a'.repeat(500)}  `);
        expect(LIMITE_DICA).toBe(200);
        expect(d.texto).toHaveLength(200);
        expect(criarDica(presa(), 'ção 🌌 <b>').texto).toBe('ção 🌌 <b>');
    });
    it.each(['', '   ', null, undefined])('texto %j não cria dica', (v) => expect(criarDica(presa(), v)).toBeNull());
    it('sem prisão não cria', () => expect(criarDica(ficha([], [instinto()]), 'x')).toBeNull());
    it('dica gravada maior que o limite é cortada na leitura', () => {
        const d = { prisoes: ['agarrado:Goblin'], texto: 'b'.repeat(400) };
        expect(dicaDoInstinto(comDica([c('agarrado', 1, 'Goblin')], d))).toHaveLength(200);
    });
    it('só aparece com o Instinto', () => {
        const d = criarDica(presa(), 'gire o pulso');
        expect(dicaDoInstinto(comDica(presa().condicoes, d))).toBe('gire o pulso');
        expect(dicaDoInstinto(comDica(presa().condicoes, d, []))).toBe('');
    });
    it('some quando a prisão acaba ou quando é outro agarrador', () => {
        const d = criarDica(presa(), 'x');
        for (const cond of [[], [c('agarrado', 1, 'Vilao')]]) {
            expect(dicaDoInstinto(comDica(cond, d))).toBe('');
            expect(restosDePrisao(comDica(cond, d))).toEqual(['dicaInstinto']);
        }
    });
    it('continua se surgir outra prisão junto', () => {
        const d = criarDica(presa(), 'x');
        const f = comDica([c('agarrado', 1, 'Goblin'), c('paralisado')], d);
        expect(dicaDoInstinto(f)).toBe('x');
        expect(restosDePrisao(f)).toEqual([]);
    });
    it.each([['sem prisoes', { texto: 'x' }], ['texto não é texto', { prisoes: ['agarrado:Goblin'], texto: 5 }], ['string', 'x']])('dica %s: ignorada', (_, d) => {
        expect(dicaDoInstinto(comDica([c('agarrado', 1, 'Goblin')], d))).toBe('');
    });
});

describe('restosDePrisao', () => {
    it.each([['nula', null], ['sem combate', { condicoes: [] }], ['combate vazio', { combate: {} }]])('ficha %s: nada', (_, f) => expect(restosDePrisao(f)).toEqual([]));
    it('um Incapacitado passageiro não apaga a tentativa nem a dica: a prisão não acabou', () => {
        const antes = ficha([c('imobilizado')], [instinto()]);
        const combate = { dicaInstinto: criarDica(antes, 'x'), tentativaLivrar: rolarTentativa(antes, { estado: 'imobilizado', teste: 'forca', rolar }) };
        expect(restosDePrisao(ficha([c('imobilizado'), c('incapacitado')], [instinto()], { combate }))).toEqual([]);
    });
});

describe('listarPresos', () => {
    it.each([null, undefined, {}])('fichas %j: vazio', (f) => expect(listarPresos(f)).toEqual([]));
    it('ignora fichas nulas, fora do padrão e presos sem tentativa e sem Instinto', () => {
        expect(listarPresos({ A: null, B: 7, C: 'x', D: { condicoes: {} }, E: ficha([c('agarrado')]), F: ficha([], [instinto()]) })).toEqual([]);
    });
    it('lista quem tentou e quem tem o Instinto', () => {
        const base = ficha([c('agarrado', 1, 'Vilao')]);
        const tentou = { ...base, combate: { tentativaLivrar: rolarTentativa(base, { estado: 'agarrado', teste: 'forca', rolar }) } };
        const r = listarPresos({ Heroi: tentou, Aliado: ficha([c('paralisado')], [instinto()]) });
        expect(r.map(p => [p.nome, !!p.tentativa, p.instinto, p.dica])).toEqual([['Heroi', true, false, ''], ['Aliado', false, true, '']]);
    });
});
