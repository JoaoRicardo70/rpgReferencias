import { describe, it, expect } from 'vitest';
import {
    getNivelDominio, getPctDominio, getFracaoDominio, custoMagiaComDominio, getFracaoResistenciaElemental,
    calcularMultiplicadorOvercharge, calcularGanhoFadigaOvercharge, definirNivelDominio,
} from './dominios.js';
import { reduzirDanoNoAlvo } from './alvoCombate.js';

// QA - consequencias do efeito dominio_elemental. Contas feitas a mao.

const ef = (valor, escopo = 'fogo') => ({ atributo: 'dominio_elemental', propriedade: 'base', valor, escopo });
const ficha = (treinado, bonus, extra = {}) => ({
    poderes: [{ id: 1, nome: 'Forma do Vento', ativa: true, efeitos: bonus ? [ef(bonus)] : [], efeitosPassivos: [] }],
    dominios: treinado ? { Fogo: { nivel: treinado, categoria: 'elementos_basicos' } } : {}, ...extra,
});
const magia = { nome: 'Bola', elemento: 'Fogo', custoValor: 100, custoValorMax: 200 };

describe('consequencias', () => {
    it('custo: treinado 4 + 2 = nivel 6, custa 40%', () => {
        expect(custoMagiaComDominio(ficha(4, 2), magia)).toMatchObject({ nivel: 6, pct: 60, custo: 40, custoMax: 80, absoluto: false });
    });
    it('custo zero a partir do 9 alcancado pelo efeito; desligado volta', () => {
        const f = ficha(7, 2);
        expect(custoMagiaComDominio(f, magia)).toMatchObject({ nivel: 9, custo: 0, custoMax: 0, absoluto: true });
        f.poderes[0].ativa = false;
        expect(custoMagiaComDominio(f, magia)).toMatchObject({ nivel: 7, custo: 30, custoMax: 60, absoluto: false });
    });
    it('pct, fracao e resistencia ao ultimo golpe', () => {
        const f = ficha(2, 3, { combate: { ultimoElementoRecebido: 'Fogo' } });
        expect(getPctDominio(f, 'Fogo')).toBe(50);
        expect(getFracaoDominio(f, 'Fogo')).toBeCloseTo(0.5, 9);
        expect(getFracaoResistenciaElemental(f)).toBeCloseTo(0.5, 9);
    });
    it('Overcharge: nivel 5 = x1.6 e 5 de fadiga; nivel 10 = x1.2 e 0', () => {
        expect(calcularMultiplicadorOvercharge(ficha(3, 2), 'Fogo')).toBeCloseTo(1.6, 9);
        expect(calcularGanhoFadigaOvercharge(ficha(3, 2), 'Fogo')).toBeCloseTo(5, 9);
        expect(calcularMultiplicadorOvercharge(ficha(9, 5), 'Fogo')).toBeCloseTo(1.2, 9);
        expect(calcularGanhoFadigaOvercharge(ficha(9, 5), 'Fogo')).toBeCloseTo(0, 9);
    });
    it('reducao do defensor (4+2=6) contra atacante (1+2=3): 22,5% de 1000 = 775', () => {
        const alvo = { isPersonagem: true, ficha: ficha(4, 2) };
        const r = reduzirDanoNoAlvo(alvo, 1000, 'Fogo', { nivelAtacante: getNivelDominio(ficha(1, 2), 'Fogo') });
        expect(r.final).toBe(775);
    });
    it('efeito do atacante anula a vantagem do defensor', () => {
        const alvo = { isPersonagem: true, ficha: ficha(5, 0) };
        const r = reduzirDanoNoAlvo(alvo, 1000, 'Fogo', { nivelAtacante: getNivelDominio(ficha(2, 4), 'Fogo') });
        expect(r.final).toBe(1000);
    });
});

describe('definirNivelDominio grava so o treinado', () => {
    it('com o efeito ligado, grava o numero pedido', () => {
        const f = ficha(3, 2);
        expect(definirNivelDominio(f, 'Fogo', 4)).toBe(4);
        expect(f.dominios.Fogo.nivel).toBe(4);
        expect(getNivelDominio(f, 'Fogo')).toBe(6);
    });
    it('cria a entrada sem somar o bonus; 0 apaga e o bonus continua', () => {
        const f = ficha(0, 2);
        definirNivelDominio(f, 'Fogo', 1);
        expect(f.dominios.Fogo.nivel).toBe(1);
        definirNivelDominio(f, 'Fogo', 0);
        expect(f.dominios.Fogo).toBeUndefined();
        expect(getNivelDominio(f, 'Fogo')).toBe(2);
    });
    it('ler nao altera a ficha', () => {
        const f = ficha(3, 2);
        const antes = JSON.stringify(f);
        custoMagiaComDominio(f, magia);
        getNivelDominio(f, 'Fogo');
        expect(JSON.stringify(f)).toBe(antes);
    });
});
