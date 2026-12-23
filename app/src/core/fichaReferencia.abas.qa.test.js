import { describe, it, expect } from 'vitest';
import {
    chaveAba, normalizarAbas, abasEncontradas, indiceDaReferencia, lerReferencia,
    MAX_ABAS, MAX_TITULO_ABA, MAX_CAPITULO_ABA,
} from './fichaReferencia';

const FICHA = ['Intro', 'oi', 'Poder: Fenix', 'Elementos:', 'fogo azul', 'Chama Azul:', 'queima', 'Elemento Astral', 'Chama Negra:', 'queima estrelas'].join('\n');
const ABAS = ['Poder: Fenix', 'Elemento Astral'];
const marcadas = (t, abas) => indiceDaReferencia(t, abas).filter(s => s.aba).map(s => s.titulo);

describe('chaveAba / normalizarAbas', () => {
    it.each(['# Poder: Fênix', '=== Poder: Fênix ===', '**Poder: Fênix**', '**Poder: Fênix**:', 'Poder:  Fênix:', '\u2063poder: fenix'])('%s → mesma chave', (l) => {
        expect(chaveAba(l)).toBe('poder: fenix');
    });
    it('vazios e tipos errados', () => {
        for (const v of [undefined, null, '', '   ']) expect(chaveAba(v)).toBe('');
        for (const v of [undefined, null, 'abc', 7, {}, []]) expect(normalizarAbas(v)).toEqual([]);
    });
    it('array ou objeto, sem repetidas, com limites', () => {
        expect(normalizarAbas(['A', 'a:', '**A**', '', null, ' B '])).toEqual(['A', 'B']);
        expect(normalizarAbas({ 0: 'A', 1: 'B' })).toEqual(['A', 'B']);
        expect(normalizarAbas(Array.from({ length: MAX_ABAS + 50 }, (_, i) => `Aba ${i}`))).toHaveLength(MAX_ABAS);
        expect(normalizarAbas(['x'.repeat(500)])[0]).toHaveLength(MAX_TITULO_ABA);
    });
});

describe('abas na leitura', () => {
    it('linha sem cara de título vira parte; inexistentes não entram', () => {
        expect(marcadas(FICHA, ABAS)).toEqual(ABAS);
        expect(abasEncontradas(FICHA, [...ABAS, 'Nada'])).toEqual(ABAS);
        expect(abasEncontradas('', ABAS)).toEqual([]);
    });
    it('título com mais de 60 caracteres é reconhecido', () => {
        const nome = 'Poder: ' + 'Fenix '.repeat(14).trim();
        expect(marcadas(`a\n${nome}\nfogo`, [nome])).toHaveLength(1);
    });
    it('uma linha só por aba: a sem ":" vence a com ":"', () => {
        const t = 'Poder: Fenix\nElementos:\nfogo\nElementos\nar';
        const s = indiceDaReferencia(t, ['Poder: Fenix', 'Elementos']);
        expect(s.map(x => [x.titulo, !!x.aba])).toEqual([['Poder: Fenix', true], ['Elementos', false], ['Elementos', true]]);
    });
    it('só com ":" vale a primeira', () => {
        const s = indiceDaReferencia('Elementos:\nfogo\nElementos:\nar', ['Elementos']);
        expect(s.map(x => !!x.aba)).toEqual([true, false]);
    });
    it('a aba vai até a próxima, com caminho começando nela e sem U+2063', () => {
        const r = lerReferencia(FICHA, 'fenix', 1, { abas: ABAS });
        expect(r.texto).toContain('Poder: Fenix › ');
        expect(r.texto).toContain('Chama Azul');
        expect(r.texto).not.toContain('Chama Negra');
        expect(JSON.stringify(r)).not.toContain('\u2063');
    });
    it('partes de 2 abas: avisa "abas diferentes"', () => {
        const t = 'Aba Fogo Um\nx\nAba Fogo Dois\ny';
        expect(lerReferencia(t, 'fogo', 1, { abas: ['Aba Fogo Um', 'Aba Fogo Dois'] }).aviso).toMatch(/abas diferentes/);
        expect(lerReferencia(t, 'um', 1, { abas: ['Aba Fogo Um', 'Aba Fogo Dois'] }).aviso).toBeUndefined();
    });
    it('índice traz as abas, sem U+2063', () => {
        const r = lerReferencia(FICHA, '', 1, { abas: ABAS });
        expect(r.abas).toEqual(ABAS);
        expect(JSON.stringify(r)).not.toContain('\u2063');
    });
    it('aba maior que MAX_CAPITULO_ABA é cortada com aviso', () => {
        const secao = (i) => `Golpe ${i}:\n${'z'.repeat(5000)}`;
        const t = `Aba Grande\nx\n${Array.from({ length: 16 }, (_, i) => secao(i)).join('\n')}`;
        const r = lerReferencia(t, 'aba grande', 1, { abas: ['Aba Grande'] });
        expect(r.cortado).toContain('Aba Grande');
        expect(r.encontradas.length).toBeLessThan(17);
        expect(r.encontradas.length).toBeGreaterThan(MAX_CAPITULO_ABA / 6000);
    });
    it('sem abas (ou abas inválidas) nada muda', () => {
        for (const q of ['', 'fogo', 'chama']) {
            const base = lerReferencia(FICHA, q);
            for (const abas of [undefined, null, [], {}, 'x', ['Não existe']]) expect(lerReferencia(FICHA, q, 1, { abas })).toEqual(base);
        }
    });
});

describe('o texto da ficha não se perde ao marcar uma aba', () => {
    it('linha longa (>60) marcada como aba continua inteira no texto lido', () => {
        const frase = 'O portador invoca as chamas eternas do submundo causando 500 de dano em toda a area';
        const t = `um\n\n${frase}\n\nfim`;
        const titulo = indiceDaReferencia(`# a\nx\n# b\ny\n${frase}`, [frase]).find(s => s.aba).titulo;
        const r = lerReferencia(t, 'portador', 1, { abas: [titulo] });
        expect(r.texto).toContain('em toda a area');
    });
    it('aba sem letras ("2024") é recusada dos dois lados (nunca vira título de seção)', () => {
        const t = '# A\nx\n2024\ncoisa\n# B\ny';
        expect(abasEncontradas(t, ['2024'])).toEqual([]);
        expect(marcadas(t, ['2024'])).toEqual([]);
    });
});

describe('aba numa ficha quase sem títulos (dividida por parágrafos)', () => {
    it('a aba marcada continua sendo uma parte', () => {
        const p = 'lorem ipsum '.repeat(150);
        const t = `Intro curta.\n\nPoder: Fenix\n\n${p}\n\n${p}\n\n${p}`;
        const abas = indiceDaReferencia(t, ['Poder: Fenix']).filter(x => x.aba).map(x => x.titulo);
        expect(abas).toEqual(['Poder: Fenix']);
        const colada = indiceDaReferencia('Intro curta.\nPoder: Fenix\nchama azul\n\n' + p, ['Poder: Fenix']).filter(x => x.aba).map(x => x.titulo);
        expect(colada).toEqual(['Poder: Fenix']);
    });
});
