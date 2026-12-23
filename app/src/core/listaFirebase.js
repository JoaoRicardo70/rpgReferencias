// ==========================================
// 📋 LISTAS GRAVADAS NO FIREBASE (array ou objeto indexado) — lógica pura e leve.
// O Firebase devolve um array salvo às vezes como objeto { 0: ..., 1: ... }: estas funções aceitam os dois.
// Moram aqui (core/sextaFeiraCriacao.js reexporta) para o carregamento inicial do app não puxar a Sexta inteira.
// ==========================================

// Põe `objeto` no fim da lista (sem os buracos que o Firebase deixa).
export function anexarNaLista(atual, objeto) {
    const base = Array.isArray(atual) ? atual : (atual && typeof atual === 'object' ? Object.values(atual) : []);
    return [...base.filter(Boolean), objeto];
}

// ↩️ Desfazer uma criação montada pela Sexta-Feira: tira da lista o item com esse id (o resto fica como está).
// `id` pode ser uma lista (um Poder e as habilidades que nasceram dele saem juntos).
export function removerDaLista(atual, id) {
    const base = Array.isArray(atual) ? atual : (atual && typeof atual === 'object' ? Object.values(atual) : []);
    const ids = new Set((Array.isArray(id) ? id : [id]).map(String));
    return base.filter(item => item && !ids.has(String(item.id)));
}
