// ==========================================
// 🛠️ CARTÃO PROMETIDO — lógica pura.
//
// Às vezes o modelo ESCREVE que preparou um cartão ("dá uma olhada no cartão que acabei de disparar") sem ter chamado
// nenhuma ferramenta propor_*: aí nada aparece no chat nem no Grimório. Aqui o app reconhece esse caso para pedir a ela,
// uma vez, que crie de verdade e, se ainda assim nada sair, mostrar um aviso honesto. Pergunta ("dano ou suporte?") e
// recusa de propósito ("só o Mestre pode…") nunca viram insistência.
// ==========================================

const FALA_DE_CARTAO = /cart(?:[aã]o|[oõ]es)|rascunhos?/i;
// Limites de palavra que entendem acentos (o \b do JS não entende "á", "ã"…).
const ANTES = '(?:^|[^\\p{L}])';
const DEPOIS = '(?![\\p{L}])';
// Ela diz que JÁ fez: vale mesmo que termine perguntando ("Preparei o cartão! Quer ajustar algo?").
const FEITO_FORTE = new RegExp(`${ANTES}(?:prepar(?:ei|ado|ada|ados|adas)|criei|montei|gerei|fiz|dispar(?:ei|ado|ada)|lancei|mandei|enviei|acabei de)${DEPOIS}`, 'iu');
// Sinais mais fracos ("o cartão abaixo", "aqui está", "confira"): só sem pergunta no fim.
const FEITO_FRACO = new RegExp(`${ANTES}(?:abaixo|pront[oa]s?|aqui est[aá]|d[aá] uma olhada|confira|(?:est(?:[aá]|[aã]o)|foi|foram)\\s+(?:criad|montad|gerad|feit|preparad)[oa]s?)${DEPOIS}`, 'iu');
// "Não criei nenhum cartão", "ainda não está pronto": ela mesma diz que não fez.
const NEGACAO = new RegExp(`${ANTES}(?:n[aã]o|nenhum|ainda n[aã]o)\\s+(?:\\p{L}+\\s+){0,2}?(?:criei|preparei|montei|gerei|fiz|mandei|enviei|disparei|est[aá]\\s+pront|cart)`, 'iu');
// Erros que dizem para NÃO criar (permissão, já enviado, nada mudaria): não vale insistir.
const RECUSA = /s[oó] o mestre|jogadores s[oó]|j[aá] foi enviad|nada mudaria|sem permiss|n[aã]o tem permiss|n[aã]o est[aá] liberad|restrit|sem acesso|desligad/i;

// A resposta termina pedindo algo à pessoa (aí não criar estava certo).
export function terminaEmPergunta(resposta) {
    const t = String(resposta || '').replace(/[\s\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f*_~`]+$/gu, '');
    return /\?$/.test(t);
}

// A resposta fala de um cartão/rascunho como se ele já existisse.
export function prometeuCartao(resposta) {
    const t = String(resposta || '');
    if (!FALA_DE_CARTAO.test(t) || NEGACAO.test(t)) return false;
    return FEITO_FORTE.test(t) || (FEITO_FRACO.test(t) && !terminaEmPergunta(t));
}

export function ehRecusa(erro) {
    return RECUSA.test(String(erro || ''));
}

// Vale pedir de novo? Só quando nenhum cartão saiu, ela tinha as ferramentas de criação, escreveu como se o cartão
// existisse e nenhuma propor_* foi recusada de propósito.
export function precisaInsistir({ propostas = 0, resposta = '', temCriacao = true, errosCriacao = [] } = {}) {
    if (propostas > 0 || !temCriacao) return false;
    if ((Array.isArray(errosCriacao) ? errosCriacao : []).some(ehRecusa)) return false;
    return prometeuCartao(resposta);
}

// Ferramentas que a nova tentativa pode usar: as de criação e as que só leem (nada de Mapa, tela, memória ou clima).
export const LEITURA_NA_INSISTENCIA = ['consultar_ficha', 'ver_item_da_ficha', 'listar_personagens', 'poder_do_grupo', 'buscar_lore', 'buscar_arvore', 'ler_ficha_referencia', 'ler_aba'];
export function podeNaInsistencia(nome) {
    const n = String(nome || '');
    return n.startsWith('propor_') || LEITURA_NA_INSISTENCIA.includes(n);
}

// Ferramentas que mudam algo para valer: refazer a pergunta poderia repetir (abrir uma tela de novo não incomoda ninguém).
const MEXEM_NA_MESA = ['marcar_no_mapa', 'mandar_recado', 'memorizar_fato', 'mudar_clima', 'comandar_ficha', 'registrar_mecanica_faltando'];
export const mexeNaMesa = (nome) => MEXEM_NA_MESA.includes(String(nome || ''));

export function mensagemInsistir(errosCriacao = []) {
    const erros = [...new Set((Array.isArray(errosCriacao) ? errosCriacao : []).filter(Boolean))].slice(0, 3);
    return '[Aviso do app, não da pessoa] Sua resposta fala de um cartão, mas nenhum cartão foi criado: '
        + (erros.length ? `a ferramenta de criação devolveu erro (${erros.join(' | ')}). ` : 'nenhuma ferramenta propor_* foi chamada. ')
        + 'Se a criação já estava decidida, chame AGORA a propor_* certa com a criação completa (várias do mesmo tipo: propor_varias_*), corrigindo o que falhou. '
        + 'Se você precisa de uma resposta da pessoa antes, a ferramenta disse para não criar, ou o cartão já tinha sido criado numa resposta ANTERIOR (está no histórico), NÃO chame: diga isso em uma frase. '
        + 'Depois responda em uma frase curta, sem repetir a explicação.';
}

// Erro de uma propor_* (o que a ferramenta devolveu) → texto curto, sem as instruções que eram para o modelo.
export function textoDoErro(resultado) {
    if (!resultado || typeof resultado !== 'object') return '';
    return String(resultado.erro || '')
        .replace(/\s*(?:Use|Chame|Diga|diga|Pergunte|pergunte)\b[^.]*\.?/g, '')
        .replace(/\s+/g, ' ').trim().replace(/[:;,]$/, '').slice(0, 200);
}

// Aviso no fim da resposta quando, mesmo depois de insistir, nenhum cartão saiu.
export function avisoSemCartao(errosCriacao = []) {
    const erros = [...new Set((Array.isArray(errosCriacao) ? errosCriacao : []).filter(Boolean))].slice(0, 2);
    return erros.length
        ? `⚠️ O cartão não foi criado (${erros.join(' | ')}). Peça de novo ajustando o que falhou.`
        : '⚠️ Nenhum cartão foi criado nesta resposta: a criação só foi descrita. Peça de novo, por exemplo "crie o cartão".';
}
