import { describe, it, expect } from 'vitest';
import { LINHAS_PADRAO } from './fronteirasPadraoDados';

describe('LINHAS_PADRAO (dados da grade 320x204)', () => {
    it('e um array de 204 strings nao vazias', () => {
        expect(Array.isArray(LINHAS_PADRAO)).toBe(true);
        expect(LINHAS_PADRAO).toHaveLength(204);
        LINHAS_PADRAO.forEach(l => { expect(typeof l).toBe('string'); expect(l.length).toBeGreaterThan(0); });
    });
    it('cada linha so tem digitos, letras minusculas (ids a-z) e virgulas', () => {
        LINHAS_PADRAO.forEach((l, i) => { expect(l, `linha ${i}`).toMatch(/^[0-9a-z,]+$/); });
    });
    it('cada token termina com uma quantidade (digitos) precedida do id; sem tokens vazios', () => {
        LINHAS_PADRAO.forEach((l, i) => {
            const tokens = l.split(',');
            tokens.forEach(t => expect(t, `linha ${i}`).toMatch(/^[0-9a-z][0-9]*$|^[0-9a-z]*[0-9]+$/));
            expect(tokens.every(t => t.length > 0)).toBe(true);
        });
    });
    it('as seis ultimas linhas sao a faixa uniforme "0320"', () => {
        expect(LINHAS_PADRAO.slice(-6)).toEqual(Array(6).fill('0320'));
    });
    it('cada linha cobre exatamente 320 colunas (id de 1 caractere + quantidade)', () => {
        const ruins = [];
        LINHAS_PADRAO.forEach((l, i) => { const soma = l.split(',').reduce((s, t) => s + Number(t.slice(1)), 0); if (soma !== 320) ruins.push([i, soma]); });
        expect(ruins).toEqual([]);
    });
    it('linhas sao strings imutaveis por copia; o array exportado e estavel entre importacoes', async () => {
        const outra = await import('./fronteirasPadraoDados');
        expect(outra.LINHAS_PADRAO).toBe(LINHAS_PADRAO);
    });
});
