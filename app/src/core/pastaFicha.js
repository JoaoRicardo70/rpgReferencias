// ==========================================
// 📁 FICHA DE REFERÊNCIA A PARTIR DE UMA PASTA (ex.: um cofre do Obsidian) — lógica pura.
//
// Cada nota (.md / .txt) vira uma ABA da ficha de referência (core/fichaReferencia.js): o título é o caminho da nota
// dentro da pasta ("Técnicas / Katon"), e o texto vem logo abaixo, com a sintaxe do Obsidian limpa
// ([[links]], ![[anexos]], %%comentários%%, propriedades no topo, callouts). Pastas escondidas (.obsidian, .trash) e
// arquivos que não são texto (imagens, PDFs da pasta) ficam de fora.
// ==========================================

import { chaveAba, MAX_ABAS } from './fichaReferencia.js';

export const EXTENSOES_NOTA = ['.md', '.markdown', '.txt'];
export const MAX_NOTAS_PASTA = MAX_ABAS; // uma aba por nota
const MAX_TITULO_NOTA = 60; // o título da seção é cortado em 60 na lista: mais que isso não casa
const EXTENSOES_IMAGEM = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

const normalizarCaminho = (c) => String(c || '').replace(/\\/g, '/').replace(/^\/+/, '');

// A nota entra? Só texto, fora de pastas escondidas (".obsidian", ".trash", ".git"...).
export function notaServe(caminho) {
    const c = normalizarCaminho(caminho).toLowerCase();
    if (!c) return false;
    if (c.split('/').some(parte => parte.startsWith('.'))) return false;
    return EXTENSOES_NOTA.some(ext => c.endsWith(ext));
}

// Propriedades (YAML) no topo: "---" na 1ª linha, linhas "chave: valor" (ou listas "  - x") e "---" fechando.
// Uma régua "---" seguida de texto comum NÃO é propriedade (não apaga nada).
function semPropriedades(t) {
    const linhas = t.split('\n');
    if (linhas[0].replace(/^\uFEFF/, '').trim() !== '---') return t;
    for (let i = 1; i < linhas.length; i++) {
        const l = linhas[i];
        if (l.trim() === '---') return linhas.slice(i + 1).join('\n');
        const ehPropriedade = /^[\w"'.-][^:\n]*:/.test(l) || /^[ \t]+\S/.test(l) || /^-[ \t]/.test(l);
        if (!ehPropriedade) return t;
    }
    return t;
}

// Limpeza de um trecho que NÃO é código.
function limparTrecho(t) {
    return t
        // %%comentários%% (podem ocupar várias linhas).
        .replace(/%%[\s\S]*?%%/g, '')
        // ![[imagem.png]] some; ![[Outra nota]] vira uma referência.
        .replace(/!\[\[([^\]\n]+)\]\]/g, (_, alvo) => {
            const nome = String(alvo).split('|')[0].trim();
            return EXTENSOES_IMAGEM.test(nome) ? '' : `(ver: ${nome.replace(/#/g, ' > ')})`;
        })
        // [[Nota#Título|Apelido]] → Apelido; [[Nota#Título]] → Nota > Título; [[Nota]] → Nota.
        .replace(/\[\[([^\]\n]+)\]\]/g, (_, alvo) => {
            const [destino, apelido] = String(alvo).split('|');
            return (apelido || destino).replace(/#\^?/g, ' > ').trim();
        })
        // Imagens em markdown comum: ![](foto.png) some.
        .replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, '')
        // Callout "> [!nota]- Título" → "> Título" (ou o tipo, sem título).
        .replace(/^([ \t]*>[ \t]*)\[!([\w-]+)\][+-]?[ \t]*(.*)$/gm, (_, inicio, tipo, titulo) => `${inicio}${titulo || tipo}`)
        // Marcadores de bloco "^abc123" no fim da linha.
        .replace(/[ \t]\^[\w-]+$/gm, '');
}

// Texto de uma nota do Obsidian → texto comum (o que a Sexta-Feira lê). Blocos de código (```) ficam como estão.
export function limparObsidian(texto) {
    // Comentário %% … %% que engloba um bloco de código sai inteiro (pode esconder segredo do Mestre).
    const t = semPropriedades(String(texto || '').replace(/\r\n?/g, '\n')).replace(/%%[\s\S]*?%%/g, c => (c.includes('```') ? '' : c));
    const partes = t.split(/(^```[^\n]*\n[\s\S]*?^```[ \t]*$)/m);
    return partes.map((parte, i) => (i % 2 === 1 ? parte : limparTrecho(parte))).join('').replace(/\n{4,}/g, '\n\n\n').trim();
}

// "Cofre/Técnicas/Fogo/Katon.md" (raiz "Cofre") → "Técnicas / Fogo / Katon". Longo demais: fica com o fim do caminho.
// Nome sem letra ("2024-01-01") ou "Sem título" não vira aba na ficha: ganha "Nota " na frente.
export function tituloDaNota(caminho, raiz = '') {
    let partes = normalizarCaminho(caminho).split('/').filter(Boolean);
    if (!partes.length) return '';
    if (raiz && partes[0] === raiz && partes.length > 1) partes = partes.slice(1);
    const ultimo = partes.length - 1;
    partes[ultimo] = partes[ultimo].replace(/\.(md|markdown|txt)$/i, '');
    let titulo = partes[ultimo].slice(0, MAX_TITULO_NOTA).trim();
    for (let inicio = 0; inicio < partes.length; inicio++) {
        const t = partes.slice(inicio).join(' / ').trim();
        if (t.length <= MAX_TITULO_NOTA) { titulo = t; break; }
    }
    if (!/\p{L}/u.test(titulo) || chaveAba(titulo) === 'sem titulo') titulo = `Nota ${titulo}`.slice(0, MAX_TITULO_NOTA).trim();
    return titulo;
}

// A pasta raiz em comum (a que a pessoa escolheu): "Cofre/a.md", "Cofre/b/c.md" → "Cofre".
function raizComum(caminhos) {
    const primeiros = caminhos.map(c => normalizarCaminho(c).split('/')).filter(p => p.length > 1).map(p => p[0]);
    return primeiros.length === caminhos.length && new Set(primeiros).size === 1 ? primeiros[0] : '';
}

// Um título "## Katon" dentro de OUTRA nota roubaria a aba "Katon" (a ficha marca a primeira "# Katon"): vira "**Katon**".
function semTitulosDasAbas(corpo, chaves) {
    return corpo.split('\n').map((linha) => {
        const m = linha.match(/^[ \t]*#{1,6}[ \t]+(.+?)[ \t#]*$/);
        return m && chaves.has(chaveAba(m[1])) ? `**${m[1].trim()}**` : linha;
    }).join('\n');
}

// [{ caminho, texto }] → { texto, abas, usadas, ignoradas, naoNotas, vazias, cortadas }. Notas em ordem de caminho (1, 2, 10).
export function montarFichaDaPasta(arquivos) {
    const lista = (Array.isArray(arquivos) ? arquivos : []).filter(a => a && typeof a === 'object');
    const servem = lista.filter(a => notaServe(a.caminho));
    const naoNotas = lista.length - servem.length;
    const ordenadas = [...servem].sort((a, b) => normalizarCaminho(a.caminho).localeCompare(normalizarCaminho(b.caminho), 'pt-BR', { numeric: true, sensitivity: 'base' }));
    const raiz = raizComum(ordenadas.map(a => a.caminho));
    const comTexto = ordenadas.map(n => ({ caminho: n.caminho, corpo: limparObsidian(n.texto) })).filter(n => n.corpo);
    const vazias = ordenadas.length - comTexto.length;
    const entram = comTexto.slice(0, MAX_NOTAS_PASTA);
    // Títulos únicos pela mesma chave da ficha (acento, caixa e pontuação não contam: "Fenix" = "Fênix").
    const usados = new Set();
    const notas = entram.map((n) => {
        const base = tituloDaNota(n.caminho, raiz);
        let titulo = base;
        for (let k = 2; usados.has(chaveAba(titulo)); k++) {
            const sufixo = ` (${k})`;
            titulo = `${base.slice(0, MAX_TITULO_NOTA - sufixo.length)}${sufixo}`;
        }
        usados.add(chaveAba(titulo));
        return { titulo, corpo: n.corpo };
    });
    const partes = notas.map(n => `# ${n.titulo}\n\n${semTitulosDasAbas(n.corpo, usados)}`);
    return {
        texto: partes.join('\n\n'),
        abas: notas.map(n => n.titulo),
        usadas: notas.length,
        naoNotas,
        vazias,
        ignoradas: naoNotas + vazias,
        cortadas: comTexto.length - entram.length,
    };
}
