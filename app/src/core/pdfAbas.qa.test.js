import { describe, it, expect } from 'vitest';
import { organizarPaginasPdf } from './pdfAbas';
import { indiceDaReferencia } from './fichaReferencia';

const dominante = [...Array(10)].map((_, i) => `Tecnicas\nT${i}:\nd\nq`).concat(['Natsu\nA:\nx\nq', 'Natsu\nB:\ny\nq']);

describe('organizarPaginasPdf - abas reconhecidas', () => {
    it.each([
        ['cabeçalho do Docs por página (com aba de 1 página)', ['Natsu Terra 0\nPrestígio\nalto\n1', 'Natsu Terra 0\nCA\n20\n2', 'Poder: Fenix\nChama:\nfogo\n3', 'Poder: Fenix\nRenascer:\nvida\n4', 'Elemento Astral\nEstrela:\nluz\n5', 'Infinity\nVazio:\nv\n6', 'Infinity\nMais:\nm\n7'], ['Natsu Terra 0', 'Poder: Fenix', 'Elemento Astral', 'Infinity']],
        ['páginas de título', ['Natsu Terra 0', 'Natsu Terra 0\nPrestígio\nalto', 'Poder: Fenix', 'Chama:\nfogo\nmais', 'Renascer:\nvida'], ['Natsu Terra 0', 'Poder: Fenix']],
        ['nome quebrado em 2 linhas', ['Elementos Primordiais\nEternas\nFogo:\nf', 'Elementos Primordiais\nEternas\nÁgua:\na', 'Infinity\nVazio:\nv\nk', 'Infinity\nMais:\nm\nk'], ['Elementos Primordiais Eternas', 'Infinity']],
        ['numeração no rodapé', ['A tab\nPrestígio\nalto\n1', 'A tab\nCA\n20\n2', 'B tab\nX:\ny\n3', 'B tab\nZ:\nw\n4'], ['A tab', 'B tab']],
        ['aba dominante (80%)', dominante, ['Tecnicas', 'Natsu']],
        ['cabeçalho do documento + aba embaixo', ['Ficha X\nPoder A\nt1\nq', 'Ficha X\nPoder A\nt2\nq', 'Ficha X\nPoder B\nt3\nq', 'Ficha X\nPoder B\nt4\nq', 'Capa\nmeio\nz'], ['Poder A', 'Poder B', 'Capa']],
    ])('%s', (_n, paginas, abas) => {
        const r = organizarPaginasPdf(paginas);
        expect(r.abas).toEqual(abas);
        const linhas = r.texto.split('\n');
        abas.forEach(a => expect(linhas.filter(l => l === `# ${a}`)).toHaveLength(1));
    });
    it('texto exato: nome quebrado junta, cabeçalhos repetidos somem', () => {
        const r = organizarPaginasPdf(['Elementos Primordiais\nEternas\nFogo:\nf', 'Elementos Primordiais\nEternas\nÁgua:\na', 'Infinity\nVazio:\nv\nk', 'Infinity\nMais:\nm\nk']);
        expect(r.texto).toBe('# Elementos Primordiais Eternas\n\nFogo:\nf\n\nÁgua:\na\n\n# Infinity\n\nVazio:\nv\nk\n\nMais:\nm\nk');
    });
    it('rodapés em sequência somem', () => {
        const r = organizarPaginasPdf(['A tab\nPrestígio\nalto\n1', 'A tab\nCA\n20\n2', 'B tab\nX:\ny\n3', 'B tab\nZ:\nw\n4']);
        expect(r.texto).toBe('# A tab\n\nPrestígio\nalto\n\nCA\n20\n\n# B tab\n\nX:\ny\n\nZ:\nw');
    });
    it('"Página N de T" também é rodapé', () => {
        const r = organizarPaginasPdf(['A\nl\nPágina 1 de 4', 'A\nm\nPágina 2 de 4', 'B\nn\nPágina 3 de 4', 'B\no\nPágina 4 de 4']);
        expect(r.texto).toBe('# A\n\nl\n\nm\n\n# B\n\nn\n\no');
    });
    it('página de título seguida de páginas com o mesmo nome no topo: sem duplicar', () => {
        const r = organizarPaginasPdf(['Natsu', 'Natsu\nA:\nx', 'Natsu\nB:\ny', 'Fenix', 'Fenix\nC:\nz', 'Fenix\nD:\nw']);
        expect(r).toEqual({ texto: '# Natsu\n\nA:\nx\n\nB:\ny\n\n# Fenix\n\nC:\nz\n\nD:\nw', abas: ['Natsu', 'Fenix'] });
    });
    it('CRLF é tratado como LF', () => {
        expect(organizarPaginasPdf(['A\r\nl\r\nq', 'A\r\nm\r\nq', 'B\r\nn\r\nq', 'B\r\no\r\nq']).abas).toEqual(['A', 'B']);
    });
    it('a saída gera uma seção de aba por nome no índice', () => {
        const r = organizarPaginasPdf(['Fogo\nBola:\nx\nq', 'Fogo\nMuro:\ny\nq', 'Água\nOnda:\nz\nq', 'Água\nGelo:\nw\nq']);
        expect(indiceDaReferencia(r.texto, r.abas).filter(s => s.aba).map(s => s.titulo)).toEqual(['Fogo', 'Água']);
    });
    // Valores de atributo no fim das páginas, só crescentes (não são 1,2,3…), não são numeração.
    it('valores crescentes no fim das páginas não são numeração: não podem sumir', () => {
        const r = organizarPaginasPdf(['Natsu\nHP\n150', 'Natsu\nMana\n300', 'Fenix\nDano\n500', 'Fenix\nAlcance\n900']);
        ['150', '300', '500', '900'].forEach(v => expect(r.texto).toContain(v));
    });
});

describe('organizarPaginasPdf - sem abas: texto intacto', () => {
    it.each([
        ['livro com uma só sequência de capítulo', ['Capa do Livro', 'CAPITULO 1\no mago\nconjura', 'CAPITULO 1\nmais\ntexto', 'o mago conjura uma\nbola\nfim', 'e depois ele\nfoi\nembora', 'Fim\ncoisa\nx']],
        ['"Descrição:" repetida', ['Nome: Joao\nidade 20\nx', 'Descrição:\nalto\ny', 'Descrição:\nforte\nz', 'Ela corre depressa\nfim\nw']],
        ['só capa', ['Ficha do Joao', 'A:\nx\ny', 'B:\nz\nw']],
        ['"Dano: 2d6" no fim', ['A:\nx\nDano: 2d6', 'B:\ny\nDano: 2d6', 'C:\nz\n18']],
        ['uma página', ['Natsu\nA:\nx\n1']],
        ['vazio', []],
        ['páginas em branco', ['', '  \n ']],
    ])('%s', (_n, paginas) => {
        expect(organizarPaginasPdf(paginas)).toEqual({ texto: paginas.join('\n'), abas: [] });
    });
    it('entrada que não é lista', () => {
        expect(organizarPaginasPdf(undefined)).toEqual({ texto: '', abas: [] });
    });
});

describe('fichaReferencia com "# Nome"', () => {
    it('linha "Fogo" de um índice antes de "# Fogo" não leva a marca', () => {
        const s = indiceDaReferencia('Fogo\nÁgua\n\n# Fogo\n\nBola:\nx\n\n# Água\ny', ['Fogo', 'Água']);
        const abas = s.filter(x => x.aba);
        expect(abas.map(x => x.titulo)).toEqual(['Fogo', 'Água']);
        expect(s[0].aba).toBeUndefined();
    });
    it('título da aba + mesmo nome como título da página: uma seção só', () => {
        const s = indiceDaReferencia('# Fogo\n\nFOGO\nchama\n\n# Água\n\nonda', ['Fogo', 'Água']);
        expect(s.filter(x => x.titulo.toLowerCase() === 'fogo')).toHaveLength(1);
        expect(s.map(x => x.titulo)).toEqual(['Fogo', 'Água']);
    });
});
