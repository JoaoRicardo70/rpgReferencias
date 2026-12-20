// ==========================================
// 🛠️ DESTAQUE DA SEXTA-FEIRA — lógica pura.
//
// Quando a Sexta-Feira monta uma criação na ficha de quem está usando, o app vai sozinho até onde ela ficou e o item
// novo pisca por alguns segundos. Aqui: para qual aba ir e se um item é o destacado.
// ==========================================

export const DURACAO_DESTAQUE = 8000; // ms

// Aba do app (e página da Ficha, quando for o caso) onde cada campo da ficha aparece.
//   poderes           → Grimório, página 🗡️ Poderes
//   ataquesElementais → Grimório, página 🌊 Elementos
//   inventario        → Ficha Definitiva, página 5 (Relicário/Arsenal)
//   combos, followUps → Ficha Definitiva, página 8 (Combate), capítulo 🥋 Combos
export function destinoDoDestaque(campo) {
    if (campo === 'poderes') return { aba: 'aba-grimorio', paginaGrimorio: 1 };
    if (campo === 'ataquesElementais') return { aba: 'aba-grimorio', paginaGrimorio: 2 };
    if (campo === 'inventario') return { aba: 'aba-Ficha Def', paginaFicha: 5 };
    if (campo === 'combos' || campo === 'followUps') return { aba: 'aba-Ficha Def', paginaFicha: 8, capituloFicha: 'combos' };
    return null;
}

// O destaque ainda vale para este item?
export function ehDestaque(destaque, campo, id, agora = Date.now()) {
    if (!destaque || destaque.campo !== campo || id === undefined || id === null) return false;
    if (String(destaque.id) !== String(id)) return false;
    return !(Number(destaque.em) > 0 && agora - Number(destaque.em) > DURACAO_DESTAQUE);
}

// Ref callback estável: leva o item destacado para o meio da tela.
export function rolarAteODestaque(el) {
    if (!el || typeof el.scrollIntoView !== 'function') return;
    try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(); }
}
