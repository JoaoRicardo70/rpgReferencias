import { describe, it, expect } from 'vitest';
import { notaServe, limparObsidian, tituloDaNota, montarFichaDaPasta, MAX_NOTAS_PASTA } from './pastaFicha.js';
import { indiceDaReferencia, abasEncontradas } from './fichaReferencia.js';

describe('📁 ficha de referência por pasta (Obsidian)', () => {
    it('só notas de texto, fora de pastas escondidas', () => {
        expect(notaServe('Cofre/Técnicas/Katon.md')).toBe(true);
        expect(notaServe('Cofre/notas.txt')).toBe(true);
        expect(notaServe('Cofre/.obsidian/app.json')).toBe(false);
        expect(notaServe('Cofre/.trash/velha.md')).toBe(false);
        expect(notaServe('Cofre/anexos/foto.png')).toBe(false);
        expect(notaServe('')).toBe(false);
    });

    it('limpa a sintaxe do Obsidian', () => {
        const nota = [
            '---', 'tags: [fogo]', 'nivel: 3', '---',
            'Usa [[Chakra]] e [[Sharingan#Tomoe|o Sharingan]] junto com [[Elementos#Fogo]].',
            '%%nota escondida%%',
            '![[katon.png]]',
            '![[Selos de mão]]',
            '> [!warning]- Custo alto',
            '> Gasta 30% do Chakra ^bloco1',
        ].join('\n');
        const t = limparObsidian(nota);
        expect(t).not.toContain('tags:');
        expect(t).toContain('Usa Chakra e o Sharingan junto com Elementos > Fogo.');
        expect(t).not.toContain('nota escondida');
        expect(t).not.toContain('katon.png');
        expect(t).toContain('(ver: Selos de mão)');
        expect(t).toContain('> Custo alto');
        expect(t).not.toContain('^bloco1');
    });

    it('título pelo caminho dentro da pasta, curto', () => {
        expect(tituloDaNota('Cofre/Técnicas/Katon.md', 'Cofre')).toBe('Técnicas / Katon');
        expect(tituloDaNota('Katon.md')).toBe('Katon');
        const longo = tituloDaNota(`Cofre/${'Pasta muito comprida '.repeat(3)}/Katon.md`, 'Cofre');
        expect(longo).toBe('Katon');
    });

    it('monta a ficha: uma aba por nota, em ordem natural, e a ficha de referência acha as abas', () => {
        const r = montarFichaDaPasta([
            { caminho: 'Cofre/Técnicas/10 - Raikiri.md', texto: 'Chidori evoluído.' },
            { caminho: 'Cofre/Técnicas/2 - Katon.md', texto: 'Bola de fogo.' },
            { caminho: 'Cofre/Bio.md', texto: '---\nidade: 17\n---\nNinja de Konoha.' },
            { caminho: 'Cofre/.obsidian/workspace.json', texto: '{}' },
            { caminho: 'Cofre/Vazia.md', texto: '   ' },
            { caminho: 'Cofre/foto.png', texto: '' },
        ]);
        expect(r.abas).toEqual(['Bio', 'Técnicas / 2 - Katon', 'Técnicas / 10 - Raikiri']);
        expect(r.usadas).toBe(3);
        expect(r.ignoradas).toBe(3);
        expect(r.texto).toContain('# Bio\n\nNinja de Konoha.');
        expect(r.texto).not.toContain('idade: 17');
        expect(abasEncontradas(r.texto, r.abas)).toEqual(r.abas);
        const indice = indiceDaReferencia(r.texto, r.abas);
        expect(JSON.stringify(indice)).toContain('Raikiri');
    });

    it('títulos repetidos ganham número; acima do limite, avisa quantas ficaram de fora', () => {
        const r = montarFichaDaPasta([
            { caminho: 'A/Índice.md', texto: 'a' },
            { caminho: 'B/Índice.md', texto: 'b' },
        ].map(n => ({ ...n, caminho: `${'X'.repeat(70)}/${n.caminho}` })));
        expect(new Set(r.abas).size).toBe(2);
        const muitas = Array.from({ length: MAX_NOTAS_PASTA + 5 }, (_, i) => ({ caminho: `C/n${i}.md`, texto: 'x' }));
        expect(montarFichaDaPasta(muitas).cortadas).toBe(5);
        expect(montarFichaDaPasta(null).usadas).toBe(0);
    });

    it('um título dentro de outra nota não rouba a aba, e régua no topo não é propriedade', () => {
        const r = montarFichaDaPasta([
            { caminho: 'C/Bio.md', texto: 'Resumo.\n\n## Katon\nVer a nota própria.' },
            { caminho: 'C/Katon.md', texto: 'Bola de fogo gigante.' },
        ]);
        const secoes = indiceDaReferencia(r.texto, r.abas);
        const katon = secoes.find(x => x.titulo === 'Katon');
        expect(katon).toBeTruthy();
        expect(r.texto).toContain('**Katon**');
        expect(limparObsidian('---\n\nTexto entre réguas\n\n---\nfim')).toContain('Texto entre réguas');
        expect(limparObsidian('---\ntags: [a]\n---\ncorpo')).toBe('corpo');
        expect(limparObsidian('```js\nprintf("%% a %%");\n[[nao mexe]]\n```\nfora [[Link]]')).toContain('printf("%% a %%");\n[[nao mexe]]');
        expect(limparObsidian('> [!warning]\n> Gasta Chakra')).toBe('> warning\n> Gasta Chakra');
        expect(limparObsidian('a\n%%\nsegredo\n```\ncodigo\n```\n%%\nb')).toBe('a\n\nb');
        expect(montarFichaDaPasta([{ caminho: 'C/A.md', texto: 'x\n  ## B' }, { caminho: 'C/B.md', texto: 'y' }]).texto).toContain('**B**');
    });
});
