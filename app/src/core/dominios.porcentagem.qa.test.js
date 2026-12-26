// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { produce } from 'immer';
import {
    pctDoNivelDominio, getPctDominio, fatorCustoDominio, custoMagiaComDominio, definirNivelDominio,
    categoriaDominioDoCapitulo, NIVEL_CUSTO_ZERO_DOMINIO, getNivelDominio, getNivelDominioTreinado, chaveDominio,
} from './dominios.js';

// QA — Domínio em % no Grimório: as magias seguem o Domínio, custo × (1 − nível/10), zero do nível 9 em diante.

const ficha = (dominios = {}, hierarquia = {}) => ({ dominios, hierarquia });
const infFogo = { infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Fogo' }; // piso 6
const singFogo = { singularidade: '0', singularidadeVertente: 'Elemental', singularidadeElemento: 'Fogo' }; // piso 9

describe('pctDoNivelDominio', () => {
    it.each([[0, 0], [1, 10], [4, 40], [9, 90], [10, 100], ['7', 70], [4.5, 45]])('nível %s → %s%%', (n, pct) => {
        expect(pctDoNivelDominio(n)).toBe(pct);
    });
    it('limita a 0-100', () => {
        expect(pctDoNivelDominio(15)).toBe(100);
        expect(pctDoNivelDominio(-3)).toBe(0);
    });
    it.each([null, undefined, NaN, 'abc', '', {}])('valor inválido %s → 0', (v) => {
        expect(pctDoNivelDominio(v)).toBe(0);
    });
});

describe('fatorCustoDominio', () => {
    it.each([[0, 1], [1, 0.9], [2, 0.8], [3, 0.7], [4, 0.6], [5, 0.5], [6, 0.4], [7, 0.3], [8, 0.2]])('nível %s → fator %s (linear, sem lixo de ponto flutuante)', (n, f) => {
        expect(fatorCustoDominio(n)).toBe(f);
    });
    it('nível 9 e 10 (Absoluto/Eterno) → 0', () => {
        expect(NIVEL_CUSTO_ZERO_DOMINIO).toBe(9);
        expect(fatorCustoDominio(9)).toBe(0);
        expect(fatorCustoDominio(10)).toBe(0);
        expect(fatorCustoDominio(99)).toBe(0);
    });
    it('fracionário abaixo de 9 ainda paga (8.9 → 0,11)', () => {
        expect(fatorCustoDominio(8.9)).toBe(0.11);
    });
    it.each([null, undefined, 'abc', NaN, -5])('inválido/negativo %s → custo cheio (1)', (v) => {
        expect(fatorCustoDominio(v)).toBe(1);
    });
    it('string numérica funciona', () => {
        expect(fatorCustoDominio('4')).toBe(0.6);
    });
    it('nunca sai de [0, 1]', () => {
        for (let n = -2; n <= 12; n += 0.25) {
            const f = fatorCustoDominio(n);
            expect(f).toBeGreaterThanOrEqual(0);
            expect(f).toBeLessThanOrEqual(1);
        }
    });
});

describe('getPctDominio', () => {
    it('treinado vira %', () => {
        expect(getPctDominio(ficha({ Fogo: { nivel: 4 } }), 'Fogo')).toBe(40);
    });
    it('sem acento / maiúscula', () => {
        expect(getPctDominio(ficha({ 'Água': { nivel: 3 } }), 'agua')).toBe(30);
    });
    it('usa o piso da Hierarquia quando maior', () => {
        expect(getPctDominio(ficha({ Fogo: { nivel: 2 } }, infFogo), 'Fogo')).toBe(60);
    });
    it('ficha/nome inválidos → 0', () => {
        expect(getPctDominio(null, 'Fogo')).toBe(0);
        expect(getPctDominio(ficha(), '')).toBe(0);
        expect(getPctDominio(ficha({ fogo: {} }), 'Fogo')).toBe(0); // gaveta legada sem .nivel
    });
});

describe('custoMagiaComDominio', () => {
    it('nível 4: 10% vira 6%, máximo 30% vira 18%', () => {
        const r = custoMagiaComDominio(ficha({ Fogo: { nivel: 4 } }), { elemento: 'Fogo', custoValor: 10, custoValorMax: 30 });
        expect(r).toEqual({ base: 10, baseMax: 30, fator: 0.6, nivel: 4, pct: 40, inato: false, absoluto: false, custo: 6, custoMax: 18 });
    });
    it('sem Domínio: custo cheio', () => {
        const r = custoMagiaComDominio(ficha(), { elemento: 'Fogo', custoValor: 12 });
        expect(r).toMatchObject({ fator: 1, nivel: 0, pct: 0, custo: 12, custoMax: 12, absoluto: false });
    });
    it('Absoluto (piso 9 pela Singularidade): custo 0 e absoluto', () => {
        const r = custoMagiaComDominio(ficha({}, singFogo), { elemento: 'Fogo', custoValor: 50, custoValorMax: 80 });
        expect(r).toMatchObject({ nivel: 9, pct: 90, fator: 0, custo: 0, custoMax: 0, absoluto: true });
    });
    it('inato: fator 0, não é "absoluto" e mostra a % do Domínio mesmo assim', () => {
        const r = custoMagiaComDominio(ficha({ Fogo: { nivel: 9 } }), { elemento: 'Fogo', custoValor: 10 }, true);
        expect(r).toMatchObject({ inato: true, absoluto: false, fator: 0, custo: 0, pct: 90 });
    });
    it('máximo menor que o mínimo: baseMax = base', () => {
        const r = custoMagiaComDominio(ficha({ Fogo: { nivel: 5 } }), { elemento: 'Fogo', custoValor: 20, custoValorMax: 5 });
        expect(r.baseMax).toBe(20);
        expect(r.custoMax).toBe(10);
    });
    it('arredonda em duas casas (7% × 0,3 = 2,1)', () => {
        const r = custoMagiaComDominio(ficha({ Fogo: { nivel: 7 } }), { elemento: 'Fogo', custoValor: 7 });
        expect(r.custo).toBe(2.1);
    });
    it('sem elemento → Neutro', () => {
        const r = custoMagiaComDominio(ficha({ Neutro: { nivel: 2 } }), { custoValor: 10 });
        expect(r).toMatchObject({ nivel: 2, custo: 8 });
    });
    it.each([['abc'], [-10], [null], [undefined], [Infinity]])('custo inválido %s → 0', (c) => {
        const r = custoMagiaComDominio(ficha({ Fogo: { nivel: 3 } }), { elemento: 'Fogo', custoValor: c, custoValorMax: c });
        expect(r.base).toBe(0);
        expect(r.custo).toBe(0);
        expect(r.custoMax).toBe(0);
    });
    it('custo em string numérica', () => {
        expect(custoMagiaComDominio(ficha({ Fogo: { nivel: 5 } }), { elemento: 'Fogo', custoValor: '10' }).custo).toBe(5);
    });
    it('magia e ficha nulas não quebram', () => {
        expect(custoMagiaComDominio(null, null)).toMatchObject({ base: 0, custo: 0, nivel: 0, fator: 1 });
        expect(custoMagiaComDominio(undefined, undefined, true)).toMatchObject({ base: 0, custo: 0, inato: true, fator: 0 });
    });
});

describe('definirNivelDominio', () => {
    it('cria a entrada com a categoria dada e devolve o nível', () => {
        const f = ficha();
        expect(definirNivelDominio(f, 'Fogo', 4, 'elementos_basicos')).toBe(4);
        expect(f.dominios).toEqual({ Fogo: { nivel: 4, categoria: 'elementos_basicos' } });
        expect(getNivelDominio(f, 'Fogo')).toBe(4);
    });
    it('categoria padrão: elementos_basicos (também com categoria vazia)', () => {
        const f = ficha();
        definirNivelDominio(f, 'Raio', 2);
        definirNivelDominio(f, 'Vento', 2, '');
        expect(f.dominios.Raio.categoria).toBe('elementos_basicos');
        expect(f.dominios.Vento.categoria).toBe('elementos_basicos');
    });
    it('acha a entrada existente sem acento/maiúscula e mantém a categoria e outros campos', () => {
        const f = ficha({ 'Água': { nivel: 2, categoria: 'elementos_basicos', extra: 'x' } });
        definirNivelDominio(f, 'agua', 7, 'outra');
        expect(f.dominios).toEqual({ 'Água': { nivel: 7, categoria: 'elementos_basicos', extra: 'x' } });
    });
    it('nome com "/" grava com chave segura para o Firebase e acha de novo depois', () => {
        const f = ficha();
        definirNivelDominio(f, 'Truques Arcanos/Negros', 3, 'mana');
        const chave = chaveDominio('Truques Arcanos/Negros');
        expect(Object.keys(f.dominios)).toEqual([chave]);
        expect(chave).not.toMatch(/[/.#$[\]]/);
        definirNivelDominio(f, 'Truques Arcanos/Negros', 5, 'mana');
        expect(Object.keys(f.dominios)).toEqual([chave]);
        expect(f.dominios[chave].nivel).toBe(5);
    });
    it('nível 0 apaga a entrada treinada; o piso da Hierarquia continua valendo', () => {
        const f = ficha({ Fogo: { nivel: 8, categoria: 'elementos_basicos' } }, infFogo);
        expect(definirNivelDominio(f, 'fogo', 0)).toBe(0);
        expect(f.dominios).toEqual({});
        expect(getNivelDominioTreinado(f, 'Fogo')).toBe(0);
        expect(getNivelDominio(f, 'Fogo')).toBe(6);
    });
    it('nível 0 sem entrada não cria nada', () => {
        const f = ficha({ Gelo: { nivel: 1 } });
        definirNivelDominio(f, 'Fogo', 0);
        expect(f.dominios).toEqual({ Gelo: { nivel: 1 } });
    });
    it('arredonda e limita (4,6 → 5; 15 → 10; -2 → apaga)', () => {
        const f = ficha({ Fogo: { nivel: 3 } });
        expect(definirNivelDominio(f, 'Fogo', 4.6)).toBe(5);
        expect(definirNivelDominio(f, 'Fogo', 15)).toBe(10);
        expect(f.dominios.Fogo.nivel).toBe(10);
        expect(definirNivelDominio(f, 'Fogo', -2)).toBe(0);
        expect(f.dominios.Fogo).toBeUndefined();
    });
    it('nível em string ("70"/10 vindo do slider já convertido) e lixo', () => {
        const f = ficha();
        expect(definirNivelDominio(f, 'Fogo', '7')).toBe(7);
        expect(definirNivelDominio(f, 'Fogo', 'abc')).toBe(0);
        expect(f.dominios.Fogo).toBeUndefined();
    });
    it('ignora gaveta legada sem .nivel com o mesmo nome (não a confunde com o Domínio)', () => {
        const f = ficha({ mana: {}, aura: {} });
        definirNivelDominio(f, 'Aura Pura', 2, 'aura');
        expect(f.dominios.mana).toEqual({});
        expect(f.dominios.aura).toEqual({});
        expect(f.dominios['Aura Pura']).toEqual({ nivel: 2, categoria: 'aura' });
    });
    it('cria ficha.dominios quando falta ou não é objeto', () => {
        const a = {};
        definirNivelDominio(a, 'Fogo', 1);
        expect(a.dominios).toEqual({ Fogo: { nivel: 1, categoria: 'elementos_basicos' } });
        const b = { dominios: 'lixo' };
        definirNivelDominio(b, 'Fogo', 1);
        expect(b.dominios).toEqual({ Fogo: { nivel: 1, categoria: 'elementos_basicos' } });
    });
    it('ficha ou nome ausentes → 0 sem quebrar', () => {
        expect(definirNivelDominio(null, 'Fogo', 3)).toBe(0);
        const f = ficha();
        expect(definirNivelDominio(f, '', 3)).toBe(0);
        expect(definirNivelDominio(f, null, 3)).toBe(0);
        expect(f.dominios).toEqual({});
    });
    it('funciona dentro de um rascunho Immer (sem mutar o original)', () => {
        const original = Object.freeze({ dominios: Object.freeze({ Fogo: Object.freeze({ nivel: 2, categoria: 'elementos_basicos' }) }) });
        const nova = produce(original, (d) => { definirNivelDominio(d, 'Fogo', 6); definirNivelDominio(d, 'Gelo', 3, 'elementos_avancados'); });
        expect(original.dominios.Fogo.nivel).toBe(2);
        expect(nova.dominios).toEqual({ Fogo: { nivel: 6, categoria: 'elementos_basicos' }, Gelo: { nivel: 3, categoria: 'elementos_avancados' } });
        const apagada = produce(nova, (d) => { definirNivelDominio(d, 'FOGO', 0); });
        expect(apagada.dominios).toEqual({ Gelo: { nivel: 3, categoria: 'elementos_avancados' } });
        expect(nova.dominios.Fogo.nivel).toBe(6);
    });
});

describe('categoriaDominioDoCapitulo', () => {
    it.each([
        ['basicos', 'elementos_basicos'], ['basicos_verdadeiros', 'elementos_basicos_verdadeiros'],
        ['avancados', 'elementos_avancados'], ['avancados_verdadeiros', 'elementos_avancados_verdadeiros'],
        ['primordiais', 'primordiais'], ['primordiais_verdadeiros', 'primordiais'], ['absolutos', 'primordiais'],
        ['astrais', 'astral'], ['chakra', 'chakra'], ['mana', 'mana'], ['aura', 'aura'], ['corpo', 'marciais'], ['compostos', 'aura'],
    ])('%s → %s', (cap, cat) => {
        expect(categoriaDominioDoCapitulo(cap)).toBe(cat);
    });
    it.each(['extras', 'forca', 'capitulo_criado', '', undefined, null, 'toString', '__proto__', 'constructor', 'hasOwnProperty'])('desconhecido %s → elementos_basicos', (cap) => {
        expect(categoriaDominioDoCapitulo(cap)).toBe('elementos_basicos');
    });
    it('toda categoria devolvida existe na Hierarquia de Domínios (página 3)', () => {
        const PAGINA3 = ['elementos_basicos', 'elementos_basicos_verdadeiros', 'elementos_avancados', 'elementos_avancados_verdadeiros', 'mana', 'chakra', 'aura', 'primordiais', 'astral', 'marciais', 'armas', 'cura', 'summons'];
        ['basicos', 'basicos_verdadeiros', 'avancados', 'avancados_verdadeiros', 'primordiais', 'primordiais_verdadeiros', 'absolutos', 'astrais', 'chakra', 'mana', 'aura', 'corpo', 'compostos', 'x']
            .forEach(cap => expect(PAGINA3).toContain(categoriaDominioDoCapitulo(cap)));
    });
});
