import { describe, it, expect } from 'vitest';
import { elementosInatosDaFicha } from './energiasDaFicha.js';

// QA — o elemento da Singularidade Elemental (com grau liberado) é inato.

const sing = (grau, extra = {}) => ({ hierarquia: { singularidade: grau, singularidadeVertente: 'Elemental', singularidadeElemento: 'Trevas', ...extra } });

describe('elementosInatosDaFicha: Singularidade', () => {
    it('graus "0".."3" (e número) incluem o elemento em minúsculas', () => {
        ['0', '1', '2', '3', 0, 2].forEach(g => expect(elementosInatosDaFicha(sing(g))).toEqual(['trevas']));
    });
    it('Singularidade selada ou grau inválido não inclui', () => {
        ['', null, undefined, '4', true].forEach(g => expect(elementosInatosDaFicha(sing(g))).toEqual([]));
    });
    it('Vertente não Elemental ou sem elemento não inclui', () => {
        expect(elementosInatosDaFicha(sing('1', { singularidadeVertente: 'Conceitual' }))).toEqual([]);
        expect(elementosInatosDaFicha(sing('1', { singularidadeElemento: '' }))).toEqual([]);
    });
    it('junta com Poder e Infinity', () => {
        const f = { hierarquia: { poder: true, poderVertente: 'Elemental', poderElemento: 'Fogo', infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Gelo', singularidade: '0', singularidadeVertente: 'Elemental', singularidadeElemento: 'Luz' } };
        expect(elementosInatosDaFicha(f)).toEqual(['fogo', 'gelo', 'luz']);
    });
    it('ficha nula => []', () => { expect(elementosInatosDaFicha(null)).toEqual([]); });
});
