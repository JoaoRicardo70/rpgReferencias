// ==========================================
// 📄 FICHA DE REFERÊNCIA — lógica pura.
//
// A ficha "de papel" de um personagem (o Google Docs colado, um PDF/TXT), guardada inteira na mesa para a Sexta-Feira
// consultar quando pedirem ("traz as técnicas de fogo da minha ficha"). Diferente da Memória permanente, que vai em
// TODA mensagem e guarda só fatos curtos, a ficha de referência só é lida quando ela chama ler_ficha_referencia, e só
// a seção pedida (core/blocosTexto.js divide o texto pelos títulos).
// ==========================================
import { separarBlocos, ehDecorado, ehTitulo, tituloDaLinha } from './blocosTexto.js';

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
// 📂 Abas do Google Docs marcadas pelo jogador ("Poder: Fenix", "Elemento Astral"): cada uma é uma parte inteira da
// ficha, acima de qualquer título de dentro. Uma aba vai até a próxima aba, até este tanto (5 páginas).
export const MAX_ABAS = 300;
export const MAX_TITULO_ABA = 200;
export const MAX_CAPITULO_ABA = 60000;

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Palavras que não ajudam a achar a seção ("as técnicas DE fogo DA ficha").
const VAZIAS = new Set(['a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'nas', 'nos', 'um', 'uma', 'minha', 'meu', 'ficha', 'secao', 'parte', 'todas', 'todos', 'que', 'com', 'para']);

// Texto colado/anexado → o que vai ser guardado.
export function prepararFichaReferencia(textoBruto) {
    const limpo = String(textoBruto || '').replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
    const cortado = limpo.length > MAX_FICHA_REFERENCIA;
    return { texto: cortado ? limpo.slice(0, MAX_FICHA_REFERENCIA) : limpo, cortado, tamanhoOriginal: limpo.length };
}

// Título → chave de comparação das abas ("Poder: Fênix " = "poder: fenix").
// Mesma limpeza do título da lista (tituloDaLinha: sem "# ", "=== ===", "**", ":" no fim, cortado em 60), dos dois lados.
export function chaveAba(titulo) {
    const bruto = String(titulo || '').replace(MARCA_ABA_RE, '').trim();
    if (!bruto) return '';
    return semAcento(limparTituloAba(bruto)).replace(/\s+/g, ' ').trim();
}
// Repete a limpeza do título até parar de mudar ("**X**:" → "X**" → "X"): a lista e a linha chegam na mesma chave.
function limparTituloAba(texto) {
    let t = String(texto || '').trim();
    for (let i = 0; i < 4; i++) { const limpo = tituloDaLinha(t); if (limpo === t) break; t = limpo; }
    return t;
}
// Marca invisível que textoComAbas põe no título da linha escolhida como aba (só ela é a aba, não outras linhas iguais).
const MARCA_ABA = '\u2063';
const MARCA_ABA_RE = /\u2063/g;
// Lista de abas como veio do banco (array ou objeto {0: …}) → títulos únicos, curtos, no máximo MAX_ABAS.
export function normalizarAbas(lista) {
    const valores = Array.isArray(lista) ? lista : (lista && typeof lista === 'object' ? Object.values(lista) : []);
    const vistos = new Set();
    const saida = [];
    for (const v of valores) {
        const titulo = String(v || '').trim().slice(0, MAX_TITULO_ABA);
        const chave = chaveAba(titulo);
        // Sem letra ("2024", "---") nunca vira título de seção: não pode ser aba.
        if (!chave || !/\p{L}/u.test(titulo) || chave === 'sem titulo' || vistos.has(chave)) continue;
        vistos.add(chave);
        saida.push(titulo);
        if (saida.length >= MAX_ABAS) break;
    }
    return saida;
}
// Uma linha com o nome exato de uma aba marcada vira título ("# Poder: Fenix"), mesmo sem cara de título no texto
// (no Docs o nome da aba fica na barra lateral; no texto exportado ele pode vir como uma linha comum ou "# Nome").
// Uma linha só por aba: o nome pode se repetir lá dentro ("Elementos:" dentro de "Poder: Fenix"). Vale a primeira
// "# Nome"; sem ela, a primeira linha só com o nome (sem ":"); sem nenhuma assim, a primeira com ":".
function textoComAbas(texto, abas) {
    const chaves = new Set(normalizarAbas(abas).map(chaveAba));
    const bruto = String(texto || '');
    if (!chaves.size) return bruto;
    const linhas = bruto.split('\n');
    // Preferência: "# Nome" (o leitor do PDF do Docs marca assim o começo exato da aba) > "Nome" > "Nome:".
    const escolhida = new Map(); // chave → { indice, peso }
    linhas.forEach((linha, i) => {
        const limpa = linha.trim();
        if (!limpa) return;
        const chave = chaveAba(limpa);
        if (!chaves.has(chave)) return;
        const peso = /^#{1,6}\s/.test(limpa) ? 0 : (/:\s*[*_=\-~]*$/.test(limpa) ? 2 : 1);
        const atual = escolhida.get(chave);
        if (!atual || peso < atual.peso) escolhida.set(chave, { indice: i, peso });
    });
    // Linha curta (o título inteiro): vira o título da aba. Linha longa (um parágrafo): ganha um título de aba em cima e
    // continua inteira embaixo (nada do texto se perde).
    escolhida.forEach(({ indice }) => {
        const original = linhas[indice].trim();
        // Linha em branco antes: numa ficha quase sem títulos (dividida por parágrafos), a aba começa um parágrafo próprio.
        const titulo = `\n# ${MARCA_ABA}${limparTituloAba(original)}`;
        linhas[indice] = Array.from(original).length <= 60 ? titulo : `${titulo}\n${linhas[indice]}`;
    });
    return linhas.join('\n');
}
// Divide o texto com as abas marcadas; o título da aba volta sem a marca invisível.
function blocosComAbas(texto, abas) {
    const blocos = separarBlocos(textoComAbas(texto, abas), { semLimite: true });
    // O título sai da linha sem a marca (com a marca, um nome longo seria cortado um caractere antes do da lista).
    const marcados = blocos.map(b => (b.titulo.includes(MARCA_ABA)
        ? { ...b, aba: true, titulo: tituloDaLinha(primeiraLinha(b).replace(MARCA_ABA_RE, '')) }
        : b));
    // Aba que é só o nome, seguida do mesmo nome como título do texto (título da aba + título da página): uma seção só.
    const saida = [];
    marcados.forEach((b) => {
        const anterior = saida[saida.length - 1];
        if (anterior && anterior.aba && !b.aba && !anterior.texto.trim().includes('\n') && chaveAba(b.titulo) === chaveAba(anterior.titulo)) {
            const texto = `${anterior.texto}\n\n${b.texto}`;
            saida[saida.length - 1] = { ...anterior, texto, tamanho: texto.length };
            return;
        }
        saida.push(b);
    });
    return saida;
}
// Quais abas marcadas aparecem como linha no texto (as outras foram digitadas errado ou não existem mais).
export function abasEncontradas(texto, abas) {
    const lista = normalizarAbas(abas);
    if (!lista.length) return [];
    const presentes = new Set();
    String(texto || '').split('\n').forEach((linha) => {
        const limpa = linha.trim();
        if (limpa) presentes.add(chaveAba(limpa));
    });
    return lista.filter(t => presentes.has(chaveAba(t)));
}

// Títulos das seções (índice da ficha). Com abas marcadas, os nomes delas também viram seções.
export function indiceDaReferencia(texto, abas) {
    return blocosComAbas(texto, abas).map(b => ({ titulo: b.titulo, tamanho: b.tamanho, ...(b.aba ? { aba: true } : {}) }));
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
    // "**Custo:**" / "DESCRIÇÃO:" decorados ainda são campos de uma técnica, não capítulos.
    if (ehTituloDeCampo(bloco.titulo)) return 4;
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
    if (/^\p{Extended_Pictographic}/u.test(la) && /^\p{Extended_Pictographic}/u.test(lb)) return !(temPalavraDeCapitulo(a) && !temPalavraDeCapitulo(b));
    const caps = (l) => { const letras = l.match(/\p{L}/gu) || []; return letras.length >= 3 && !/\p{Ll}/u.test(l); };
    if (caps(la) !== caps(lb) || /:$/.test(la) !== /:$/.test(lb)) return false;
    // "TÉCNICAS DE FOGO" e a técnica "BOLA DE FOGO": a palavra em comum não faz da técnica outro capítulo.
    if (temPalavraDeCapitulo(a) && !temPalavraDeCapitulo(b)) return false;
    const pa = palavras(a.titulo);
    return [...palavras(b.titulo)].some(p => pa.has(p));
}

// "Descrição:", "Custo:", "Dano:"… são campos DENTRO de uma técnica, não uma técnica nova: não ganham marca própria,
// ficam com a técnica de cima.
const CAMPOS = new Set(['descricao', 'efeito', 'efeitos', 'custo', 'custos', 'dano', 'nome', 'tipo', 'elemento', 'alcance', 'area',
    'duracao', 'requisito', 'requisitos', 'recarga', 'cooldown', 'observacao', 'observacoes', 'obs', 'nivel', 'rank', 'categoria',
    'mana', 'chakra', 'energia', 'bonus', 'penalidade', 'condicao', 'condicoes', 'gatilho', 'aparencia', 'notas', 'nota', 'detalhes',
    'mecanica', 'mecanicas', 'regra', 'regras', 'teste', 'acerto', 'defesa', 'usos', 'limite', 'limitacao', 'limitacoes', 'fraqueza', 'fraquezas']);
// Campo só quando TODAS as palavras do título são de campo ("Custo de Mana:", "Descrição:"); "Dano Crítico:" ou
// "Defesa Absoluta:" são técnicas. Títulos de capítulo (# , CAIXA ALTA) nunca são campo.
const QUALIFICADORES_CAMPO = new Set(['de', 'do', 'da', 'e', 'base', 'total', 'extra', 'adicional', 'por', 'uso', 'turno']);
function ehTituloDeCampo(titulo) {
    const palavrasTitulo = semAcento(titulo).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (!palavrasTitulo.length || palavrasTitulo.length > 4 || !CAMPOS.has(palavrasTitulo[0])) return false;
    return palavrasTitulo.every(p => CAMPOS.has(p) || QUALIFICADORES_CAMPO.has(p));
}
function ehCampo(bloco, nivel) { return nivel >= 4 && ehTituloDeCampo(bloco.titulo); }
// Título com palavra de capítulo ("Técnicas de Fogo", "PASSIVAS").
// Um título que é só o elemento ("FOGO", "🔥 Água e Gelo") também é capítulo.
const ELEMENTOS_CAPITULO = new Set(['fogo', 'agua', 'terra', 'vento', 'raio', 'raios', 'gelo', 'trevas', 'sombra', 'sombras', 'eletricidade',
    'natureza', 'veneno', 'metal', 'sangue', 'arcano', 'divino', 'caos', 'vazio', 'tempo', 'espaco', 'gravidade', 'plasma', 'lava', 'neve', 'trovao']);
function temPalavraDeCapitulo(bloco) {
    const lista = [...palavras(bloco.titulo)];
    return temPalavraForte(bloco) || (lista.length > 0 && lista.every(p => ELEMENTOS_CAPITULO.has(p)));
}
// "Técnicas…", "Elemento Fogo" (mas não o campo "Elemento:").
function temPalavraForte(bloco) {
    const lista = [...palavras(bloco.titulo)];
    return lista.some(p => PALAVRAS_CAPITULO.has(p)) || (lista.includes('elemento') && lista.some(p => ELEMENTOS_CAPITULO.has(p)));
}

// Palavras de título de capítulo ("Técnicas de Fogo:", "Habilidades Passivas:").
const PALAVRAS_CAPITULO = new Set(['tecnicas', 'habilidades', 'magias', 'poderes', 'passivas', 'ativas', 'ataques', 'golpes', 'feiticos',
    'jutsus', 'artes', 'estilos', 'formas', 'transformacoes', 'itens', 'armas', 'equipamentos', 'invocacoes', 'elementos']);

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
export function lerReferencia(texto, secao = '', pagina = 1, opcoes = {}) {
    const abasPedidas = opcoes && opcoes.abas;
    const blocos = blocosComAbas(texto, abasPedidas);
    if (!blocos.length) return { erro: 'A ficha de referência está vazia.' };
    const indice = blocos.slice(0, MAX_SECOES_INDICE).map(b => b.titulo);
    // 📂 Seções marcadas como abas do Docs (normalizarAbas): nível 0, acima de tudo.
    const ehAba = blocos.map(b => !!b.aba);
    const temAbas = ehAba.some(Boolean);
    const nomesAbas = blocos.filter((_, i) => ehAba[i]).map(b => b.titulo);
    const consulta = String(secao || '').trim();
    if (!consulta) {
        return {
            ...(nomesAbas.length ? { abas: nomesAbas.slice(0, 60), dicaAbas: 'Cada aba é uma parte separada da ficha (como as abas do Google Docs).' } : {}),
            secoes: indice, total: blocos.length,
            ...(blocos.length > indice.length ? { outras: `+${blocos.length - indice.length} seções não listadas` } : {}),
            dica: 'Chame de novo com secao = o título (ou palavras dele) da parte que você precisa.',
        };
    }
    const termos = termosDe(consulta);
    if (!termos.length) return { erro: 'Diga o nome da seção (ex.: "Técnicas de Fogo").', secoes: indice };
    const notas = blocos.map(b => acertos(b, termos));
    const niveis = blocos.map((b, i) => (ehAba[i] ? 0 : nivelDoTitulo(b)));
    // Capítulo de verdade: tem palavra de capítulo e não é uma técnica com campos logo embaixo ("Golpes Gêmeos:" +
    // "Descrição:" é técnica).
    // Título só com o elemento ("FOGO"): capítulo só com cara de capítulo (CAIXA ALTA, emoji, #) e se não vier dentro de
    // um capítulo que já diz o elemento ("GELO" em "TÉCNICAS DE ÁGUA" é técnica). "Gelo:" no nível de "Título:" é técnica.
    const tecnicaElemento = new Set();
    let forteComElemento = false;
    blocos.forEach((b, i) => {
        if (ehAba[i]) { forteComElemento = false; return; }
        if (niveis[i] < 4 && !temPalavraDeCapitulo(b)) return;
        if (temPalavraForte(b)) forteComElemento = [...palavras(b.titulo)].some(p => ELEMENTOS_CAPITULO.has(p));
        // "Fogo:" sem nada embaixo (só o título) é cabeçalho de capítulo, não técnica.
        else if (temPalavraDeCapitulo(b) && ((niveis[i] >= 4 && (forteComElemento || b.texto.includes('\n')))
            || (forteComElemento && !/^(#|\p{Extended_Pictographic})/u.test(primeiraLinha(b))))) tecnicaElemento.add(i);
    });
    const ehCap = (j) => !tecnicaElemento.has(j) && temPalavraDeCapitulo(blocos[j]) && !(blocos[j + 1] && ehCampo(blocos[j + 1], niveis[j + 1]));
    // Pai de cada seção pelo nível do título (# > ## …; CAIXA ALTA acima de "Título:"): para o caminho "PODERES › Técnicas de Fogo".
    const pai = new Array(blocos.length).fill(-1);
    const pilha = [];
    // No nível de "Título:", a técnica é do último "Técnicas de…:" aberto (até um título de nível acima).
    let capituloAberto = -1;
    // A aba de cada seção (a última aba marcada acima dela), para avisar quando o que veio é de abas diferentes.
    const abaDe = new Array(blocos.length).fill(-1);
    let abaAtual = -1;
    blocos.forEach((_, i) => {
        if (ehAba[i]) abaAtual = i;
        abaDe[i] = abaAtual;
        while (pilha.length && niveis[pilha[pilha.length - 1]] >= niveis[i]) pilha.pop();
        if (pilha.length) pai[i] = pilha[pilha.length - 1];
        pilha.push(i);
        if (niveis[i] < 4) capituloAberto = -1;
        else if (ehCap(i)) capituloAberto = i;
        else if (capituloAberto >= 0 && !ehCampo(blocos[i], niveis[i])) pai[i] = capituloAberto;
    });
    // Dono de uma seção que entrou num capítulo pedido (a técnica "Bola Ardente:" é do capítulo "Técnicas de Fogo:").
    const dono = new Map();
    const caminhoDe = (i, profundidade = 0) => {
        const acima = dono.has(i) ? dono.get(i) : pai[i];
        if (acima < 0 || profundidade >= (temAbas ? 4 : 3)) return blocos[i].titulo;
        return `${caminhoDe(acima, profundidade + 1)} › ${blocos[i].titulo}`;
    };
    // O capítulo leva junto tudo que vem embaixo (introdução, técnicas, "Descrição:"…) até o próximo capítulo:
    // um título de nível acima, ou um "irmão" do mesmo nível (ehIrmao). Depois que o capítulo pegou um subtítulo de
    // verdade (nível mais fundo), o próximo título do mesmo nível já é outro capítulo. Nunca passa de MAX_CAPITULO.
    // Capítulos grandes demais cortados antes de MAX_CAPITULO: [capítulo, primeira seção que ficou de fora].
    const cortes = [];
    const conteudoDo = (i) => {
        const nivel = niveis[i];
        const filhos = [];
        // Uma técnica ou habilidade solta ("Bola Ardente:", sem palavra de capítulo): só os campos dela ("Descrição:")
        // e o texto sem título; o próximo título já é outra técnica.
        if (nivel >= 4 && !ehCap(i)) {
            let tam = blocos[i].tamanho;
            for (let j = i + 1; j < blocos.length; j++) {
                const campo = ehCampo(blocos[j], niveis[j]) || !ehTitulo(primeiraLinha(blocos[j]));
                if (!campo) break;
                if (tam + blocos[j].tamanho > MAX_CAPITULO) { cortes.push([i, j]); break; }
                tam += blocos[j].tamanho;
                filhos.push(j);
            }
            return filhos;
        }
        let teveFilho = false;
        let tamanho = blocos[i].tamanho;
        for (let j = i + 1; j < blocos.length; j++) {
            const nj = niveis[j];
            // Outro capítulo de verdade no mesmo nível ("Passivas:" depois de "Técnicas de Fogo:") também fecha este.
            if (nj < nivel || (nj === nivel && (teveFilho || (!tecnicaElemento.has(j) && ehIrmao(blocos[i], blocos[j]))
                || (tecnicaElemento.has(i) && temPalavraForte(blocos[j])) || (ehCap(i) && ehCap(j) && !(temPalavraForte(blocos[i]) && !temPalavraForte(blocos[j]) && !blocos[j].texto.includes('\n')))))) break;
            if (nivel === 0 && nj === 0) break;
            if (tamanho + blocos[j].tamanho > (nivel === 0 ? MAX_CAPITULO_ABA : MAX_CAPITULO)) { cortes.push([i, j]); break; }
            // Os campos ("Descrição:") de uma técnica em CAIXA ALTA não contam como subtítulo do capítulo.
            if (nj > nivel && !(temPalavraDeCapitulo(blocos[i]) && ehCampo(blocos[j], nj))) teveFilho = true;
            tamanho += blocos[j].tamanho;
            filhos.push(j);
        }
        return filhos;
    };
    // reduce (não Math.max(...lista)): uma ficha com centenas de milhares de títulos estouraria a pilha.
    const melhorTitulo = notas.reduce((m, n) => Math.max(m, n.noTitulo), 0);
    const escolhidos = new Set();
    const capitulos = [];
    const tambem = [];
    let comRotulos = false;
    if (melhorTitulo > 0) {
        comRotulos = true;
        // Os títulos com MAIS termos da consulta ("Técnicas de FOGO" ganha de "Técnicas de Água").
        let candidatos = [];
        notas.forEach((n, i) => { if (n.noTitulo === melhorTitulo) candidatos.push(i); });
        // Nome exato de uma aba ou capítulo ("Elementos Básicos") ganha dos que só o contêm ("Elementos Básicos
        // Verdadeiros"). Uma técnica com o nome exato ("Fogo:") não tira o lugar do capítulo dela.
        const pedidoExato = chaveAba(consulta);
        const exatos = candidatos.filter(i => (ehAba[i] || niveis[i] < 4 || temPalavraForte(blocos[i])) && chaveAba(blocos[i].titulo) === pedidoExato);
        // Só quando o exato está no nível mais alto dos empatados (um "## Fogo" solto não tira o lugar de "# TÉCNICAS DE
        // FOGO"); os que saíram continuam em "tambemCitam", para ela saber que existem.
        const topo = candidatos.reduce((m, i) => Math.min(m, niveis[i]), Infinity);
        const foraDoExato = [];
        if (exatos.some(i => niveis[i] === topo)) {
            candidatos.forEach((i) => { if (!exatos.includes(i)) foraDoExato.push(i); });
            candidatos = exatos;
        }
        // Entre os empatados, só os do nível mais alto: o capítulo "TÉCNICAS DE FOGO" (ou "## Fogo") ganha de uma
        // habilidade solta de outra parte ("Fogo Interior:" em PASSIVAS). Todos no nível de "Título:": os que têm cara
        // de capítulo ("Técnicas de…", "Habilidades…"); se nenhum tiver, todos (como antes).
        const melhorNivel = candidatos.reduce((m, i) => Math.min(m, niveis[i]), Infinity);
        let principais = candidatos.filter(i => niveis[i] === melhorNivel);
        if (melhorNivel >= 4) {
            const deCapitulo = principais.filter(i => palavras(blocos[i].titulo).size && [...palavras(blocos[i].titulo)].some(p => PALAVRAS_CAPITULO.has(p)));
            if (deCapitulo.length) principais = deCapitulo;
        }
        const ehPrincipal = new Set(principais);
        principais.forEach((i) => {
            if (escolhidos.has(i)) return;
            escolhidos.add(i);
            capitulos.push(i);
            // Um campo ("Descrição:") é da técnica logo acima dele, não do capítulo.
            let ultimaTecnica = i;
            conteudoDo(i).forEach((j) => {
                if (escolhidos.has(j)) return;
                escolhidos.add(j);
                if (ehCampo(blocos[j], niveis[j])) dono.set(j, ultimaTecnica);
                else { dono.set(j, i); ultimaTecnica = j; }
            });
        });
        [...candidatos, ...foraDoExato].forEach((i) => { if (!escolhidos.has(i) && !ehPrincipal.has(i)) tambem.push(i); });
    } else {
        // Nenhum título bate: as seções que citam mais termos no conteúdo.
        const melhorCorpo = notas.reduce((m, n) => Math.max(m, n.noCorpo), 0);
        if (melhorCorpo === 0) return { erro: `Nenhuma seção da ficha fala de "${consulta.slice(0, 60)}".`, secoes: indice };
        notas.forEach((n, i) => { if (n.noCorpo === melhorCorpo) escolhidos.add(i); });
    }
    const ordem = [...escolhidos].sort((x, y) => x - y);
    const ehInicioDeParte = new Set(capitulos);
    // Caminho longo: corta os de cima, nunca o título da própria técnica.
    const MAX_CAMINHO = 200;
    const caminhoCurto = (i) => { const c = caminhoDe(i); return c.length > MAX_CAMINHO ? `…${c.slice(c.length - MAX_CAMINHO + 1)}` : c; };
    // Páginas: seções inteiras juntas enquanto couberem; uma seção maior que a página vira vários pedaços.
    // Com títulos, cada seção vem com o caminho dela ("▸ [Técnicas de Fogo › Bola Ardente]") e cada parte pedida abre
    // com "══ 📂 PARTE: …": a Sexta vê onde uma técnica termina e de que parte da ficha ela é. Uma página que começa no
    // meio de uma técnica abre com "▸ [técnica] (continuação)".
    const partes = [];
    let atual = '';
    let ultimoCaminho = '';
    const FOLGA = MAX_CAMINHO * 2 + 80;
    const juntar = (pedaco, rotulado) => {
        if (atual && atual.length + pedaco.length + 2 > MAX_TRECHO_REFERENCIA) { partes.push(atual); atual = ''; }
        if (!atual && !rotulado && comRotulos && ultimoCaminho) pedaco = `▸ [${ultimoCaminho}] (continuação)\n${pedaco}`;
        atual = atual ? `${atual}\n\n${pedaco}` : pedaco;
    };
    ordem.forEach((i) => {
        const b = blocos[i];
        if (!comRotulos) { emPedacos(b.texto, MAX_TRECHO_REFERENCIA).forEach(p => juntar(p, false)); return; }
        // Sem título de verdade (texto depois de um "-----") ou um campo: fica com a marca anterior, sem marca própria.
        if (!ehTitulo(primeiraLinha(b)) || (ehCampo(b, niveis[i]) && !ehInicioDeParte.has(i))) {
            emPedacos(b.texto, MAX_TRECHO_REFERENCIA - FOLGA).forEach(p => juntar(p, false));
            return;
        }
        const caminho = caminhoCurto(i);
        ultimoCaminho = caminho;
        const rotulo = `${ehInicioDeParte.has(i) ? `══ 📂 PARTE: ${caminho} ══\n` : ''}▸ [${caminho}]`;
        emPedacos(b.texto, MAX_TRECHO_REFERENCIA - FOLGA).forEach((pedaco, k) => {
            juntar(`${k === 0 ? rotulo : `▸ [${caminho}] (continuação)`}\n${pedaco}`, true);
        });
    });
    if (atual) partes.push(atual);
    // Vieram partes diferentes: de abas diferentes do Docs (o mais forte) ou capítulos diferentes.
    const abasDasPartes = [...new Set(capitulos.map(i => abaDe[i]).filter(a => a >= 0))];
    const partesReais = capitulos.filter(i => niveis[i] < 4 || temPalavraDeCapitulo(blocos[i])).length;
    const avisoDePartes = abasDasPartes.length > 1
        ? `Vem de ${abasDasPartes.length} abas diferentes da ficha (${abasDasPartes.slice(0, 6).map(a => `"${blocos[a].titulo}"`).join(', ')}): cada aba é uma parte separada; não misture, e se o pedido era de uma aba só, use só aquela.`
        : (partesReais > 1 ? `São ${partesReais} partes diferentes da ficha: não misture uma com a outra; se o pedido era só uma delas, use só aquela.` : '');
    const n = Math.min(Math.max(1, Math.floor(Number(pagina) || 1)), partes.length);
    return {
        secao: consulta.slice(0, 80),
        encontradas: ordem.map(i => blocos[i].titulo).slice(0, 40),
        ...(capitulos.length ? { partes: capitulos.map(caminhoCurto).slice(0, 20) } : {}),
        ...(avisoDePartes ? { aviso: avisoDePartes } : {}),
        ...(tambem.length ? {
            tambemCitam: tambem.map(caminhoCurto).slice(0, 20),
            dicaTambem: 'Essas seções também têm o termo no título, mas ficam fora da parte pedida (são separadas): NÃO as use, a não ser que peçam; para ler, chame de novo com o título delas.',
        } : {}),
        ...(cortes.length ? {
            cortado: cortes.slice(0, 5).map(([i, j]) => `"${caminhoCurto(i)}" é grande demais: veio só até antes de "${blocos[j].titulo}". O resto ficou de fora: veja os títulos no índice (secao vazia) e leia os que faltam pelo nome, ou avise que a parte continua.`).join(' '),
        } : {}),
        pagina: n,
        paginas: partes.length,
        texto: String(partes[n - 1] || '').replace(MARCA_ABA_RE, ''),
        ...(n < partes.length ? { continua: `Há mais texto: chame de novo com pagina = ${n + 1}.` } : {}),
    };
}

// "12.345 caracteres · 14 seções · 21/12 às 18:10"
export function resumoDaReferencia(registro) {
    if (!registro || !registro.texto) return '';
    const secoes = indiceDaReferencia(registro.texto, registro.abas).length;
    const quando = Number(registro.em) ? new Date(Number(registro.em)).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    return [`${String(registro.texto).length.toLocaleString('pt-BR')} caracteres`, `${secoes} seç${secoes === 1 ? 'ão' : 'ões'}`, quando].filter(Boolean).join(' · ');
}
