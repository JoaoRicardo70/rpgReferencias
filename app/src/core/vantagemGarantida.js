// ==========================================
// 🎲 VANTAGEM GARANTIDA — lógica pura. O efeito `vantagem_garantida` (propriedade base, escopo como a vantagem) dá N dados de
// vantagem que NENHUMA desvantagem cancela ("vantagem que não pode ser negada"). As outras vantagens e desvantagens se anulam
// entre si como sempre; o resultado nunca fica abaixo da garantida (ela não SOMA à vantagem comum da mesma fonte: é um piso),
// e desvantagem que sobrar não vale contra ela.
// ==========================================

// { vantagens, desvantagens } a passar para a rolagem (core/engine.js > rolarDadosComVantagem).
export function aplicarVantagemGarantida(vantagens, desvantagens, garantida) {
    const g = Math.max(0, Math.floor(Number(garantida) || 0));
    const v = Math.max(0, Number(vantagens) || 0);
    const d = Math.max(0, Number(desvantagens) || 0);
    if (g <= 0) return { vantagens: v, desvantagens: d };
    return { vantagens: Math.max(g, v - d), desvantagens: 0 };
}
