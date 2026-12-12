import { describe, it, expect } from 'vitest';
import { altitudeDoCampo, vooNaMesmaCasa, textoDoBotaoDeVoo } from './altitudeNoMapa';

describe('altitudeDoCampo', () => {
    it.each([
        [5, 5], ['7', 7], ['-3', -3], ['4.9', 4], [0, 0], ['012', 12], ['8m', 8],
    ])('%j -> %j', (entrada, esperado) => { expect(altitudeDoCampo(entrada)).toBe(esperado); });
    it.each([[''], [undefined], [null], ['abc'], [NaN], [{}], [Infinity]])('invalido %j vale 0', (v) => {
        expect(altitudeDoCampo(v)).toBe(0);
    });
});

describe('vooNaMesmaCasa', () => {
    it('Z diferente na mesma casa devolve x,y,de,para', () => {
        expect(vooNaMesmaCasa({ x: 3, y: 4, z: 0 }, '10')).toEqual({ x: 3, y: 4, de: 0, para: 10 });
        expect(vooNaMesmaCasa({ x: 3, y: 4, z: 10 }, 2)).toEqual({ x: 3, y: 4, de: 10, para: 2 });
    });
    it('Z igual ao atual: null', () => {
        expect(vooNaMesmaCasa({ x: 3, y: 4, z: 5 }, 5)).toBeNull();
        expect(vooNaMesmaCasa({ x: 3, y: 4, z: 5 }, '5')).toBeNull();
    });
    it('z ausente conta como 0; campo vazio tambem (nao ha voo)', () => {
        expect(vooNaMesmaCasa({ x: 1, y: 1 }, '')).toBeNull();
        expect(vooNaMesmaCasa({ x: 1, y: 1 }, 3)).toMatchObject({ de: 0, para: 3 });
    });
    it('posicao nula, indefinida ou sem x: null', () => {
        expect(vooNaMesmaCasa(null, 5)).toBeNull();
        expect(vooNaMesmaCasa(undefined, 5)).toBeNull();
        expect(vooNaMesmaCasa({ y: 1, z: 0 }, 5)).toBeNull();
        expect(vooNaMesmaCasa({ x: null, y: 1 }, 5)).toBeNull();
    });
    it('x = 0 e valido (nao e falsy ignorado); y ausente vira 0', () => {
        expect(vooNaMesmaCasa({ x: 0, y: 0, z: 0 }, 2)).toEqual({ x: 0, y: 0, de: 0, para: 2 });
        expect(vooNaMesmaCasa({ x: 0 }, 2)).toEqual({ x: 0, y: 0, de: 0, para: 2 });
    });
    it('z invalido na posicao vale 0; altitudes negativas funcionam', () => {
        expect(vooNaMesmaCasa({ x: 1, y: 1, z: 'x' }, -2)).toMatchObject({ de: 0, para: -2 });
    });
});

describe('textoDoBotaoDeVoo', () => {
    it('sem voo: vazio', () => { expect(textoDoBotaoDeVoo(null)).toBe(''); expect(textoDoBotaoDeVoo(undefined)).toBe(''); });
    it('para 0: Pousar', () => { expect(textoDoBotaoDeVoo({ de: 8, para: 0 })).toBe('🛬 Pousar aqui'); });
    it('subindo: Voar; descendo (sem pousar): Descer', () => {
        expect(textoDoBotaoDeVoo({ de: 0, para: 5 })).toBe('🕊️ Voar aqui');
        expect(textoDoBotaoDeVoo({ de: 5, para: 9 })).toBe('🕊️ Voar aqui');
        expect(textoDoBotaoDeVoo({ de: 9, para: 5 })).toBe('⬇️ Descer aqui');
    });
    it('integrado com vooNaMesmaCasa', () => {
        expect(textoDoBotaoDeVoo(vooNaMesmaCasa({ x: 1, y: 1, z: 4 }, 0))).toBe('🛬 Pousar aqui');
        expect(textoDoBotaoDeVoo(vooNaMesmaCasa({ x: 1, y: 1, z: 4 }, 4))).toBe('');
    });
});
