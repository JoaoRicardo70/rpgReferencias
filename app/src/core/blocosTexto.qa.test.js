import { describe, it, expect } from 'vitest';
import { ehTitulo, separarBlocos, juntarBlocos, formatarTamanho, MAX_BLOCOS, TAMANHO_BLOCO_SEM_TITULO } from './blocosTexto';

const titulos = (t) => separarBlocos(t).map(b => b.titulo);

describe('ehTitulo', () => {
    it.each(['# Poderes', '### Sub', '=== Poderes ===', '--- PODERES ---', '【Armas】', '[Armas]', 'PODERES DO CLÃ', 'Habilidades:', 'Técnicas de Fogo:', '1. Poderes', 'IV) Formas', '🔥 Fogo', '⚔️ Armas'])('título: %s', (l) => {
        expect(ehTitulo(l)).toBe(true);
    });
    it.each(['- Dano: 5', '-Dano:', '• FOGO', '→ Efeito:', 'a) Golpe:', '* Custo', '+ Bônus:', '— Alcance:', 'Um texto comum.', 'FOGO!', '12', '', '   ', null, undefined, 'x'.repeat(80).toUpperCase(), 'uma frase com sete palavras bem aqui mesmo:'])('não é título: %s', (l) => {
        expect(ehTitulo(l)).toBe(false);
    });
    it.each(['**Habilidades:**', '**PODERES**', '*** Poderes ***'])('título em negrito/decorado com asterisco: %s', (l) => {
        expect(ehTitulo(l)).toBe(true);
    });
});

describe('separarBlocos', () => {
    it('vazio/nulo → []', () => { ['', '  \n\n ', null, undefined].forEach(t => expect(separarBlocos(t)).toEqual([])); });
    it('divide por títulos, com ids, ordem e tamanho; preserva o conteúdo', () => {
        const t = 'Intro solta\n# Fogo\nbola\n\n# Gelo\nlança\n# Luz\nraio';
        const b = separarBlocos(t);
        expect(b.map(x => x.titulo)).toEqual(['Intro solta', 'Fogo', 'Gelo', 'Luz']);
        expect(b.map(x => x.id)).toEqual(['b0', 'b1', 'b2', 'b3']);
        b.forEach(x => expect(x.tamanho).toBe(x.texto.length));
        expect(b.map(x => x.texto).join('\n').replace(/\n+/g, '\n')).toBe(t.replace(/\n+/g, '\n'));
    });
    it('CRLF e CR viram LF', () => {
        const b = separarBlocos('# A\r\num\r\n# B\r\ndois\r# C\rtres');
        expect(b).toHaveLength(3);
        expect(b.some(x => x.texto.includes('\r'))).toBe(false);
    });
    it('linhas só separadoras dividem e somem', () => {
        const b = separarBlocos('# A\num\n-----\nsolto\n═══\n# B\ndois');
        expect(b.map(x => x.texto)).toEqual(['# A\num', 'solto', '# B\ndois']);
    });
    it('itens de lista ficam dentro da seção', () => {
        const b = separarBlocos('Poderes:\n- Dano:\n-Custo:\n• FOGO\n→ Efeito:\na) Golpe:\nArmas:\nespada\nItens:\npoção');
        expect(b.map(x => x.titulo)).toEqual(['Poderes', 'Armas', 'Itens']);
        expect(b[0].texto).toContain('• FOGO');
    });
    it('sem títulos: parágrafos juntados até o limite', () => {
        const p = `${'a'.repeat(900)}.`;
        const b = separarBlocos([p, p, p].join('\n\n'));
        expect(b).toHaveLength(3);
        expect(separarBlocos(['um.', 'dois.', 'três.'].join('\n\n'))).toHaveLength(1);
        b.forEach(x => expect(x.tamanho).toBeLessThanOrEqual(TAMANHO_BLOCO_SEM_TITULO));
    });
    it('um título só: usa parágrafos se derem mais seções', () => {
        const p = `${'b'.repeat(1400)}.`;
        const b = separarBlocos(`# Ficha\n\n${[p, p, p, p].join('\n\n')}`);
        expect(b.length).toBeGreaterThanOrEqual(4);
    });
    it(`nunca passa de MAX_BLOCOS (${MAX_BLOCOS}) e não perde texto`, () => {
        const t = Array.from({ length: 400 }, (_, i) => `# Sec ${i}\ncorpo${i}`).join('\n');
        const b = separarBlocos(t);
        expect(b).toHaveLength(MAX_BLOCOS);
        const tudo = b.map(x => x.texto).join('\n');
        for (let i = 0; i < 400; i++) expect(tudo).toContain(`corpo${i}`);
    });
    it('título longo demais no parágrafo é cortado em 60', () => {
        const b = separarBlocos(`${'palavra '.repeat(30)}.`);
        expect(Array.from(b[0].titulo).length).toBeLessThanOrEqual(60);
    });
    it('muitas linhas em branco não travam', () => {
        const t0 = Date.now();
        separarBlocos(`# A\nx${'\n'.repeat(50000)}y\n# B\nz`);
        expect(Date.now() - t0).toBeLessThan(2000);
    });
});

describe('juntarBlocos / formatarTamanho', () => {
    const b = separarBlocos('# A\n1\n# B\n2\n# C\n3');
    it('mantém a ordem do texto; aceita Set ou array; ids desconhecidos ignorados', () => {
        expect(juntarBlocos(b, ['b2', 'b0', 'zz'])).toBe('# A\n1\n\n# C\n3');
        expect(juntarBlocos(b, new Set(['b1']))).toBe('# B\n2');
    });
    it('entradas inválidas → vazio', () => {
        expect(juntarBlocos(null, ['b0'])).toBe('');
        expect(juntarBlocos(b, null)).toBe('');
    });
    it('formatarTamanho', () => {
        expect(formatarTamanho(1)).toBe('1 caractere');
        expect(formatarTamanho(0)).toBe('0 caracteres');
        expect(formatarTamanho(12345)).toBe('12.345 caracteres');
        expect(formatarTamanho(undefined)).toBe('0 caracteres');
    });
    it('usa o helper de títulos', () => { expect(titulos('=== Poderes ===\nx')).toEqual(['Poderes']); });
});
