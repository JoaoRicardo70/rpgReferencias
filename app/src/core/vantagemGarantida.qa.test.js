import { describe, it, expect } from 'vitest';
import { aplicarVantagemGarantida as f } from './vantagemGarantida';

const r = (vantagens, desvantagens) => ({ vantagens, desvantagens });

describe('aplicarVantagemGarantida (piso)', () => {
    it.each([
        [[1, 0, 1], r(1, 0)], [[3, 0, 1], r(3, 0)], [[1, 2, 1], r(1, 0)], [[0, 5, 2], r(2, 0)], [[5, 2, 1], r(3, 0)], [[0, 0, 2], r(2, 0)],
    ])('%j', (args, esperado) => expect(f(...args)).toEqual(esperado));
    it('sem garantida passa direto', () => {
        expect(f(2, 3, 0)).toEqual(r(2, 3));
        expect(f(2, 3)).toEqual(r(2, 3));
    });
    it('lixo vira zero; garantida fracionada é truncada', () => {
        expect(f('a', null, undefined)).toEqual(r(0, 0));
        expect(f(-1, -2, -3)).toEqual(r(0, 0));
        expect(f('2', '1', 'x')).toEqual(r(2, 1));
        expect(f(0, 1, 0.9)).toEqual(r(0, 1));
        expect(f(0, 1, '2.9')).toEqual(r(2, 0));
        expect(f(NaN, NaN, NaN)).toEqual(r(0, 0));
    });
});
