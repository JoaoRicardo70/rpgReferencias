// ==========================================
// 🪨 ITEM QUE QUEBRA — lógica pura. item.durabilidade = { max, atual }: quanto dano DIRETO (no item, não em quem o usa) ele aguenta.
// Ao chegar a 0 o item quebra: sai de uso e não pode ser equipado até ser consertado. Sem o campo, o item nunca quebra.
// ==========================================
export const LIMITE_DURABILIDADE = 1e9;

export function normalizarDurabilidade(bruta) {
    if (!bruta || typeof bruta !== 'object') return null;
    const max = Math.floor(Number(bruta.max));
    if (!Number.isFinite(max) || max <= 0) return null;
    const teto = Math.min(LIMITE_DURABILIDADE, max);
    const lido = bruta.atual === undefined || bruta.atual === null || bruta.atual === '' ? teto : Math.floor(Number(bruta.atual));
    return { max: teto, atual: Number.isFinite(lido) ? Math.max(0, Math.min(teto, lido)) : teto };
}

export const itemQuebrado = (item) => { const d = normalizarDurabilidade(item && item.durabilidade); return !!d && d.atual <= 0; };

// Muta o item do rascunho. Devolve { quebrou, restam } (quebrou = foi este golpe que quebrou) ou null se ele não quebra / já estava quebrado.
export function danificarItem(item, dano) {
    const d = normalizarDurabilidade(item && item.durabilidade);
    const pontos = Math.floor(Number(dano) || 0);
    if (!d || d.atual <= 0 || !(pontos > 0)) return null;
    const atual = Math.max(0, d.atual - pontos);
    item.durabilidade = { max: d.max, atual };
    if (atual === 0) { item.equipado = false; item.formaAtivaId = null; item.configAtivaId = null; }
    return { quebrou: atual === 0, restam: atual };
}

export function consertarItem(item) {
    const d = normalizarDurabilidade(item && item.durabilidade);
    if (d) item.durabilidade = { max: d.max, atual: d.max };
    return !!d;
}
