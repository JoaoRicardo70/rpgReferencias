// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { docxParaPaginas, lerArquivoDoZip, lerDocx } from './docxTexto';
import { organizarPaginasPdf } from './pdfAbas';

const t = (s) => `<w:r><w:t xml:space="preserve">${s}</w:t></w:r>`;
const p = (conteudo, props = '') => `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${conteudo}</w:p>`;
const estilo = (s) => `<w:pStyle w:val="${s}"/>`;
const BR = '<w:r><w:br w:type="page"/></w:r>';
const doc = (...ps) => `<?xml version="1.0"?><w:document><w:body>${ps.join('')}<w:sectPr/></w:body></w:document>`;
const paginas = (...ps) => docxParaPaginas(doc(...ps)).paginas;

// Zip montado à mão: cabeçalhos locais + diretório central + EOCD.
function zip(entradas) {
    const locais = []; const centrais = []; let offset = 0;
    for (const { nome, texto, deflate } of entradas) {
        const n = Buffer.from(nome); const cru = Buffer.from(texto);
        const dados = deflate ? deflateRawSync(cru) : cru;
        const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(deflate ? 8 : 0, 8);
        l.writeUInt32LE(dados.length, 18); l.writeUInt32LE(cru.length, 22); l.writeUInt16LE(n.length, 26);
        const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(deflate ? 8 : 0, 10);
        c.writeUInt32LE(dados.length, 20); c.writeUInt32LE(cru.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42);
        locais.push(l, n, dados); centrais.push(c, n); offset += 30 + n.length + dados.length;
    }
    const cd = Buffer.concat(centrais);
    const fim = Buffer.alloc(22); fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(entradas.length, 8);
    fim.writeUInt16LE(entradas.length, 10); fim.writeUInt32LE(cd.length, 12); fim.writeUInt32LE(offset, 16);
    const b = Buffer.concat([...locais, cd, fim]);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
}

describe('docxParaPaginas - estilos e texto', () => {
    it.each([1, 2, 3, 4, 5, 6])('Heading%i vira "#" do nível', (n) => {
        expect(paginas(p(t('Fogo'), estilo(`Heading${n}`)))).toEqual([`${'#'.repeat(n)} Fogo`]);
    });
    it.each(['Title', 'Ttulo', 'Título', 'Titulo'])('%s entra em titulos', (e) => {
        expect(docxParaPaginas(doc(p(t('Fogo'), estilo(e))))).toEqual({ paginas: ['# Fogo'], titulos: ['Fogo'] });
    });
    it.each(['Ttulo1', 'Título1', 'heading 1'])('%s é "#" mas não entra em titulos', (e) => {
        expect(docxParaPaginas(doc(p(t('Fogo'), estilo(e))))).toEqual({ paginas: ['# Fogo'], titulos: [] });
    });
    it('item de lista ganha "- "; runs são concatenados', () => {
        expect(paginas(p(t('Bola ') + t('de fogo'), '<w:numPr><w:ilvl w:val="0"/></w:numPr>'))).toEqual(['- Bola de fogo']);
    });
    it('tab (com e sem espaço) e hífen sem quebra; tabs do pPr não contam', () => {
        expect(paginas(p(`${t('a')}<w:r><w:tab/></w:r>${t('b')}<w:r><w:tab /></w:r>${t('c')}<w:r><w:noBreakHyphen/></w:r>${t('d')}`, '<w:tabs><w:tab w:val="left" w:pos="1"/></w:tabs>')))
            .toEqual(['a\tb\tc-d']);
    });
    it('br e cr quebram a linha', () => {
        expect(paginas(p(`${t('a')}<w:r><w:br/></w:r>${t('b')}<w:r><w:cr/></w:r>${t('c')}`))).toEqual(['a\nb\nc']);
    });
    it('entidades XML, inclusive fora do Unicode e &amp;lt;', () => {
        expect(paginas(p(t('&lt;a&gt; &quot;b&quot; &apos;c&apos; &amp; &#233;&#x1F525; &#99999999; &#xFFFFFFFF; &amp;lt;'))))
            .toEqual(['<a> "b" \'c\' & é🔥 \ufffd \ufffd &lt;']);
    });
    it('w:t e w:p autofechados não vazam XML nem engolem parágrafos', () => {
        expect(paginas('<w:p w:rsidR="1"/>', p('<w:r><w:t xml:space="preserve"/></w:r>' + t('um')), '<w:p/>', p(t('dois'))))
            .toEqual(['um\n\ndois']);
    });
    it('delText e instrText fora', () => {
        expect(paginas(p(`<w:del><w:r><w:delText>velho</w:delText></w:r></w:del><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>${t('novo')}`))).toEqual(['novo']);
    });
    it('moveFrom sai; moveTo fica; moveFrom autofechado não engole texto', () => {
        expect(paginas(p(`<w:moveFrom w:id="1">${t('X')}</w:moveFrom>${t('a')}`), p(`<w:moveTo w:id="2">${t('X')}</w:moveTo>`))).toEqual(['a\nX']);
        expect(paginas(p(`<w:rPr><w:moveFrom w:id="3"/></w:rPr>${t('fica')}`), p(`<w:moveFrom w:id="4">${t('sai')}</w:moveFrom>`))).toEqual(['fica']);
    });
    it('caixa de texto: vai para o fim, uma vez só (Fallback ignorado), sem quebrar o parágrafo de fora', () => {
        const caixa = `<w:txbxContent>${p(t('na caixa'))}</w:txbxContent>`;
        const xml = p(`${t('antes ')}<w:r><mc:AlternateContent><mc:Choice>${caixa}</mc:Choice><mc:Fallback>${caixa}</mc:Fallback></mc:AlternateContent></w:r>${t('depois')}`);
        expect(paginas(xml, p(t('fim')))).toEqual(['antes depois\nfim\nna caixa']);
    });
    it('vazio/nulo não lança', () => {
        for (const x of ['', null, undefined, '<w:document/>']) expect(docxParaPaginas(x)).toEqual({ paginas: [], titulos: [] });
    });
});

describe('docxParaPaginas - páginas', () => {
    it('quebra em parágrafo próprio e no meio do parágrafo', () => {
        expect(paginas(p(t('a')), p(BR), p(t('b') + BR + t('c')))).toEqual(['a', 'b', 'c']);
    });
    it('pageBreakBefore divide; val false/0 não', () => {
        expect(paginas(p(t('a')), p(t('b'), '<w:pageBreakBefore/>'), p(t('c'), '<w:pageBreakBefore w:val="false"/>'), p(t('d'), '<w:pageBreakBefore w:val="0"/>')))
            .toEqual(['a', 'b\nc\nd']);
    });
    it('quebras seguidas não criam páginas vazias', () => {
        expect(paginas(p(BR), p(BR), p(t('a')), p(BR + BR), p(t('b')))).toEqual(['a', 'b']);
    });
    it('título no mesmo parágrafo DEPOIS da quebra de página continua sendo título', () => {
        expect(docxParaPaginas(doc(p(t('a')), p(BR + t('Fogo'), estilo('Title'))))).toEqual({ paginas: ['a', '# Fogo'], titulos: ['Fogo'] });
    });
    it('estilo antigo dentro de pPrChange (controle de alterações) não vale', () => {
        expect(paginas(p(t('texto'), `<w:pPrChange w:id="1"><w:pPr>${estilo('Heading1')}</w:pPr></w:pPrChange>`))).toEqual(['texto']);
    });
});

describe('zip', () => {
    const xml = doc(p(t('Olá'), estilo('Title')), p(t('x'.repeat(5000))));
    it.each([false, true])('lê a entrada (deflate=%s) entre outras', async (deflate) => {
        const b = zip([{ nome: '[Content_Types].xml', texto: 'ct' }, { nome: 'word/document.xml', texto: xml, deflate }]);
        expect(new TextDecoder().decode(await lerArquivoDoZip(b, 'word/document.xml'))).toBe(xml);
        expect((await lerDocx(b)).titulos).toEqual(['Olá']);
    });
    const invalidos = {
        vazio: new ArrayBuffer(0),
        'não-zip': new TextEncoder().encode('isto não é um zip, é só texto bem comprido').buffer,
        truncado: zip([{ nome: 'word/document.xml', texto: xml }]).slice(0, 100),
        'começo cortado': zip([{ nome: 'word/document.xml', texto: xml }]).slice(50),
        'zip sem document.xml': zip([{ nome: 'xl/workbook.xml', texto: 'a' }]),
    };
    it.each(Object.entries(invalidos))('%s: null e erro claro', async (_, b) => {
        expect(await lerArquivoDoZip(b, 'word/document.xml')).toBeNull();
        await expect(lerDocx(b)).rejects.toThrow('Não é um arquivo .docx válido.');
    });
});

describe('organizarPaginasPdf soTitulos', () => {
    const so = (pags) => organizarPaginasPdf(pags, { soTitulos: true });
    it('páginas de título viram abas, sem "#" no nome', () => {
        expect(so(['# Fogo', 'bola\nmuro', '# Água', 'onda\ngelo']))
            .toEqual({ texto: '# Fogo\n\nbola\nmuro\n\n# Água\n\nonda\ngelo', abas: ['Fogo', 'Água'] });
    });
    it('uma página de título só: sem abas', () => {
        expect(so(['# Fogo', 'a\nb', 'c\nd']).abas).toEqual([]);
    });
    it('nada é removido: fim repetido, números de posição e topo repetido', () => {
        const corpo = (n) => `Cabeçalho\nlinha ${n}\nDano\n${n}`;
        const r = so(['# Fogo', corpo(2), corpo(3), '# Água', corpo(5), corpo(6)]);
        expect(r.abas).toEqual(['Fogo', 'Água']);
        expect(r.texto).toBe(['# Fogo', corpo(2), corpo(3), '# Água', corpo(5), corpo(6)].join('\n\n'));
        expect(so([corpo(1), corpo(2), corpo(3)])).toEqual({ texto: [corpo(1), corpo(2), corpo(3)].join('\n'), abas: [] });
    });
    it('nome repetido no topo da página seguinte à de título é mantido', () => {
        expect(so(['Fogo', 'Fogo\nx\ny', 'Água', 'z\nw']).texto).toContain('# Fogo\n\nFogo\nx\ny');
    });
});
