// ==========================================
// 📄 FICHA DE REFERÊNCIA — lógica pura.
//
// A ficha "de papel" de um personagem (o Google Docs colado, um PDF/TXT), guardada inteira na mesa para a Sexta-Feira
// consultar quando pedirem ("traz as técnicas de fogo da minha ficha"). Diferente da Memória permanente, que vai em
// TODA mensagem e guarda só fatos curtos, a ficha de referência só é lida quando ela chama ler_ficha_referencia, e só
// a seção pedida (core/blocosTexto.js divide o texto pelos títulos).
// ==========================================
import { separarBlocos, ehDecorado } from './blocosTexto.js';

// 📌 A Memória permanente guarda fatos curtos (vão em toda mensagem): este tanto por fato.
export const MAX_FATO_MEMORIA = 500;
// Tamanho máximo guardado (uma ficha enorme cabe; o resto é cortado com aviso). ~1–3 MB no Firebase: a Sexta-Feira
// guarda uma cópia baixada por VALIDADE_CACHE_REFERENCIA_MS (AIFormContext), então não baixa a cada leitura.
export const MAX_FICHA_REFERENCIA = 1000000;
// Por quanto tempo a cópia baixada vale antes de buscar de novo (outra pessoa pode ter trocado a ficha).
export const VALIDADE_CACHE_REFERENCIA_MS = 10 * 60 * 1000;
// Quanto texto volta para a Sexta numa leitura (o bastante para um lote de técnicas, sem estourar a cota).
export const MAX_TRECHO_REFERENCIA = 12000;
// Até onde um capítulo pedido se estende pelas seções de baixo (3 páginas): passou disso, é outra parte da ficha.
export const MAX_CAPITULO = 36000;
// Quantos títulos de seção ela recebe quando pede o índice.
export const MAX_SECOES_INDICE = 120;

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Palavras que não ajudam a achar a seção ("as técnicas DE fogo DA ficha").
const VAZIAS = new Set(['a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'nas', 'nos', 'um', 'uma', 'minha', 'meu', 'ficha', 'secao', 'parte', 'todas', 'todos', 'que', 'com', 'para']);

// Texto colado/anexado → o que vai ser guardado.
export function prepararFichaReferencia(textoBruto) {
    const limpo = String(textoBruto || '').replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
    const cortado = limpo.length > MAX_FICHA_REFERENCIA;
    return { texto: cortado ? limpo.slice(0, MAX_FICHA_REFERENCIA) : limpo, cortado, tamanhoOriginal: limpo.length };
}

// Títulos das seções (índice da ficha).
export function indiceDaReferencia(texto) {
    return separarBlocos(texto, { semLimite: true }).map(b => ({ titulo: b.titulo, tamanho: b.tamanho }));
}

function termosDe(consulta) {
    return semAcento(consulta).split(/[^\p{L}\p{N}]+/u).filter(t => t.length >= 2 && !VAZIAS.has(t));
}

// Nível de um título: "# X" = 1, "## X" = 2…; CAIXA ALTA, decorado (=== X ===) ou com emoji = 1; os outros
// ("Bola Ardente:", "1. Golpe") = 4. Quanto maior o número, mais "dentro" do capítulo.
// Títulos longos não passam pelos testes de decoração (regex com retrocesso caro numa linha enorme).
const MAX_LINHA_TITULO = 120;
function nivelDoTitulo(bloco) {
    const linha = String(bloco.texto.split('\n')[0] || '').trim().slice(0, MAX_LINHA_TITULO);
    const md = linha.match(/^(#{1,6})\s+\S/);
    if (md) return md[1].length;
    if (ehDecorado(linha) || /^\p{Extended_Pictographic}/u.test(linha)) return 1;
    const letras = linha.match(/\p{L}/gu) || [];
    if (letras.length >= 3 && !/\p{Ll}/u.test(linha)) return 1;
    return 4;
}

// Outro capítulo do mesmo nível que `a`? Markdown e emoji do mesmo nível sempre são; os outros, quando têm a mesma
// forma (CAIXA ALTA, "Título:") e uma palavra em comum ("Técnicas de Fogo" × "Técnicas de Água"). Uma técnica
// ("Bola Ardente:") ou um campo ("Descrição:") dentro do capítulo não compartilha palavra com ele.
function primeiraLinha(bloco) { return String(bloco.texto.split('\n')[0] || '').trim().slice(0, MAX_LINHA_TITULO); }
function palavras(titulo) { return new Set(semAcento(titulo).split(/[^\p{L}\p{N}]+/u).filter(p => p.length >= 4 && !VAZIAS.has(p))); }
function ehIrmao(a, b) {
    const la = primeiraLinha(a);
    const lb = primeiraLinha(b);
    if (/^#{1,6}\s/.test(la) || /^#{1,6}\s/.test(lb)) return true;
    if (/^\p{Extended_Pictographic}/u.test(la) && /^\p{Extended_Pictographic}/u.test(lb)) return true;
    const caps = (l) => { const letras = l.match(/\p{L}/gu) || []; return letras.length >= 3 && !/\p{Ll}/u.test(l); };
    if (caps(la) !== caps(lb) || /:$/.test(la) !== /:$/.test(lb)) return false;
    const pa = palavras(a.titulo);
    return [...palavras(b.titulo)].some(p => pa.has(p));
}

// Quantos termos da consulta aparecem no título e no conteúdo.
function acertos(bloco, termos) {
    const titulo = semAcento(bloco.titulo);
    const corpo = semAcento(bloco.texto);
    let noTitulo = 0;
    let noCorpo = 0;
    for (const t of termos) {
        if (titulo.includes(t)) noTitulo++;
        else if (corpo.includes(t)) noCorpo++;
    }
    return { noTitulo, noCorpo };
}

// Texto grande → pedaços de até `max`, cortando de preferência numa quebra de linha (nada se perde).
function emPedacos(texto, max) {
    const pedacos = [];
    let resto = texto;
    while (resto.length > max) {
        let corte = resto.lastIndexOf('\n', max);
        if (corte < max * 0.5) corte = resto.lastIndexOf(' ', max);
        if (corte < max * 0.5) corte = max;
        pedacos.push(resto.slice(0, corte).trimEnd());
        resto = resto.slice(corte).replace(/^\s+/, '');
    }
    if (resto) pedacos.push(resto);
    return pedacos;
}

// Lê a ficha guardada. Sem `secao`: devolve o índice (títulos). Com `secao`: as seções que mais batem com ela (o
// capítulo inteiro, com os subtítulos de baixo), na ordem da ficha, em páginas de até MAX_TRECHO_REFERENCIA
// caracteres. `pagina` (1, 2…) continua de onde a anterior parou.
export function lerReferencia(texto, secao = '', pagina = 1) {
    const blocos = separarBlocos(texto, { semLimite: true });
    if (!blocos.length) return { erro: 'A ficha de referência está vazia.' };
    const indice = blocos.slice(0, MAX_SECOES_INDICE).map(b => b.titulo);
    const consulta = String(secao || '').trim();
    if (!consulta) {
        return {
            secoes: indice, total: blocos.length,
            ...(blocos.length > indice.length ? { outras: `+${blocos.length - indice.length} seções não listadas` } : {}),
            dica: 'Chame de novo com secao = o título (ou palavras dele) da parte que você precisa.',
        };
    }
    const termos = termosDe(consulta);
    if (!termos.length) return { erro: 'Diga o nome da seção (ex.: "Técnicas de Fogo").', secoes: indice };
    const notas = blocos.map(b => acertos(b, termos));
    // reduce (não Math.max(...lista)): uma ficha com centenas de milhares de títulos estouraria a pilha.
    const melhorTitulo = notas.reduce((m, n) => Math.max(m, n.noTitulo), 0);
    const escolhidos = new Set();
    if (melhorTitulo > 0) {
        // Os títulos com MAIS termos da consulta ("Técnicas de FOGO" ganha de "Técnicas de Água").
        notas.forEach((n, i) => {
            if (n.noTitulo !== melhorTitulo) return;
            escolhidos.add(i);
            // O capítulo leva junto tudo que vem embaixo (introdução, técnicas, "Descrição:"…) até o próximo capítulo:
            // um título de nível acima, ou um "irmão" do mesmo nível (core/fichaReferencia.js: ehIrmao).
            // Depois que o capítulo pegou um subtítulo de verdade (nível mais fundo), o próximo título do mesmo nível já é
            // outro capítulo. E um capítulo nunca passa de MAX_CAPITULO caracteres (não arrasta a ficha inteira).
            const nivel = nivelDoTitulo(blocos[i]);
            let teveFilho = false;
            let tamanho = blocos[i].tamanho;
            for (let j = i + 1; j < blocos.length; j++) {
                const nj = nivelDoTitulo(blocos[j]);
                if (nj < nivel || (nj === nivel && (teveFilho || ehIrmao(blocos[i], blocos[j])))) break;
                if (tamanho + blocos[j].tamanho > MAX_CAPITULO) break;
                if (nj > nivel) teveFilho = true;
                tamanho += blocos[j].tamanho;
                escolhidos.add(j);
            }
        });
    } else {
        // Nenhum título bate: as seções que citam mais termos no conteúdo.
        const melhorCorpo = notas.reduce((m, n) => Math.max(m, n.noCorpo), 0);
        if (melhorCorpo === 0) return { erro: `Nenhuma seção da ficha fala de "${consulta.slice(0, 60)}".`, secoes: indice };
        notas.forEach((n, i) => { if (n.noCorpo === melhorCorpo) escolhidos.add(i); });
    }
    const ordem = [...escolhidos].sort((x, y) => x - y).map(i => blocos[i]);
    // Páginas: seções inteiras juntas enquanto couberem; uma seção maior que a página vira vários pedaços.
    const partes = [];
    let atual = '';
    ordem.forEach((b) => {
        emPedacos(b.texto, MAX_TRECHO_REFERENCIA).forEach((pedaco) => {
            if (atual && atual.length + pedaco.length + 2 > MAX_TRECHO_REFERENCIA) { partes.push(atual); atual = ''; }
            atual = atual ? `${atual}\n\n${pedaco}` : pedaco;
        });
    });
    if (atual) partes.push(atual);
    const n = Math.min(Math.max(1, Math.floor(Number(pagina) || 1)), partes.length);
    return {
        secao: consulta.slice(0, 80),
        encontradas: ordem.map(b => b.titulo).slice(0, 40),
        pagina: n,
        paginas: partes.length,
        texto: partes[n - 1],
        ...(n < partes.length ? { continua: `Há mais texto: chame de novo com pagina = ${n + 1}.` } : {}),
    };
}

// "12.345 caracteres · 14 seções · 21/12 às 18:10"
export function resumoDaReferencia(registro) {
    if (!registro || !registro.texto) return '';
    const secoes = indiceDaReferencia(registro.texto).length;
    const quando = Number(registro.em) ? new Date(Number(registro.em)).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    return [`${String(registro.texto).length.toLocaleString('pt-BR')} caracteres`, `${secoes} seç${secoes === 1 ? 'ão' : 'ões'}`, quando].filter(Boolean).join(' · ');
}
