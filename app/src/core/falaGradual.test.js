import { describe, it, expect } from 'vitest';
import { VELOCIDADE_PADRAO, dividirEmFrases, frasesNovas, restoParaFalar } from './falaGradual.js';

describe('dividirEmFrases', () => {
    it('vazio/nulo', () => {
        expect(dividirEmFrases('')).toEqual([]);
        expect(dividirEmFrases(null)).toEqual([]);
        expect(dividirEmFrases(undefined)).toEqual([]);
        expect(dividirEmFrases('   \n ')).toEqual([]);
    });
    it('divide em . ! ? …', () => {
        expect(dividirEmFrases('Oi. Tudo bem? Sim! Talvez… Fim')).toEqual(['Oi.', 'Tudo bem?', 'Sim!', 'Talvez…', 'Fim']);
    });
    it('sem pontuacao e uma frase so', () => { expect(dividirEmFrases('so isso')).toEqual(['so isso']); });
    it('colapsa espacos e quebras', () => { expect(dividirEmFrases('a   b\n\nc.   d')).toEqual(['a b c.', 'd']); });
    it('frase longa quebra na virgula, cada parte <= 220', () => {
        const longa = Array.from({ length: 30 }, (_, i) => `palavra${i}`).join(', ') + '.';
        const r = dividirEmFrases(longa);
        expect(r.length).toBeGreaterThan(1);
        r.forEach(p => expect(p.length).toBeLessThanOrEqual(220));
        expect(r.join(' ').replace(/\s+/g, ' ')).toBe(longa);
        expect(r[0].endsWith(',')).toBe(true);
    });
    it('frase longa sem virgula quebra em espaco', () => {
        const longa = Array.from({ length: 80 }, () => 'abcde').join(' ');
        const r = dividirEmFrases(longa);
        expect(r.length).toBeGreaterThan(1);
        r.forEach(p => expect(p.length).toBeLessThanOrEqual(220));
        expect(r.join(' ')).toBe(longa);
    });
    it('palavra gigante sem espaco e cortada', () => {
        const r = dividirEmFrases('x'.repeat(500));
        r.forEach(p => expect(p.length).toBeLessThanOrEqual(220));
        // O corte seco não perde nenhum caractere.
        expect(r.join('')).toBe('x'.repeat(500));
    });
});

describe('VELOCIDADE_PADRAO', () => { it('e 1.2', () => expect(VELOCIDADE_PADRAO).toBe(1.2)); });

describe('frasesNovas', () => {
    it('sem frase completa nao fala nada', () => {
        expect(frasesNovas('Olá, estou pensan')).toEqual({ frases: [], consumido: 0, falado: '' });
    });
    it('ponto no fim do parcial (sem espaco depois) ainda nao e completo', () => {
        expect(frasesNovas('Olá.').frases).toEqual([]);
    });
    it('fala a frase completa e guarda o consumido', () => {
        const r = frasesNovas('Olá, tudo bem? Estou ')
        expect(r.frases).toEqual(['Olá, tudo bem?']);
        expect(r.consumido).toBeGreaterThan(0);
        expect(r.falado).toBe('Olá, tudo bem?');
    });
    it('incremental: nao repete o que ja foi falado', () => {
        let r = frasesNovas('Primeira. Segunda aind');
        expect(r.frases).toEqual(['Primeira.']);
        r = frasesNovas('Primeira. Segunda ainda vem. Terce', r.consumido, r.falado);
        expect(r.frases).toEqual(['Segunda ainda vem.']);
        const r3 = frasesNovas('Primeira. Segunda ainda vem. Terce', r.consumido, r.falado);
        expect(r3.frases).toEqual([]);
        expect(r3.consumido).toBe(r.consumido);
    });
    it('ignora espacos/quebra no comeco', () => {
        const r = frasesNovas('\n\n  Oi tudo. Resto');
        expect(r.frases).toEqual(['Oi tudo.']);
        const r2 = frasesNovas('Oi tudo. Resto e mais. ', r.consumido, r.falado);
        expect(r2.frases).toEqual(['Resto e mais.']);
    });
    it('recomeca do zero quando o parcial nao comeca com o que foi falado', () => {
        const a = frasesNovas('Vou consultar a ficha. Aguarde um instante');
        expect(a.frases).toEqual(['Vou consultar a ficha.']);
        const b = frasesNovas('Achei o dado. Pronto. ', a.consumido, a.falado);
        expect(b.frases).toEqual(['Achei o dado.', 'Pronto.']);
    });
    it('para na cerca de codigo', () => {
        const r = frasesNovas('Veja isso. Agora ```js\nfoo(); bar.\n```\nDepois. ');
        expect(r.frases).toEqual(['Veja isso.']);
        const r2 = frasesNovas('Veja isso. ```js\nx. y. z. ', r.consumido, r.falado);
        expect(r2.frases).toEqual([]);
    });
    it('cerca logo no inicio: nada', () => { expect(frasesNovas('```\ncodigo. aqui. ').frases).toEqual([]); });
    it('quebra de linha encerra frase', () => {
        expect(frasesNovas('Titulo sem ponto\nOutra linha').frases).toEqual(['Titulo sem ponto']);
    });
    it('parcial vazio/nulo', () => {
        expect(frasesNovas('').frases).toEqual([]);
        expect(frasesNovas(null).frases).toEqual([]);
    });
    it('markdown vira texto falado', () => {
        const r = frasesNovas('Isso é **forte**. Mais ');
        expect(r.frases).toEqual(['Isso é forte.']);
    });
    it('aspas/parenteses depois do ponto fecham a frase', () => {
        expect(frasesNovas('Ele disse "sim." Depois ').frases.length).toBe(1);
    });
});

describe('restoParaFalar', () => {
    it('sem nada falado, fala tudo', () => {
        expect(restoParaFalar('Um. Dois.')).toEqual(['Um.', 'Dois.']);
    });
    it('fala so o que falta depois do consumido', () => {
        const r = frasesNovas('Um. Dois ainda');
        expect(restoParaFalar('Um. Dois ainda termina.', r.consumido, r.falado)).toEqual(['Dois ainda termina.']);
    });
    it('final com trim vs parcial com quebra no comeco', () => {
        const r = frasesNovas('\nUm. Dois');
        expect(restoParaFalar('Um. Dois fim.', r.consumido, r.falado)).toEqual(['Dois fim.']);
    });
    it('tudo ja falado: nada', () => {
        const r = frasesNovas('Um. Dois. ');
        expect(restoParaFalar('Um. Dois.', r.consumido, r.falado)).toEqual([]);
    });
    it('final diferente do que foi falado: fala do zero', () => {
        const r = frasesNovas('Rodada um. Resto');
        expect(restoParaFalar('Resposta nova. Fim.', r.consumido, r.falado)).toEqual(['Resposta nova.', 'Fim.']);
    });
    it('final vazio/nulo', () => {
        expect(restoParaFalar('')).toEqual([]);
        expect(restoParaFalar(null)).toEqual([]);
    });
    it('codigo apos a cerca e falado ao final (so o texto limpo)', () => {
        const r = frasesNovas('Veja. ```js\ncodigo\n``` Depois');
        const resto = restoParaFalar('Veja. ```js\ncodigo\n``` Depois', r.consumido, r.falado);
        expect(resto.join(' ')).toContain('Depois');
    });
});
