// ==========================================
// 📑 BLOCOS DE UM TEXTO GRANDE — lógica pura.
//
// Fichas coladas do Google Docs (ou um PDF anexado à Sexta-Feira) costumam ser enormes. Aqui o texto é dividido nas
// seções que ele já tem (títulos, linhas em CAIXA ALTA, "Habilidades:", "=== Poderes ===", "🔥 Fogo"…) para a pessoa
// escolher só as partes que interessam antes de mandar para a IA ler. Nada do texto é mudado: juntar todos os blocos
// devolve o mesmo conteúdo (sem as linhas que só separam, como "-----").
// ==========================================

// Com menos blocos que isto o seletor nem aparece (não há o que escolher).
export const MIN_BLOCOS_SELETOR = 3;
// Um texto sem títulos é dividido pelos parágrafos, juntando os curtos até mais ou menos este tamanho.
export const TAMANHO_BLOCO_SEM_TITULO = 1500;
// Mais blocos que isto vira uma lista impossível de usar: os menores se juntam ao anterior.
export const MAX_BLOCOS = 120;
const MAX_TITULO = 70;

const SO_SEPARADOR = /^[\s=\-_*~•·.#◆◇★☆✦❖─━═▪▫]{3,}$/;
const MARKDOWN = /^#{1,6}\s+\S/;
// "=== Poderes ===", "【Fogo】", "--- Técnicas ---:" — testado sem regex de retrocesso (uma linha cheia de "=" com uma
// letra no fim levava segundos com o regex antigo).
const DECORACAO = '=-~*_';
export function ehDecorado(linha) {
    const l = String(linha || '');
    const n = l.length;
    const deco = (c) => DECORACAO.includes(c || '\u0000');
    const inicio = deco(l[0]) && deco(l[1]) ? 2 : ('【[«'.includes(l[0] || '\u0000') ? 1 : 0);
    if (!inicio) return false;
    // Finais aceitos (os mesmos do regex antigo): "==", "】", "==:" e ":==". Basta um deixar algo (não espaço) no meio.
    const fins = [];
    if (deco(l[n - 1]) && deco(l[n - 2])) { fins.push(n - 2); if (l[n - 3] === ':') fins.push(n - 3); }
    if ('】]»'.includes(l[n - 1] || '\u0000')) fins.push(n - 1);
    if (l[n - 1] === ':' && deco(l[n - 2]) && deco(l[n - 3])) fins.push(n - 3);
    return fins.some(fim => fim > inicio && /\S/.test(l.slice(inicio, fim)));
}
const NUMERADO = /^(?:\d{1,2}|[IVXLC]{1,6})[.)\-–]\s+\S/;
const LETRA = /\p{L}/u;
// "- Dano", "-Dano:", "• FOGO", "→ Efeito:", "a) Golpe:" (mas "--- PODERES ---" e "**Habilidades**" continuam títulos).
const MARCADOR_LISTA = /^(?:(?:[•·▪▫◦‣→➜➤+>]|\*(?!\*)|-(?!-)|[–—](?![–—]))\s?|[a-z]\)\s)/;
const MINUSCULA = /\p{Ll}/u;
const COMECA_EMOJI = /^\p{Extended_Pictographic}/u;

function limpar(linha) {
    return String(linha || '').replace(/\s+/g, ' ').trim();
}

// Uma linha que parece título de seção.
export function ehTitulo(linhaBruta) {
    const linha = limpar(linhaBruta);
    if (!linha || linha.length > MAX_TITULO || !LETRA.test(linha)) return false;
    // Item de lista ("- Dano:", "• FOGO", "* Custo") nunca é título.
    if (MARCADOR_LISTA.test(linha)) return false;
    if (MARKDOWN.test(linha) || ehDecorado(linha)) return true;
    const terminaFrase = /[.!?;,]$/.test(linha);
    const palavras = linha.split(' ').length;
    // CAIXA ALTA com pelo menos 3 letras (ex.: "PODERES DO CLÃ").
    const letras = linha.match(/\p{L}/gu) || [];
    if (letras.length >= 3 && !MINUSCULA.test(linha) && !terminaFrase) return true;
    // "Habilidades:" / "Técnicas de Fogo:" — curto e terminado em dois pontos.
    if (/:$/.test(linha) && palavras <= 6) return true;
    // "1. Poderes" / "IV) Formas" — numeração curta, sem cara de frase.
    if (NUMERADO.test(linha) && palavras <= 6 && !terminaFrase) return true;
    // "🔥 Fogo" / "⚔️ Armas" — começa com um emoji e é curto (marcadores de lista como "- " ou "• " não contam).
    if (COMECA_EMOJI.test(linha) && palavras <= 6 && !terminaFrase) return true;
    return false;
}

// Exportado como tituloDaLinha: a ficha de referência compara os nomes das abas 📂 com o título como aparece na lista.
export function tituloDaLinha(linha) { return tituloDe(linha); }
function tituloDe(linha) {
    // O título é cortado em 60 de qualquer jeito: uma linha gigante não passa inteira pelos regex.
    const t = limpar(linha).slice(0, 200).replace(/^#{1,6}\s+/, '').replace(/^[=\-~*_【\[«]+\s*/, '').replace(/\s*[=\-~*_】\]»]+$/, '').replace(/:$/, '').trim();
    const letras = Array.from(t);
    return letras.length > 60 ? `${letras.slice(0, 59).join('')}…` : (t || 'Sem título');
}

// Tira as linhas em branco das pontas sem regex (um /^\n+|\n+$/ fica lento com milhares de linhas vazias).
function aparar(texto) {
    let ini = 0;
    let fim = texto.length;
    while (ini < fim && texto[ini] === '\n') ini++;
    while (fim > ini && texto[fim - 1] === '\n') fim--;
    return texto.slice(ini, fim);
}

function novoBloco(titulo) {
    return { titulo, linhas: [] };
}

function fechar(lista, bloco) {
    const texto = aparar(bloco.linhas.join('\n'));
    if (texto.trim()) lista.push({ titulo: bloco.titulo, texto });
}

// Sem nenhum título: parágrafos (separados por linha em branco), juntando os curtos.
function porParagrafos(texto) {
    const paragrafos = texto.split(/\n\s*\n+/).map(aparar).filter(p => p.trim());
    const blocos = [];
    let atual = null;
    paragrafos.forEach((p) => {
        // Um parágrafo que é o título de uma aba 📂 da ficha de referência (marca invisível U+2063) sempre começa um bloco.
        const ehAba = p.startsWith('# \u2063');
        if (atual && !ehAba && atual.texto.length + p.length + 2 <= TAMANHO_BLOCO_SEM_TITULO) { atual.texto += `\n\n${p}`; return; }
        if (atual) blocos.push(atual);
        atual = { titulo: tituloDe(p.split('\n')[0]), texto: p };
    });
    if (atual) blocos.push(atual);
    return blocos;
}

// Os blocos menores se juntam ao anterior até caber em MAX_BLOCOS (o título do primeiro fica).
function limitar(blocos) {
    const lista = blocos.slice();
    while (lista.length > MAX_BLOCOS) {
        let menor = 1;
        for (let i = 2; i < lista.length; i++) if (lista[i].texto.length < lista[menor].texto.length) menor = i;
        lista[menor - 1] = { titulo: lista[menor - 1].titulo, texto: `${lista[menor - 1].texto}\n\n${lista[menor].texto}` };
        lista.splice(menor, 1);
    }
    return lista;
}

// Texto → [{ id, titulo, texto, tamanho }], na ordem do texto. Texto vazio → [].
// `opcoes.semLimite`: sem juntar os blocos menores (a ficha de referência precisa de todos os títulos).
export function separarBlocos(textoBruto, opcoes = {}) {
    const texto = String(textoBruto || '').replace(/\r\n?/g, '\n');
    if (!texto.trim()) return [];
    const blocos = [];
    let atual = null;
    let titulos = 0;
    texto.split('\n').forEach((linha) => {
        if (!LETRA.test(linha) && SO_SEPARADOR.test(linha.trim())) {
            // Linha que só separa ("-----", "═══"): fecha a seção; a próxima começa sem título até achar um.
            if (atual) { fechar(blocos, atual); atual = null; }
            return;
        }
        if (ehTitulo(linha)) {
            titulos++;
            if (atual) fechar(blocos, atual);
            atual = novoBloco(tituloDe(linha));
            atual.linhas.push(linha);
            return;
        }
        if (!atual) {
            if (!linha.trim()) return;
            atual = novoBloco(tituloDe(linha));
        }
        atual.linhas.push(linha);
    });
    if (atual) fechar(blocos, atual);
    // Sem títulos (ou quase nenhum): os parágrafos dividem melhor, se derem mais seções.
    let lista = blocos;
    if (titulos === 0 || blocos.length < MIN_BLOCOS_SELETOR) {
        const paragrafos = porParagrafos(texto);
        if (titulos === 0 || paragrafos.length > blocos.length) lista = paragrafos;
    }
    return (opcoes.semLimite ? lista : limitar(lista)).map((b, i) => ({ id: `b${i}`, titulo: b.titulo, texto: b.texto, tamanho: b.texto.length }));
}

// Os blocos escolhidos, na ordem do texto, separados por uma linha em branco.
export function juntarBlocos(blocos, idsEscolhidos) {
    const escolhidos = idsEscolhidos instanceof Set ? idsEscolhidos : new Set(Array.isArray(idsEscolhidos) ? idsEscolhidos : []);
    return (Array.isArray(blocos) ? blocos : []).filter(b => b && escolhidos.has(b.id)).map(b => b.texto).join('\n\n');
}

// "12.345" caracteres (pt-BR).
export function formatarTamanho(n) {
    return `${(Number(n) || 0).toLocaleString('pt-BR')} caractere${Number(n) === 1 ? '' : 's'}`;
}
