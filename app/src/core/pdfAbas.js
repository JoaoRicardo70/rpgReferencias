// ==========================================
// 📂 PDF DO GOOGLE DOCS COM TODAS AS ABAS — lógica pura.
//
// No PDF baixado com "Todas as abas", o nome da aba vem no topo de cada página dela (às vezes também numa página só
// com o título). A partir do texto de cada página:
// - um topo que se repete em páginas seguidas, cobrindo a maior parte do PDF e com pelo menos 2 nomes diferentes,
//   é o nome da aba: sai das páginas e fica UMA vez, como "# Nome", no começo da aba;
// - o mesmo topo em quase todas as páginas é cabeçalho do documento: sai (e o nome da aba pode estar logo embaixo);
// - páginas só com um título curto, seguidas de conteúdo, abrem aba quando há pelo menos duas (uma capa sozinha não);
// - rodapé sai só quando é a numeração de páginas em sequência, ou o mesmo texto em quase todas as páginas.
// Na dúvida, nada muda: devolve abas = [] e o texto fica como o PDF veio (core/fichaReferencia.js, AIFormContext).
// ==========================================

// Nome de aba: até este tamanho (o título da seção é cortado em 60 na lista; o nome inteiro é guardado).
const MAX_LINHA_ABA = 120;
// Quanto das páginas o padrão precisa cobrir para valer (cabeçalho de aba; cabeçalho do documento e rodapé).
const COBERTURA_MINIMA = 0.6;
const COBERTURA_DOCUMENTO = 0.8;

const chave = (l) => String(l || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const temLetra = (l) => /\p{L}/u.test(l);
// Cara de nome de aba: curto, com letra, sem terminar em ":" "," "." ";" e sem começar com minúscula (texto corrido).
function pareceNome(linha) {
    const l = String(linha || '').trim();
    return l.length > 0 && l.length <= MAX_LINHA_ABA && temLetra(l) && !/[:,.;]$/.test(l) && !/^\p{Ll}/u.test(l);
}
const numeroDaPagina = (l) => {
    const m = String(l || '').trim().match(/^(?:p[áa]g(?:ina)?\.?\s*)?(\d{1,4})(?:\s*(?:\/|de)\s*\d{1,4})?$/i);
    return m ? Number(m[1]) : null;
};
// "# Nome" (título do .docx, core/docxTexto.js) → "Nome".
const semMarcaTitulo = (l) => String(l || '').replace(/^#{1,6}\s+/, '').trim();
const cheias = (linhas) => linhas.map((l, i) => ({ l: l.trim(), i })).filter(x => x.l);
const topoDe = (linhas) => { const c = cheias(linhas); return c.length ? c[0] : null; };

function removerRodapes(lista, naoVazias) {
    const ultimas = lista.map((linhas) => { const c = cheias(linhas); return c.length > 1 ? c[c.length - 1] : null; });
    // Numeração: o número acompanha a posição da página (mesma diferença número − página na maior parte delas).
    // Valores que só crescem ("HP 150", "Mana 300") não batem com a posição e ficam.
    const numeros = ultimas.map(u => (u ? numeroDaPagina(u.l) : null));
    const diferencas = new Map();
    numeros.forEach((n, p) => { if (n !== null) diferencas.set(n - p, (diferencas.get(n - p) || 0) + 1); });
    let melhor = null;
    diferencas.forEach((qtd, d) => { if (!melhor || qtd > melhor.qtd) melhor = { d, qtd }; });
    if (melhor && melhor.qtd >= Math.max(2, naoVazias * COBERTURA_MINIMA)) {
        ultimas.forEach((u, p) => { if (u && numeros[p] !== null && numeros[p] - p === melhor.d) lista[p][u.i] = ''; });
        return;
    }
    // O mesmo texto no fim de quase todas as páginas.
    const contagem = new Map();
    ultimas.forEach((u) => { if (u) contagem.set(chave(u.l), (contagem.get(chave(u.l)) || 0) + 1); });
    contagem.forEach((n, k) => {
        if (n >= Math.max(3, naoVazias * COBERTURA_DOCUMENTO)) ultimas.forEach((u, p) => { if (u && chave(u.l) === k) lista[p][u.i] = ''; });
    });
}

// opcoes.soTitulos (.docx): o texto do Word não tem cabeçalho nem rodapé repetido; só as páginas de título contam
// (nada de tirar linhas do topo ou do fim das páginas).
export function organizarPaginasPdf(paginas, opcoes = {}) {
    const soTitulos = !!(opcoes && opcoes.soTitulos);
    const originais = (Array.isArray(paginas) ? paginas : []).map(p => String(p || '').replace(/\r\n?/g, '\n'));
    const nada = { texto: originais.join('\n'), abas: [] };
    if (originais.length < 2) return nada;
    const lista = originais.map(p => p.split('\n'));
    const naoVazias = lista.filter(l => cheias(l).length).length;
    if (naoVazias < 2) return nada;
    if (!soTitulos) removerRodapes(lista, naoVazias);

    // Páginas de título: uma linha com cara de nome, e a página seguinte com conteúdo de verdade.
    const umaLinha = lista.map((linhas) => { const c = cheias(linhas); return c.length === 1 && pareceNome(c[0].l); });
    const paginaDeTitulo = umaLinha.map((u, p) => u && p + 1 < lista.length && !umaLinha[p + 1] && cheias(lista[p + 1]).length > 1);
    const conteudo = lista.map((linhas, p) => !paginaDeTitulo[p] && cheias(linhas).length > 0);
    const totalConteudo = conteudo.filter(Boolean).length;

    // Cabeçalho do documento: o mesmo topo em quase todas as páginas de conteúdo (sai; o nome da aba pode vir embaixo).
    const contagemTopos = new Map();
    lista.forEach((linhas, p) => { if (!conteudo[p]) return; const t = topoDe(linhas); if (t) contagemTopos.set(chave(t.l), (contagemTopos.get(chave(t.l)) || 0) + 1); });
    // Uma aba grande (80% das páginas) não é cabeçalho do documento se outro nome também forma sua sequência de páginas.
    const toposIniciais = lista.map((linhas, p) => (conteudo[p] ? topoDe(linhas) : null));
    const outroEmSequencia = (k) => toposIniciais.some((t, p) => t && chave(t.l) !== k && pareceNome(t.l)
        && p + 1 < lista.length && toposIniciais[p + 1] && chave(toposIniciais[p + 1].l) === chave(t.l));
    contagemTopos.forEach((n, k) => {
        if (!soTitulos && totalConteudo >= 3 && n >= totalConteudo * COBERTURA_DOCUMENTO && !outroEmSequencia(k)) {
            lista.forEach((linhas, p) => { if (!conteudo[p]) return; const t = topoDe(linhas); if (t && chave(t.l) === k) linhas[t.i] = ''; });
        }
    });

    // Nome da aba no topo: sequências de páginas seguidas com o mesmo topo (com cara de nome).
    const topos = lista.map((linhas, p) => (conteudo[p] ? topoDe(linhas) : null));
    const emSequencia = topos.map((t, p) => {
        if (!t || !pareceNome(t.l)) return false;
        const igual = (q) => q >= 0 && q < lista.length && topos[q] && chave(topos[q].l) === chave(t.l);
        return igual(p - 1) || igual(p + 1);
    });
    const nomesEmSequencia = new Set(topos.filter((t, p) => emSequencia[p]).map(t => chave(t.l)));
    const cobertura = totalConteudo ? emSequencia.filter(Boolean).length / totalConteudo : 0;
    const modoCabecalho = !soTitulos && nomesEmSequencia.size >= 2 && cobertura >= COBERTURA_MINIMA;
    if (!modoCabecalho && paginaDeTitulo.filter(Boolean).length < 2) return nada;

    // No modo cabeçalho, toda página de conteúdo começa com o nome da aba (uma aba de uma página só também).
    const nomeDaPagina = lista.map((_, p) => (modoCabecalho && topos[p] && pareceNome(topos[p].l) ? { texto: topos[p].l, linhas: [topos[p].i] } : null));
    // Nome quebrado em 2 linhas: a 2ª linha igual em todas as páginas da sequência entra no nome.
    if (modoCabecalho) {
        let ini = 0;
        while (ini < lista.length) {
            let fim = ini;
            const k = nomeDaPagina[ini] && chave(nomeDaPagina[ini].texto);
            while (k && fim + 1 < lista.length && nomeDaPagina[fim + 1] && chave(nomeDaPagina[fim + 1].texto) === k) fim++;
            if (k && fim > ini) {
                const segundas = [];
                for (let p = ini; p <= fim; p++) segundas.push(cheias(lista[p])[1] || null);
                const s0 = segundas[0];
                // Um título ("## Passivas") nunca é a 2ª linha do nome da aba.
                const repetida = s0 && !/^#/.test(s0.l) && segundas.every(s => s && chave(s.l) === chave(s0.l)) && pareceNome(s0.l)
                    && segundas.every((s, d) => cheias(lista[ini + d]).length > 2)
                    && `${nomeDaPagina[ini].texto} ${s0.l}`.length <= MAX_LINHA_ABA;
                if (repetida) {
                    for (let p = ini; p <= fim; p++) {
                        nomeDaPagina[p] = { texto: `${nomeDaPagina[p].texto} ${s0.l}`, linhas: [...nomeDaPagina[p].linhas, segundas[p - ini].i] };
                    }
                }
            }
            ini = fim + 1;
        }
    }

    const abas = [];
    const vistas = new Set();
    const saida = [];
    let abaAtual = '';
    const abrirAba = (nome) => {
        nome = semMarcaTitulo(nome);
        abaAtual = chave(nome);
        // "# " marca o começo exato: textoComAbas prefere a linha com # (não uma linha igual num índice ou resumo).
        saida.push(`# ${nome}`);
        if (!vistas.has(abaAtual)) { vistas.add(abaAtual); abas.push(nome); }
    };
    lista.forEach((linhas, p) => {
        if (paginaDeTitulo[p]) { abrirAba(cheias(linhas)[0].l); return; }
        const nome = nomeDaPagina[p];
        if (nome) {
            nome.linhas.forEach((i) => { linhas[i] = ''; });
            if (chave(semMarcaTitulo(nome.texto)) !== abaAtual) abrirAba(nome.texto);
        } else if (!soTitulos && !modoCabecalho && abaAtual && topos[p] && chave(semMarcaTitulo(topos[p].l)) === abaAtual) {
            // Página logo depois da página de título, com o nome de novo no topo: não repete.
            linhas[topos[p].i] = '';
        }
        const texto = linhas.join('\n').trim();
        if (texto) saida.push(texto);
    });
    if (abas.length < 2) return nada;
    return { texto: saida.join('\n\n').replace(/\n{4,}/g, '\n\n\n'), abas: abas.slice(0, 300) };
}
