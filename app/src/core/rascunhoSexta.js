// ==========================================
// ✍️ RASCUNHO DA SEXTA-FEIRA — lógica pura.
//
// Quando a Sexta-Feira propõe um poder, uma Técnica Elemental ou um item para a ficha de QUEM ESTÁ USANDO, o app abre
// onde aquilo vai ficar e mostra um rascunho sendo escrito ali, linha por linha, enquanto ela ainda responde. Nada é
// gravado: o rascunho some quando o cartão da conversa é montado, enviado, descartado ou trocado por uma versão nova
// (que reescreve o rascunho). Aqui: o que o rascunho mostra e quanto dele já foi "digitado".
// ==========================================
import { CAMPO_FICHA_POR_TIPO, resumirProposta, descreverExtrasProposta } from './sextaFeiraCriacao.js';
import { linhasDaEdicao } from './edicaoSexta.js';

export const TIPOS_RASCUNHO = ['poder', 'magia', 'item', 'combo', 'followup'];
export const MS_POR_CARACTERE = 18;     // ~55 caracteres por segundo
export const PAUSA_ENTRE_LINHAS = 120;  // ms
export const DURACAO_MAX_ESCRITA = 4500; // textos longos digitam mais rápido para caber nisto
// Abrir a categoria/capítulo do rascunho só logo depois de ele aparecer (voltar à página dias depois não muda nada).
export const JANELA_NAVEGACAO_RASCUNHO = 10000;
// ✅ Um clique em Aprovar/Descartar no rascunho vale por este tempo: sem conversa aberta para executar, é esquecido
// (nunca grava muito depois do clique) e os botões voltam.
export const VALIDADE_ACAO_RASCUNHO_MS = 12000;
const LIMITE_LINHAS = 14;
const LIMITE_TEXTO = 220;

export function campoDoRascunho(tipo) {
    return TIPOS_RASCUNHO.includes(tipo) ? CAMPO_FICHA_POR_TIPO[tipo] : null;
}

// Proposta → rascunho da store, ou null (tipo sem lugar na ficha).
// ✏️ Edição (core/edicaoSexta.js): o rascunho mostra só o que muda no item que já existe.
export function criarRascunho({ id, tipo, objeto, versao, edicao }, agora = Date.now()) {
    const campo = campoDoRascunho(tipo);
    if (!campo || !objeto || id === undefined || id === null) return null;
    return {
        id: String(id), tipo, campo, objeto, versao: Number(versao) > 1 ? Number(versao) : 1, em: agora,
        edicao: edicao ? { nome: String(edicao.nome || objeto.nome || ''), linhas: linhasDaEdicao(edicao) } : null,
    };
}

export function rascunhoRecente(rascunho, agora = Date.now()) {
    return !!(rascunho && Number(rascunho.em) > 0 && agora - Number(rascunho.em) <= JANELA_NAVEGACAO_RASCUNHO);
}

function cortar(texto) {
    const t = String(texto || '').replace(/\s+/g, ' ').trim();
    const letras = Array.from(t);
    return letras.length > LIMITE_TEXTO ? `${letras.slice(0, LIMITE_TEXTO - 1).join('')}…` : t;
}

// O que o rascunho mostra: [{ rotulo, texto }], na ordem em que é "escrito". Numa edição, só o que muda.
export function linhasDoRascunho(tipo, objeto, edicao = null) {
    if (edicao) {
        return [{ rotulo: 'Editando', texto: cortar(edicao.nome) || 'item' }, ...(edicao.linhas || []).map(t => ({ rotulo: '', texto: cortar(t) }))]
            .filter(l => l.texto).slice(0, LIMITE_LINHAS);
    }
    if (!objeto) return [];
    const linhas = [{ rotulo: 'Nome', texto: cortar(objeto.nome) || 'Sem nome' }];
    const resumo = resumirProposta(tipo, objeto, { extras: false });
    if (resumo) linhas.push({ rotulo: 'Tipo', texto: cortar(resumo) });
    if (objeto.descricao) linhas.push({ rotulo: 'Descrição', texto: cortar(objeto.descricao) });
    descreverExtrasProposta(objeto).forEach(t => linhas.push({ rotulo: '', texto: cortar(t) }));
    if (tipo === 'combo') {
        [objeto.iniciador, ...(Array.isArray(objeto.passos) ? objeto.passos : [])].forEach((g, i) => {
            if (g) linhas.push({ rotulo: i === 0 ? 'Início' : `Golpe ${i + 1}`, texto: cortar(g.nome) || '—' });
        });
    }
    if (tipo === 'followup') {
        (Array.isArray(objeto.niveis) ? objeto.niveis : []).forEach((n, i) => {
            if (n) linhas.push({ rotulo: `Nível ${i + 1}`, texto: cortar(n.descricao) || `${Number(n.combos) || 0} Combo(s) para liberar` });
        });
    }
    [...(objeto.efeitos || []).map(e => ({ e, passivo: false })), ...(objeto.efeitosPassivos || []).map(e => ({ e, passivo: true }))]
        .forEach(({ e, passivo }) => {
            if (!e) return;
            linhas.push({ rotulo: passivo ? '🛡️' : '⚡', texto: cortar(`${e.nome || 'Efeito'}: ${e.atributo} · ${e.propriedade} = ${e.valor}`) });
        });
    return linhas.filter(l => l.texto).slice(0, LIMITE_LINHAS);
}

// Velocidade da escrita: a normal, ou mais rápida quando o texto não caberia em DURACAO_MAX_ESCRITA.
export function msPorCaractere(linhas) {
    const lista = Array.isArray(linhas) ? linhas : [];
    const total = lista.reduce((s, l) => s + Array.from(String(l.texto || '')).length, 0);
    const disponivel = DURACAO_MAX_ESCRITA - PAUSA_ENTRE_LINHAS * Math.max(0, lista.length - 1);
    if (total <= 0) return MS_POR_CARACTERE;
    return Math.max(2, Math.min(MS_POR_CARACTERE, disponivel / total));
}

// Quanto já apareceu depois de `decorrido` ms: { linhas: [{ rotulo, texto, digitando }], completo }.
// A linha sendo escrita tem `digitando: true` (o cursor fica nela).
export function revelarRascunho(linhas, decorrido) {
    const lista = Array.isArray(linhas) ? linhas : [];
    const ms = msPorCaractere(lista);
    let resto = Math.max(0, Number(decorrido) || 0);
    const visiveis = [];
    for (let i = 0; i < lista.length; i++) {
        const letras = Array.from(String(lista[i].texto || ''));
        const quantas = Math.min(letras.length, Math.floor(resto / ms));
        if (quantas <= 0 && i > 0) break;
        const inteira = quantas >= letras.length;
        visiveis.push({ rotulo: lista[i].rotulo, texto: letras.slice(0, quantas).join(''), digitando: !inteira });
        if (!inteira) return { linhas: visiveis, completo: false };
        resto -= letras.length * ms + PAUSA_ENTRE_LINHAS;
        if (resto < 0 && i < lista.length - 1) {
            visiveis[visiveis.length - 1].digitando = true; // pausa antes da próxima linha: o cursor espera ali
            return { linhas: visiveis, completo: false };
        }
    }
    return { linhas: visiveis, completo: visiveis.length === lista.length };
}
