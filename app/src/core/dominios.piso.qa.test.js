import { describe, it, expect } from 'vitest';
import { getNivelDominio, getNivelDominioTreinado, getFracaoDominio } from './dominios.js';

// QA — piso do Domínio pela Vertente Elemental da Hierarquia.

const ficha = (dominios = {}, h = {}) => ({ dominios, hierarquia: h });
const infFogo = { infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Fogo' };

describe('getNivelDominio com piso', () => {
    it('sem piso: o treinado', () => {
        expect(getNivelDominio(ficha({ Fogo: { nivel: 4 } }), 'Fogo')).toBe(4);
    });
    it('treinado abaixo do piso: vale o piso', () => {
        expect(getNivelDominio(ficha({ Fogo: { nivel: 2 } }, infFogo), 'Fogo')).toBe(6);
        expect(getNivelDominio(ficha({}, infFogo), 'Fogo')).toBe(6);
    });
    it('treinado acima do piso: vale o treinado', () => {
        expect(getNivelDominio(ficha({ Fogo: { nivel: 8 } }, infFogo), 'Fogo')).toBe(8);
    });
    it('limitado a 10', () => {
        expect(getNivelDominio(ficha({ Fogo: { nivel: 15 } }, infFogo), 'Fogo')).toBe(10);
        expect(getNivelDominio(ficha({}, { singularidade: '0', singularidadeVertente: 'Elemental', singularidadeElemento: 'Fogo' }), 'Fogo')).toBe(9);
    });
    it('piso não vaza para outro elemento', () => {
        expect(getNivelDominio(ficha({ Gelo: { nivel: 1 } }, infFogo), 'Gelo')).toBe(1);
    });
    it('comparação sem acento entre Domínio e elemento oficial', () => {
        expect(getNivelDominio(ficha({}, { poder: true, poderVertente: 'Elemental', poderElemento: 'Água' }), 'Agua')).toBe(3);
    });
    it('entradas inválidas => 0', () => {
        expect(getNivelDominio(null, 'Fogo')).toBe(0);
        expect(getNivelDominio(ficha({}, infFogo), '')).toBe(0);
    });
    it('fração usa o piso', () => {
        expect(getFracaoDominio(ficha({}, infFogo), 'Fogo')).toBeCloseTo(0.6, 6);
    });
});

describe('getNivelDominioTreinado', () => {
    it('ignora o piso', () => {
        expect(getNivelDominioTreinado(ficha({ Fogo: { nivel: 2 } }, infFogo), 'Fogo')).toBe(2);
        expect(getNivelDominioTreinado(ficha({}, infFogo), 'Fogo')).toBe(0);
    });
    it('limita 0..10 e ignora não numérico', () => {
        expect(getNivelDominioTreinado(ficha({ Fogo: { nivel: 12 } }), 'Fogo')).toBe(10);
        expect(getNivelDominioTreinado(ficha({ Fogo: { nivel: -3 } }), 'Fogo')).toBe(0);
        expect(getNivelDominioTreinado(ficha({ Fogo: { nivel: 'x' } }), 'Fogo')).toBe(0);
        expect(getNivelDominioTreinado({ hierarquia: infFogo }, 'Fogo')).toBe(0);
    });
});
