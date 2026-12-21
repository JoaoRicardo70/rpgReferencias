import { describe, it, expect } from 'vitest';
import { mapaEstaNaTela } from './navegacao';
import { ABA_HUB } from './modoNavegacao';

describe('mapaEstaNaTela', () => {
    it.each([
        ['aba-mapa', 'barra', true],
        ['aba-mapa', 'mesa', true],
        ['aba-mapa', 'hub', true],
        ['aba-mapa', 'orbe', true],
        ['aba-log', 'mesa', true],
        ['aba-log', 'barra', false],
        ['aba-log', 'orbe', false],
        ['aba-log', 'hub', false],
        [ABA_HUB, 'hub', false],
        ['aba-hub', 'hub', false],
        [ABA_HUB, 'mesa', true],
    ])('(%j, %j) -> %s', (aba, modo, esperado) => {
        expect(mapaEstaNaTela(aba, modo)).toBe(esperado);
    });
    it('args ausentes ou vazios: false', () => {
        expect(mapaEstaNaTela()).toBe(false);
        expect(mapaEstaNaTela(undefined, undefined)).toBe(false);
        expect(mapaEstaNaTela(null, null)).toBe(false);
        expect(mapaEstaNaTela('', '')).toBe(false);
    });
    it('um dos dois basta', () => {
        expect(mapaEstaNaTela(null, 'mesa')).toBe(true);
        expect(mapaEstaNaTela('aba-mapa', null)).toBe(true);
    });
    it('comparação exata (sem maiúsculas nem espaços)', () => {
        expect(mapaEstaNaTela('ABA-MAPA', 'barra')).toBe(false);
        expect(mapaEstaNaTela('aba-log', 'Mesa')).toBe(false);
        expect(mapaEstaNaTela(' aba-mapa', 'barra')).toBe(false);
    });
    it('sempre devolve boolean', () => {
        for (const [a, m] of [['aba-mapa', 'x'], ['x', 'mesa'], [undefined, undefined]]) {
            expect(typeof mapaEstaNaTela(a, m)).toBe('boolean');
        }
    });
});
