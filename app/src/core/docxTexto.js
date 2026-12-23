// ==========================================
// 📄 WORD (.docx) → TEXTO — sem biblioteca.
//
// Um .docx é um zip com o texto em word/document.xml. lerZip abre o zip (DecompressionStream do navegador), e
// docxParaPaginas transforma o XML em páginas de texto:
// - títulos (estilos Título/Heading 1–6) viram "# Nome", "## Nome"… (a ficha de referência entende como seção);
// - quebras de página (w:br type=page, "quebra de página antes") separam as páginas: o PDF do Google Docs com
//   "Todas as abas" e o .docx põem cada aba começando numa página nova (core/pdfAbas.js acha as abas pelas páginas);
// - itens de lista ganham "- ", células de tabela ficam uma por linha.
// Também devolve os parágrafos no estilo "Título" (o Docs costuma usar para o nome da aba no .docx).
// ==========================================

// Código fora do Unicode (&#99999999;) não derruba a leitura: vira "�".
const caractere = (n) => (Number.isInteger(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '\ufffd');
const decodificar = (t) => String(t || '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]{1,8});/gi, (_, h) => caractere(parseInt(h, 16)))
    .replace(/&#(\d{1,10});/g, (_, d) => caractere(Number(d)))
    .replace(/&amp;/g, '&');

// Nível de título pelo estilo do parágrafo (ids em inglês e em português: Heading1, Ttulo1, Title, Ttulo…).
function nivelDoEstilo(estilo) {
    const e = String(estilo || '').toLowerCase();
    const n = e.match(/^(?:heading|t[ií]?tulo|ttulo)\s*([1-6])$/);
    if (n) return Number(n[1]);
    if (/^(?:title|t[ií]?tulo|ttulo)$/.test(e)) return 1;
    return 0;
}
const ehEstiloTitulo = (estilo) => /^(?:title|t[ií]?tulo|ttulo)$/i.test(String(estilo || ''));

// XML do word/document.xml → { paginas: [texto], titulos: [nomes no estilo "Título"] }.
export function docxParaPaginas(xml) {
    // Caixas de texto: a versão alternativa (mc:Fallback) repete a mesma caixa e sai; o texto das caixas vai para o
    // fim (dentro de um parágrafo, ele quebraria o parágrafo de fora). Texto movido (w:moveFrom) aparece só uma vez.
    const caixas = [];
    const corpo = String(xml || '')
        .replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '')
        .replace(/<w:moveFrom(?:\s[^>]*)?(?<!\/)>[\s\S]*?<\/w:moveFrom>/g, '')
        .replace(/<w:txbxContent>([\s\S]*?)<\/w:txbxContent>/g, (_, dentro) => { caixas.push(dentro); return ''; })
        + caixas.join('');
    const paginas = [];
    const titulos = [];
    let atual = [];
    const novaPagina = () => { paginas.push(atual.join('\n')); atual = []; };
    const paragrafos = corpo.match(/<w:p(?:\s[^>]*)?(?<!\/)>[\s\S]*?<\/w:p>|<w:p(?:\s[^>]*)?\/>/g) || [];
    paragrafos.forEach((original) => {
        // Controle de alterações: o estilo antigo (w:pPrChange) não vale como o atual.
        const p = original.replace(/<w:pPrChange(?:\s[^>]*)?(?<!\/)>[\s\S]*?<\/w:pPrChange>/g, '');
        const props = (p.match(/<w:pPr>[\s\S]*?<\/w:pPr>/) || [''])[0];
        const estilo = (props.match(/<w:pStyle\s+w:val="([^"]+)"/) || [])[1] || '';
        const quebraAntes = /<w:pageBreakBefore(?![^>]*w:val="(?:false|0)")[^>]*\/>/.test(props);
        const emLista = /<w:numPr>/.test(props);
        // Quebra de seção (w:sectPr no parágrafo): a próxima seção começa em outra página.
        const fimDeSecao = /<w:sectPr[\s>\/]/.test(props);
        if (quebraAntes && atual.length) novaPagina();
        // Pedaços do parágrafo, em ordem: texto, tabulação, quebra de linha, quebra de página.
        const linhas = [''];
        const fimDePagina = [];
        const corpoP = p.replace(/<w:pPr>[\s\S]*?<\/w:pPr>/, '');
        const pedacos = corpoP.match(/<w:t(?:\s[^>]*)?(?<!\/)>[\s\S]*?<\/w:t>|<w:tab\s*\/>|<w:noBreakHyphen\s*\/>|<w:br(?:\s[^>]*)?\/>|<w:cr\s*\/>/g) || [];
        pedacos.forEach((x) => {
            if (x.startsWith('<w:t ') || x.startsWith('<w:t>')) linhas[linhas.length - 1] += decodificar(x.replace(/^<w:t(?:\s[^>]*)?>|<\/w:t>$/g, ''));
            else if (x.startsWith('<w:tab')) linhas[linhas.length - 1] += '\t';
            else if (x.startsWith('<w:noBreakHyphen')) linhas[linhas.length - 1] += '-';
            else if (/w:type="page"/.test(x)) { fimDePagina.push(linhas.length - 1); linhas.push(''); }
            else linhas.push('');
        });
        const nivel = nivelDoEstilo(estilo);
        // O estilo vale para a primeira linha com texto (uma quebra de página pode vir antes do título no parágrafo).
        const primeira = linhas.findIndex(l => l.trim());
        linhas.forEach((linha, i) => {
            const limpa = linha.trimEnd();
            if (limpa.trim()) {
                if (nivel && i === primeira) {
                    atual.push(`${'#'.repeat(nivel)} ${limpa.trim()}`);
                    if (ehEstiloTitulo(estilo)) titulos.push(limpa.trim());
                } else atual.push(emLista && i === primeira ? `- ${limpa.trim()}` : limpa);
            }
            if (fimDePagina.includes(i)) novaPagina();
        });
        // Parágrafo vazio = linha em branco (separa as seções como no Docs).
        if (!linhas.some(l => l.trim()) && atual.length && atual[atual.length - 1] !== '') atual.push('');
        if (fimDeSecao && atual.length) novaPagina();
    });
    if (atual.length) novaPagina();
    return { paginas: paginas.map(p => p.replace(/\n{3,}/g, '\n\n').trim()).filter(Boolean), titulos };
}

// Zip → conteúdo de um arquivo dele (Uint8Array), ou null. Só o que o .docx usa: "stored" e "deflate".
export async function lerArquivoDoZip(buffer, nome) {
    const bytes = new Uint8Array(buffer);
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // Fim do diretório central (assinatura 0x06054b50), procurando de trás para frente.
    let fim = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
        if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
    }
    if (fim < 0) return null;
    const total = dv.getUint16(fim + 10, true);
    let pos = dv.getUint32(fim + 16, true);
    const decoder = new TextDecoder();
    for (let n = 0; n < total && pos + 46 <= bytes.length; n++) {
        if (dv.getUint32(pos, true) !== 0x02014b50) return null;
        const metodo = dv.getUint16(pos + 10, true);
        const tamanho = dv.getUint32(pos + 20, true);
        const tamNome = dv.getUint16(pos + 28, true);
        const tamExtra = dv.getUint16(pos + 30, true);
        const tamComent = dv.getUint16(pos + 32, true);
        const local = dv.getUint32(pos + 42, true);
        const nomeArq = decoder.decode(bytes.subarray(pos + 46, pos + 46 + tamNome));
        pos += 46 + tamNome + tamExtra + tamComent;
        if (nomeArq !== nome) continue;
        if (dv.getUint32(local, true) !== 0x04034b50) return null;
        const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
        const dados = bytes.subarray(inicio, inicio + tamanho);
        if (metodo === 0) return dados;
        if (metodo !== 8 || typeof DecompressionStream === 'undefined') return null;
        const fluxo = new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
        return new Uint8Array(await new Response(fluxo).arrayBuffer());
    }
    return null;
}

// .docx (ArrayBuffer) → { paginas, titulos }. Erro claro se não for um Word.
export async function lerDocx(buffer) {
    if (typeof DecompressionStream === 'undefined') throw new Error('Este navegador não abre .docx: atualize o navegador ou use o PDF.');
    let xml = null;
    // Zip corrompido (dados quebrados, posições fora do arquivo): a mesma mensagem clara.
    try { xml = await lerArquivoDoZip(buffer, 'word/document.xml'); } catch (e) { xml = null; }
    if (!xml) throw new Error('Não é um arquivo .docx válido.');
    return docxParaPaginas(new TextDecoder().decode(xml));
}
