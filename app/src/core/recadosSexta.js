// ==========================================
// 📨 RECADOS DA SEXTA-FEIRA — lógica pura. A Sexta (ou a BB) entrega um recado de quem pediu para outra pessoa da mesa.
//
//   mesas/{mesaId}/sextaFeira/recados/{destino}/{push} = { de, para, texto, persona, em }
//
// O app de quem recebe escuta o próprio nó (hooks/useSextaFeiraMesa.js): mostra um contador no botão da Sexta, avisa
// com notificação (core/notificacoes.js) e, quando a conversa abre, o recado entra no chat (components/ia/AIFormContext.jsx)
// e sai do banco.
// ==========================================

export const LIMITE_RECADO = 400;
export const MAX_RECADOS_ESPERANDO = 20;
const LIMITE_NOME = 60;

const texto = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const lista = (v) => (Array.isArray(v) ? v.map((x, i) => [String(i), x]) : (v && typeof v === 'object' ? Object.entries(v) : []));

// Um recado limpo, ou null se faltar quem mandou ou o texto.
export function normalizarRecado(bruto, id = '') {
    if (!bruto || typeof bruto !== 'object') return null;
    const de = texto(bruto.de, LIMITE_NOME);
    const corpo = texto(bruto.texto, LIMITE_RECADO);
    if (!de || !corpo) return null;
    return {
        ...(id ? { id: String(id) } : {}),
        de,
        para: texto(bruto.para, LIMITE_NOME),
        texto: corpo,
        persona: bruto.persona === 'bb' ? 'bb' : 'sexta',
        em: Number.isFinite(Number(bruto.em)) ? Number(bruto.em) : 0,
    };
}

// O nó do banco ({ push: recado }) → lista em ordem de chegada, no máximo MAX_RECADOS_ESPERANDO (os mais novos).
export function listaDeRecados(valor) {
    return lista(valor)
        .map(([id, r]) => normalizarRecado(r, id))
        .filter(Boolean)
        .sort((a, b) => a.em - b.em)
        .slice(-MAX_RECADOS_ESPERANDO);
}

// A mensagem que entra no chat de quem recebe.
export function mensagemDoRecado(r, nomePersona = 'Sexta-Feira') {
    return { role: 'ai', tipo: 'recado', persona: r.persona, recadoId: r.id, texto: `📨 Recado de ${r.de} (entregue pela ${nomePersona}):\n\n${r.texto}` };
}

// Os recados que ainda não estão na conversa (pelo id).
export function recadosNovos(recados, historico) {
    const ja = new Set((Array.isArray(historico) ? historico : []).map(m => m && m.recadoId).filter(Boolean));
    return (Array.isArray(recados) ? recados : []).filter(r => r && r.id && !ja.has(r.id));
}

// ↻ "Tentar de novo" corta a conversa depois do último pedido; os recados que chegaram nesse meio ficam (já saíram do banco).
export function recadosDepois(historico, indice) {
    if (!Array.isArray(historico)) return [];
    return historico.slice(indice + 1).filter(m => m && m.tipo === 'recado');
}
