import { describe, it, expect } from 'vitest';
import { EMPURRAO_MAXIMO, normalizarEmpurrao, maiorEmpurrao, destinoDoEmpurrao, posicaoDaFicha, listarPedidos } from './empurrao';
import { normalizarHabilidade, precisaDeAlvos, temEfeitosAutomaticos, descreverLimites } from './habilidadesPoder';
import { rascunhoVazio, rascunhoDoPoder } from './rascunhoPoder';

describe('normalizarEmpurrao', () => {
    it.each([
        [1, 1], [5, 5], ['7', 7], [3.9, 3], ['2.5', 2], [30, 30], [31, 30], [1e9, 30],
        [0, 0], [-1, 0], [0.5, 0], ['', 0], ['abc', 0], [null, 0], [undefined, 0], [NaN, 0], [Infinity, 0], [{}, 0],
    ])('%j -> %j', (entrada, esperado) => {
        expect(normalizarEmpurrao(entrada)).toBe(esperado);
    });
    it('o teto é o tamanho do Mapa', () => expect(EMPURRAO_MAXIMO).toBe(30));
});

describe('maiorEmpurrao', () => {
    it('escolhe o maior, sem somar', () => {
        expect(maiorEmpurrao([{ nome: 'A', empurrao: 2 }, { nome: 'B', empurrao: 6 }, { nome: 'C', empurrao: 4 }])).toEqual({ casas: 6, nome: 'B' });
    });
    it('empate fica com o primeiro', () => {
        expect(maiorEmpurrao([{ nome: 'A', empurrao: 3 }, { nome: 'B', empurrao: 3 }]).nome).toBe('A');
    });
    it('aplica o teto e aceita texto', () => {
        expect(maiorEmpurrao([{ nome: 'A', empurrao: '99' }])).toEqual({ casas: 30, nome: 'A' });
    });
    it('sem nome vira "Golpe"', () => expect(maiorEmpurrao([{ empurrao: 1 }])).toEqual({ casas: 1, nome: 'Golpe' }));
    it.each([[[]], [null], [undefined], ['x'], [[null, undefined, {}, { empurrao: 0 }, { empurrao: -3 }]]])('%j -> null', (fontes) => {
        expect(maiorEmpurrao(fontes)).toBeNull();
    });
});

describe('destinoDoEmpurrao', () => {
    const alvo = { x: 10, y: 10 };
    it.each([
        ['leste', { x: 9, y: 10 }, { x: 13, y: 10 }],
        ['oeste', { x: 11, y: 10 }, { x: 7, y: 10 }],
        ['sul', { x: 10, y: 9 }, { x: 10, y: 13 }],
        ['norte', { x: 10, y: 11 }, { x: 10, y: 7 }],
        ['sudeste', { x: 9, y: 9 }, { x: 12, y: 12 }],
        ['noroeste', { x: 11, y: 11 }, { x: 8, y: 8 }],
        ['nordeste', { x: 9, y: 11 }, { x: 12, y: 8 }],
        ['sudoeste', { x: 11, y: 9 }, { x: 8, y: 12 }],
    ])('para %s', (_, atacante, esperado) => {
        expect(destinoDoEmpurrao(atacante, alvo, 3)).toEqual(esperado);
    });
    it('a distância até o atacante não muda o tamanho do empurrão', () => {
        expect(destinoDoEmpurrao({ x: 0, y: 10 }, alvo, 2)).toEqual({ x: 12, y: 10 });
    });
    it('direção inclinada é arredondada para uma casa', () => {
        expect(destinoDoEmpurrao({ x: 8, y: 9 }, alvo, 5)).toEqual({ x: 14, y: 12 });
    });
    it('1 casa na diagonal ainda sai do lugar', () => {
        expect(destinoDoEmpurrao({ x: 9, y: 9 }, alvo, 1)).toEqual({ x: 11, y: 11 });
    });
    it('pode apontar para fora do Mapa (quem para na borda é o arremesso)', () => {
        expect(destinoDoEmpurrao({ x: 1, y: 0 }, { x: 0, y: 0 }, 4)).toEqual({ x: -4, y: 0 });
    });
    it('mesma casa: sem direção, null', () => expect(destinoDoEmpurrao({ ...alvo }, alvo, 3)).toBeNull());
    it.each([[null, alvo, 3], [alvo, null, 3], [{ x: 0, y: 0 }, alvo, 0], [{ x: 0, y: 0 }, alvo, -2], [{}, alvo, 3]])('entrada inválida -> null', (a, b, c) => {
        expect(destinoDoEmpurrao(a, b, c)).toBeNull();
    });
});

describe('posicaoDaFicha', () => {
    it('posicoes[cena] tem prioridade; z vazio vira 0', () => {
        expect(posicaoDaFicha({ posicoes: { c1: { x: '2', y: '3' } }, posicao: { x: 9, y: 9, cenaId: 'c1' } }, 'c1')).toEqual({ x: 2, y: 3, z: 0 });
    });
    it('posicao antiga sem cenaId vale só para a cena default', () => {
        expect(posicaoDaFicha({ posicao: { x: 1, y: 1, z: 4 } }, 'default')).toEqual({ x: 1, y: 1, z: 4 });
        expect(posicaoDaFicha({ posicao: { x: 1, y: 1 } }, 'c1')).toBeNull();
    });
    it('sem ficha ou sem posição -> null', () => {
        expect(posicaoDaFicha(undefined, 'default')).toBeNull();
        expect(posicaoDaFicha({}, 'default')).toBeNull();
        expect(posicaoDaFicha({ posicao: { cenaId: 'default' } }, 'default')).toBeNull();
    });
});

describe('listarPedidos', () => {
    const pedido = (id, extra = {}) => ({ id, atacante: 'Alice', alvo: 'Bruno', casas: 3, cenaId: 'default', criadoEm: 1, ...extra });
    it('só os da cena, do mais antigo ao mais novo', () => {
        const cenario = { empurroes: { b: pedido('b', { criadoEm: 20 }), a: pedido('a', { criadoEm: 10 }), c: pedido('c', { cenaId: 'outra' }) } };
        expect(listarPedidos(cenario, 'default').map(p => p.id)).toEqual(['a', 'b']);
        expect(listarPedidos(cenario, 'outra').map(p => p.id)).toEqual(['c']);
    });
    it('ignora pedidos quebrados', () => {
        const cenario = { empurroes: { a: null, b: pedido(''), c: pedido('c', { alvo: '' }), d: pedido('d', { casas: 0 }), e: pedido('e', { casas: 'x' }), f: pedido('f') } };
        expect(listarPedidos(cenario, 'default').map(p => p.id)).toEqual(['f']);
    });
    it.each([[null], [undefined], [{}], [{ empurroes: null }]])('cenário %j -> []', (c) => expect(listarPedidos(c, 'default')).toEqual([]));
});

describe('Habilidade com empurrão', () => {
    const base = { id: 'h1', nome: 'Palma', tipo: 'acao' };
    it('normaliza o valor, aplica teto e define o alvo padrão', () => {
        expect(normalizarHabilidade({ ...base, empurrao: '4' })).toMatchObject({ empurrao: 4, alvo: 'um' });
        expect(normalizarHabilidade({ ...base, empurrao: 100 }).empurrao).toBe(30);
    });
    it.each([[''], [0], [-2], ['abc'], [undefined]])('empurrao %j não é gravado', (empurrao) => {
        const h = normalizarHabilidade({ ...base, empurrao });
        expect('empurrao' in h).toBe(false);
        expect(temEfeitosAutomaticos(h)).toBe(false);
    });
    it('passiva não guarda efeito automático', () => {
        expect(temEfeitosAutomaticos(normalizarHabilidade({ ...base, tipo: 'passiva', empurrao: 3 }))).toBe(false);
    });
    it('só empurrão já precisa perguntar o alvo', () => {
        expect(precisaDeAlvos(normalizarHabilidade({ ...base, empurrao: 3 }))).toBe(true);
        expect(precisaDeAlvos(normalizarHabilidade({ ...base, empurrao: 3, alvo: 'varios' }))).toBe(true);
        expect(precisaDeAlvos(normalizarHabilidade({ ...base, empurrao: 3, alvo: 'si' }))).toBe(false);
    });
    it('empurrão + suporte em mim ainda pergunta quem é empurrado', () => {
        const h = normalizarHabilidade({ ...base, empurrao: 3, suporte: { escudo: { valor: 5 } }, suporteEmMim: true });
        expect(precisaDeAlvos(h)).toBe(true);
    });
    it('mostra o selo', () => {
        const h = normalizarHabilidade({ ...base, empurrao: 3 });
        expect(descreverLimites({}, { id: 'p1' }, h).join(' ')).toContain('👊 empurra 3');
    });
});

describe('rascunho do Poder', () => {
    it('vazio começa sem empurrão; editar carrega o do Poder', () => {
        expect(rascunhoVazio().empurrao).toBe('');
        expect(rascunhoDoPoder({ id: 1, nome: 'A', empurrao: 5 }, []).empurrao).toBe(5);
        expect(rascunhoDoPoder({ id: 1, nome: 'A' }, []).empurrao).toBe('');
    });
});
