import { describe, it, expect } from 'vitest';
import { detectarElementoDoGolpe } from './elementoDoGolpe';
import { ELEMENTOS_DO_GOLPE, idElementoDoGolpe, ehElementoVerdadeiro, chaveElemento } from './elementos';

// QA - Elemento automático do golpe.

const tec = (elemento) => ({ elemento });
const hab = (elemento, extra = {}) => ({ elemento, uso: 'ataque', vertente: 'Elemental', ...extra });
const armaImbuida = (el) => ({ buffsTemporarios: [{ id: 'arma_imbuida', nome: 'Arma imbuída', efeitos: [{ atributo: 'dano_dados', valor: '1d6', nome: `Arma imbuída (${el})` }] }] });

describe('detectarElementoDoGolpe', () => {
    it('sem nada é físico', () => {
        expect(detectarElementoDoGolpe()).toBe('fisico');
        expect(detectarElementoDoGolpe({ poderes: [], tecnicas: [] })).toBe('fisico');
    });
    it('Técnica equipada define o elemento', () => {
        expect(detectarElementoDoGolpe({ tecnicas: [tec('Fogo')] })).toBe('fogo');
    });
    it('Habilidade de Ataque e de Infusão elemental entram; outras não', () => {
        expect(detectarElementoDoGolpe({ poderes: [hab('Água')] })).toBe('agua');
        expect(detectarElementoDoGolpe({ poderes: [hab('Água', { uso: 'infusao' })] })).toBe('agua');
        expect(detectarElementoDoGolpe({ poderes: [hab('Água', { uso: undefined }), hab('Fogo', { vertente: 'Fisica' })] })).toBe('fisico');
    });
    it('vence o elemento de maior nível; Verdadeiro vale mais que o normal', () => {
        expect(detectarElementoDoGolpe({ tecnicas: [tec('Fogo'), tec('Solar')] })).toBe('solar');
        expect(detectarElementoDoGolpe({ tecnicas: [tec('Fogo'), tec('Água Verdadeira')] })).toBe('agua verdadeira');
        expect(detectarElementoDoGolpe({ tecnicas: [tec('Gelo')], poderes: [hab('Luz')] })).toBe('luz');
    });
    it('empate: o primeiro', () => {
        expect(detectarElementoDoGolpe({ tecnicas: [tec('Raio'), tec('Fogo')] })).toBe('raio');
    });
    it('arma imbuída só com arma na mão, e Técnica tem precedência', () => {
        expect(detectarElementoDoGolpe({ ficha: armaImbuida('Vento'), comArma: true })).toBe('vento');
        expect(detectarElementoDoGolpe({ ficha: armaImbuida('Vento'), comArma: false })).toBe('fisico');
        expect(detectarElementoDoGolpe({ tecnicas: [tec('Fogo')], ficha: armaImbuida('Solar'), comArma: true })).toBe('fogo');
    });
    it('entradas malformadas não quebram', () => {
        expect(detectarElementoDoGolpe({ poderes: {}, tecnicas: 'x', ficha: null, comArma: true })).toBe('fisico');
        expect(detectarElementoDoGolpe({ poderes: [null], tecnicas: [null, {}, tec('Neutro'), tec(123)] })).toBe('fisico');
    });
});

describe('elementos do golpe', () => {
    it('10 versões Verdadeiras (Básicos e Avançados), ids únicos', () => {
        const v = ELEMENTOS_DO_GOLPE.filter(e => ehElementoVerdadeiro(e.id));
        expect(v).toHaveLength(10);
        expect(new Set(ELEMENTOS_DO_GOLPE.map(e => e.id)).size).toBe(ELEMENTOS_DO_GOLPE.length);
        v.forEach(e => expect(ELEMENTOS_DO_GOLPE.some(o => o.id === chaveElemento(e.id))).toBe(true));
    });
    it('idElementoDoGolpe', () => {
        expect(idElementoDoGolpe('Agua Verdadeira')).toBe('agua verdadeira');
        expect(idElementoDoGolpe('Água Verdadeiro')).toBe('agua verdadeira');
        expect(idElementoDoGolpe('Elemento Madeira')).toBe('madeira');
        expect(idElementoDoGolpe('Luz Verdadeira')).toBe('luz');
        expect(idElementoDoGolpe('Plasma')).toBe('');
        expect(idElementoDoGolpe(null)).toBe('');
    });
});
