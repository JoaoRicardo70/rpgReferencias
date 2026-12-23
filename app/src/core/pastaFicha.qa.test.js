import { describe, it, expect } from 'vitest';
import { notaServe, limparObsidian, tituloDaNota, montarFichaDaPasta, EXTENSOES_NOTA } from './pastaFicha.js';
import { lerReferencia, indiceDaReferencia, normalizarAbas } from './fichaReferencia.js';

const nota = (caminho, texto) => ({ caminho, texto });
const abasDoIndice = (r) => indiceDaReferencia(r.texto, r.abas).filter(s => s.aba).map(s => s.titulo);

describe('pastaFicha - bordas', () => {
    it('caminhos do Windows (\\) e barra inicial', () => {
        expect(notaServe('Cofre\\Técnicas\\Katon.md')).toBe(true);
        expect(notaServe('Cofre\\.obsidian\\x.md')).toBe(false);
        expect(tituloDaNota('\\Cofre\\Técnicas\\Katon.md', 'Cofre')).toBe('Técnicas / Katon');
        const r = montarFichaDaPasta([nota('Cofre\\A\\x.md', 'um'), nota('Cofre\\y.md', 'dois')]);
        expect(r.abas).toEqual(['A / x', 'y']);
    });
    it('arquivos sem pasta, e mistura com pasta (sem raiz comum)', () => {
        expect(montarFichaDaPasta([nota('b.md', '2'), nota('a.txt', '1')]).abas).toEqual(['a', 'b']);
        expect(montarFichaDaPasta([nota('Cofre/b.md', '2'), nota('a.md', '1')]).abas).toEqual(['a', 'Cofre / b']);
    });
    it('.markdown e extensões em maiúsculas; outras não', () => {
        expect(EXTENSOES_NOTA).toContain('.markdown');
        expect(notaServe('N.MARKDOWN')).toBe(true);
        expect(tituloDaNota('P/N.Markdown', 'P')).toBe('N');
        for (const c of ['a.mdx', 'a.pdf', 'a.docx', 'md', null, undefined]) expect(notaServe(c)).toBe(false);
    });
    it('entradas vazias ou inválidas', () => {
        const vazio = { texto: '', abas: [], usadas: 0, ignoradas: 0, naoNotas: 0, vazias: 0, cortadas: 0 };
        for (const e of [[], undefined, 'x', [null, 3]]) expect(montarFichaDaPasta(e)).toEqual(vazio);
        expect(montarFichaDaPasta([nota('a.md', undefined)])).toMatchObject({ usadas: 0, ignoradas: 1 });
        expect(limparObsidian(null)).toBe('');
    });
    it('CRLF, BOM e propriedades', () => {
        expect(limparObsidian('\uFEFF---\r\na: 1\r\n---\r\nlinha\r\noutra\r')).toBe('linha\noutra');
        expect(limparObsidian('\uFEFFoi')).toBe('oi');
        expect(limparObsidian('a\n\n---\n\nb')).toBe('a\n\n---\n\nb');
    });
    it('bloco de código comum é preservado', () => {
        const t = 'antes\n```js\nconst a = x % 2;\n```\ndepois';
        expect(limparObsidian(t)).toBe(t);
    });
    it('colchetes e %% dentro de bloco de código não são mexidos', () => {
        const t = '```\nm = [[1,2],[3,4]]\nprintf("%% a %%")\n```';
        expect(limparObsidian(t)).toBe(t);
    });
    it('callout sem título vira o tipo e mantém o corpo', () => {
        expect(limparObsidian('> [!warning]\n> Gasta Chakra')).toBe('> warning\n> Gasta Chakra');
    });
    it('link com apelido dentro de tabela (\\|)', () => {
        expect(limparObsidian('| [[Katon\\|fogo]] |')).toBe('| fogo |');
    });
    it('nomes muito longos ficam com no máximo 60 e a aba é reconhecida', () => {
        const r = montarFichaDaPasta([nota(`C/${'Nome comprido '.repeat(20)}.md`, 'corpo'), nota('C/z.md', 'z')]);
        expect(r.abas[0].length).toBeLessThanOrEqual(60);
        expect(abasDoIndice(r)).toEqual(r.abas);
    });
    it('títulos repetidos (longos) ganham números distintos e curtos', () => {
        const longo = 'n'.repeat(80);
        const r = montarFichaDaPasta([nota(`C/A/${longo}.md`, 'a'), nota(`C/B/${longo}.md`, 'b'), nota(`C/D/${longo}.md`, 'd')]);
        expect(new Set(r.abas).size).toBe(3);
        r.abas.forEach(t => expect(t.length).toBeLessThanOrEqual(60));
        expect(normalizarAbas(r.abas)).toHaveLength(3);
    });
    it('mesmo nome com extensões diferentes', () => {
        const r = montarFichaDaPasta([nota('C/a.md', '1'), nota('C/a.txt', '2')]);
        expect(r.abas).toEqual(['a', 'a (2)']);
        expect(abasDoIndice(r)).toEqual(r.abas);
    });
    it('nomes que só diferem por acento continuam duas abas', () => {
        const r = montarFichaDaPasta([nota('C/Fenix.md', 'um'), nota('C/Fênix.md', 'dois')]);
        expect(normalizarAbas(r.abas)).toHaveLength(2);
    });
    it('"_Índice" e "Índice" continuam duas abas', () => {
        const r = montarFichaDaPasta([nota('C/_Índice.md', 'um'), nota('C/Índice.md', 'dois')]);
        expect(normalizarAbas(r.abas)).toHaveLength(2);
    });
});

describe('pastaFicha -> lerReferencia', () => {
    it('cada aba é lida pelo seu título, sem o texto das outras', () => {
        const r = montarFichaDaPasta([
            nota('C/Técnicas/Katon.md', 'TEXTO_KATON'),
            nota('C/Técnicas/Suiton.md', 'TEXTO_SUITON'),
            nota('C/Bio.markdown', 'TEXTO_BIO'),
        ]);
        const corpos = { 'Bio': 'TEXTO_BIO', 'Técnicas / Katon': 'TEXTO_KATON', 'Técnicas / Suiton': 'TEXTO_SUITON' };
        for (const aba of r.abas) {
            const lido = lerReferencia(r.texto, aba, 1, { abas: r.abas });
            expect(lido.texto).toContain(corpos[aba]);
            Object.entries(corpos).filter(([k]) => k !== aba).forEach(([, v]) => expect(lido.texto).not.toContain(v));
        }
    });
    it('os títulos internos da nota vêm junto com a aba', () => {
        const r = montarFichaDaPasta([nota('C/Katon.md', '# Bola\nAAA\n## Dragão\nBBB'), nota('C/Zeta.md', 'CCC')]);
        const lido = lerReferencia(r.texto, 'Katon', 1, { abas: r.abas });
        expect(lido.texto).toContain('AAA');
        expect(lido.texto).toContain('BBB');
        expect(lido.texto).not.toContain('CCC');
    });
    it('título interno igual ao nome de outra nota não rouba a aba dela', () => {
        const r = montarFichaDaPasta([
            nota('C/Bio.md', 'intro\n\n# Poderes\nresumo na bio'),
            nota('C/Poderes.md', 'LISTA_REAL'),
        ]);
        const lido = lerReferencia(r.texto, 'Poderes', 1, { abas: r.abas });
        expect(lido.texto).toContain('LISTA_REAL');
    });
    it('nota com nome só de números (diário) continua uma seção própria', () => {
        const r = montarFichaDaPasta([nota('C/Bio.md', 'nasceu em Konoha.'), nota('C/2024-01-01.md', 'treino de chakra.')]);
        const titulos = indiceDaReferencia(r.texto, r.abas).map(s => s.titulo);
        expect(titulos).toHaveLength(2);
        expect(titulos).toContain('Nota 2024-01-01');
    });
});
