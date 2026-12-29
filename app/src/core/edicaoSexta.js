// ==========================================
// ✏️ EDIÇÃO PELA SEXTA-FEIRA — lógica pura.
//
// Além de criar, a Sexta-Feira ajusta o que JÁ EXISTE na ficha (um poder, uma Técnica, um item, um Combo, um Follow Up):
// ela chama a mesma ferramenta propor_* com `editar` = nome ou id do item. O cartão mostra só o que muda (antes → depois);
// o Mestre aplica (o jogador envia para aprovação) e o ↩️ Desfazer devolve os valores de antes.
// Só os campos que mudaram são gravados por cima do item ATUAL da ficha: o resto (usos, Forma ativa, recarga…) fica.
// ==========================================
import { diferencasProposta } from './revisaoProposta.js';
import { CHAVES_DE_ESTADO_ITEM } from './utils.js';
import { linhasDasFilhas } from './edicaoFilhas.js';

export const EDITAR_SCHEMA = {
    type: 'STRING',
    description: 'Para MUDAR algo que JÁ EXISTE na ficha do alvo (em vez de criar outro), passe aqui o nome exato (ou o id) do item existente. Também vale para um cartão ainda aberto desta conversa (o rascunho que você acabou de escrever): nome ou id do cartão, e ele vira a versão seguinte. Mande só os campos que mudam: os que você não mandar ficam como estão. Listas (efeitos, passos, níveis…) vão inteiras, como devem ficar. Use ver_item_da_ficha antes para ver como ele está.',
};

// Ferramentas que ganham `editar` (a Tier List não é um item da ficha).
export const FERRAMENTAS_EDITAVEIS = ['propor_habilidade', 'propor_magia', 'propor_item', 'propor_combo', 'propor_follow_up'];

export function comEditar(declaracao) {
    if (!declaracao || !FERRAMENTAS_EDITAVEIS.includes(declaracao.name)) return declaracao;
    const parametros = declaracao.parameters || { type: 'OBJECT', properties: {} };
    return { ...declaracao, parameters: { ...parametros, properties: { ...(parametros.properties || {}), editar: EDITAR_SCHEMA } } };
}

// Estado de uso em jogo: uma edição nunca mexe, e a cópia local dele vence quando a edição chega da mesa (core/utils.js).
export const CHAVES_DE_ESTADO = CHAVES_DE_ESTADO_ITEM;
// Nunca mudam por edição: identidade, marcas de sincronização, estado em jogo e o que só o Mestre configura na ficha
// (imagem, arma vinculada, acesso de Raça) — o normalizador das propostas preenche esses com padrões.
export const CHAVES_INTOCAVEIS = new Set([
    'id', 'concedidoEm', 'editadoEm', ...CHAVES_DE_ESTADO, 'imagemUrl', 'armaVinculada', 'racasAcesso', 'racaExcecao',
]);
// Argumentos da ferramenta que não são campos do item.
const ARGUMENTOS_DE_CONTROLE = new Set(['alvo', 'substitui', 'editar']);
const MAX_CHAVES = 60;
const PARES_DE_DADOS = [['dadosQtd', 'dadosFaces'], ['dadosExtraQtd', 'dadosExtraFaces']];

const normalizar = (s) => String(s ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const comoLista = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(x => x && typeof x === 'object');

// Comparação que ignora ordem de chaves e vazios (o Firebase apaga null, [] e {}).
function limparVazios(v) {
    if (v === null || v === undefined) return undefined;
    if (Array.isArray(v)) return v.length ? v.map(x => limparVazios(x) ?? null) : undefined;
    if (typeof v !== 'object') return v;
    const saida = {};
    Object.keys(v).sort().forEach((k) => { const x = limparVazios(v[k]); if (x !== undefined) saida[k] = x; });
    return Object.keys(saida).length ? saida : undefined;
}
const igual = (a, b) => JSON.stringify(limparVazios(a)) === JSON.stringify(limparVazios(b));

// O item da lista `campo` pelo id; senão pelo nome exato; senão por um parcial único. null se não achar (ou se for ambíguo).
export function acharItemParaEditar(ficha, campo, referencia) {
    const lista = comoLista(ficha && ficha[campo]).filter(i => i.id !== undefined && i.id !== null);
    const ref = String(referencia ?? '').trim();
    if (!ref) return null;
    const porId = lista.find(i => String(i.id) === ref);
    if (porId) return porId;
    const alvo = normalizar(ref);
    const exatos = lista.filter(i => normalizar(i.nome) === alvo);
    if (exatos.length === 1) return exatos[0];
    if (exatos.length > 1) return null;
    const parciais = lista.filter(i => normalizar(i.nome).includes(alvo));
    return parciais.length === 1 ? parciais[0] : null;
}

// Blocos em que a Sexta só conhece uma parte dos campos: o que ela manda entra POR CIMA do bloco atual, senão o que ela não enxerga
// (barreira invertida, empurrão, teste de um estado…) sumiria calado. null num campo tira só ele.
const BLOCOS_MESCLADOS = ['direto', 'expansao', 'dominioSimples'];
const ehBloco = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
function mesclarBloco(atual, novo) {
    if (!ehBloco(atual) || !ehBloco(novo)) return novo;
    const saida = { ...atual, ...novo };
    if (ehBloco(novo.efeitosInimigos)) saida.efeitosInimigos = mesclarBloco(atual.efeitosInimigos, novo.efeitosInimigos);
    if (ehBloco(novo.dano)) saida.dano = mesclarBloco(atual.dano, novo.dano);
    if (Array.isArray(novo.estados)) {
        const antes = comoLista(atual.estados);
        saida.estados = novo.estados.map(e => ({ ...(ehBloco(e) ? antes.find(x => x.id === e.id) : null), ...e }));
    }
    return saida;
}

function mesclarBlocos(base, enviados) {
    const dados = { ...base, ...enviados };
    BLOCOS_MESCLADOS.forEach((k) => { if (enviados[k] !== undefined) dados[k] = mesclarBloco(base[k], enviados[k]); });
    return dados;
}

// A Sexta pediu para TIRAR o campo? Só um vazio explícito vale: um valor que o normalizador recusou ("muito", {turnos: 4}) nunca apaga
// o que já estava no item.
function pediuParaTirar(k, v) {
    if (v === null || v === false || (Array.isArray(v) && v.length === 0)) return true;
    if (typeof v === 'string' || typeof v === 'number') return ['', '0'].includes(String(v).trim()) || (k === 'uso' && v === 'ligar');
    return ehBloco(v) && (v.ativo === false || (k === 'nasceDe' && v.nome === ''));
}
// Mudar um destes pode deixar outros sem sentido (Forma não tem "Como se usa"): os que o normalizador tira saem junto.
const CAMPOS_QUE_ARRASTAM = ['categoria', 'tipo', 'uso'];

// O bloco do cartão com null em tudo que ele tirou do original, na mesma profundidade em que mesclarBloco desce (senão a parte tirada
// voltaria do original no ajuste seguinte).
function marcarTirados(original, atual) {
    if (!ehBloco(original) || !ehBloco(atual)) return atual;
    const saida = { ...atual };
    Object.keys(original).forEach((c) => { if (saida[c] === undefined) saida[c] = null; });
    ['dano', 'efeitosInimigos'].forEach((c) => { if (ehBloco(atual[c])) saida[c] = marcarTirados(original[c], atual[c]); });
    if (Array.isArray(atual.estados)) {
        const antes = comoLista(original.estados);
        saida.estados = atual.estados.map(e => marcarTirados(antes.find(x => x.id === e?.id), e));
    }
    return saida;
}

// Um cartão de edição ainda aberto, como se a Sexta mandasse tudo de novo contra o item da ficha: os valores do cartão, null no que ele
// tira (o campo inteiro ou uma parte de um bloco) e, por cima, o ajuste de agora.
export function enviosDoCartao(original, cartao, ajuste) {
    const doCartao = {};
    (cartao.edicao.chaves || []).forEach((k) => {
        const v = cartao.objeto ? cartao.objeto[k] : undefined;
        doCartao[k] = v === undefined ? null : (BLOCOS_MESCLADOS.includes(k) ? marcarTirados(original[k], v) : v);
    });
    return mesclarBlocos(doCartao, ajuste);
}

// O que a ferramenta mandou (sem os argumentos de controle) por cima do item existente: é isto que vai para o normalizador.
export function dadosParaEditar(existente, args) {
    const enviados = {};
    Object.keys(args || {}).forEach((k) => { if (!ARGUMENTOS_DE_CONTROLE.has(k) && args[k] !== undefined) enviados[k] = args[k]; });
    const base = {};
    Object.keys(existente || {}).forEach((k) => { if (!CHAVES_INTOCAVEIS.has(k)) base[k] = existente[k]; });
    return { dados: mesclarBlocos(base, enviados), enviados: Object.keys(enviados), valores: enviados };
}

function escolher(obj, chaves) {
    const saida = {};
    chaves.forEach((k) => { if (obj && obj[k] !== undefined) saida[k] = obj[k]; });
    return saida;
}

// Existente + versão normalizada → { chaves, antes, depois, final }. Uma chave só muda se o valor ficou diferente E foi a
// Sexta-Feira que a mudou: mandou o campo, ou o campo saiu diferente por causa do que ela mandou (`semEnvio` = o mesmo
// item normalizado SEM o que ela mandou; `valores` = o que ela mandou, de dadosParaEditar). Padrões que o normalizador impõe (desligado, sem imagem…) nunca entram.
export function montarEdicao(existente, normalizado, enviados = [], semEnvio = null, valores = {}) {
    const mandou = new Set(enviados);
    const causadaPeloEnvio = (k) => mandou.has(k) || (semEnvio ? !igual(semEnvio[k], normalizado[k]) : existente?.[k] !== undefined);
    const mudadas = Object.keys(normalizado || {})
        .filter(k => !CHAVES_INTOCAVEIS.has(k))
        .filter(k => !igual(existente?.[k], normalizado[k]))
        .filter(causadaPeloEnvio);
    // Voltar ao padrão ("uso: ligar", requisitos: []): o normalizador deixa de escrever a chave, e ela sai do item.
    // Os efeitos do uso direto ficam guardados quando só o uso muda, como no formulário do Grimório.
    const arrasta = CAMPOS_QUE_ARRASTAM.some(k => mandou.has(k)) || enviados.some(k => pediuParaTirar(k, valores[k]));
    Object.keys(semEnvio || {}).forEach((k) => {
        if (mandou.has(k) ? !pediuParaTirar(k, valores[k]) : (k === 'direto' || !arrasta)) return;
        if (!CHAVES_INTOCAVEIS.has(k) && semEnvio[k] !== undefined && normalizado?.[k] === undefined && !igual(existente?.[k], undefined)) mudadas.push(k);
    });
    // Dados andam em par (quantidade + faces): o antes → depois fica "4d8 → 6d8", não meio dado.
    PARES_DE_DADOS.forEach(([q, f]) => {
        if ((mudadas.includes(q) || mudadas.includes(f)) && normalizado[q] !== undefined && normalizado[f] !== undefined) {
            if (!mudadas.includes(q)) mudadas.push(q);
            if (!mudadas.includes(f)) mudadas.push(f);
        }
    });
    const chaves = mudadas.slice(0, MAX_CHAVES);
    const antes = escolher(existente, chaves);
    const depois = escolher(normalizado, chaves);
    return { chaves, antes, depois, final: aplicarMudancas(existente, depois, chaves) };
}

// Grava `valores[k]` por cima de `atual` para cada chave (valor ausente = apaga o campo). Chaves intocáveis nunca mudam.
export function aplicarMudancas(atual, valores, chaves) {
    const saida = { ...(atual || {}) };
    (Array.isArray(chaves) ? chaves : []).forEach((k) => {
        if (typeof k !== 'string' || CHAVES_INTOCAVEIS.has(k)) return;
        if (!valores || valores[k] === undefined) delete saida[k];
        else saida[k] = valores[k];
    });
    return saida;
}

// Lista legível do que muda (para o cartão, o pedido e o rascunho).
export function linhasDaEdicao(edicao) {
    if (!edicao) return [];
    // 🧩 E as habilidades de dentro do Poder que entram, mudam ou saem (core/edicaoFilhas.js).
    return [...diferencasProposta(edicao.antes || {}, edicao.depois || {}), ...linhasDasFilhas(edicao.filhas)];
}

// Chaves vindas de fora (um pedido no banco): só strings conhecidas do objeto validado, sem as intocáveis.
// As que só existem no `item` da ficha também valem: é assim que o pedido TIRA um campo (o Mestre vê "antes → —").
export function chavesSeguras(chaves, objetoValidado, item = null) {
    const permitidas = new Set([...Object.keys(objetoValidado || {}), ...Object.keys(item || {})]);
    return [...new Set((Array.isArray(chaves) ? chaves : []).filter(k => typeof k === 'string' && permitidas.has(k) && !CHAVES_INTOCAVEIS.has(k)))].slice(0, MAX_CHAVES);
}

// Escolhe só estas chaves de um objeto (ausentes ficam de fora).
export function escolherChaves(obj, chaves) { return escolher(obj, Array.isArray(chaves) ? chaves : []); }

// Resumo de um item da ficha para a Sexta-Feira ver antes de editar (sem o estado de uso em jogo).
export function itemParaVer(item) {
    if (!item || typeof item !== 'object') return null;
    const saida = {};
    Object.keys(item).forEach((k) => { if (!CHAVES_INTOCAVEIS.has(k) || k === 'id') saida[k] = item[k]; });
    return saida;
}
