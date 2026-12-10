// ==========================================
// 🗺️ Enquadramento do Mapa 2D: contas de quantos pixels cada casa deve ter. As casas têm 1px entre si e a grade 5px de borda.
// ==========================================
export const CELULA_MINIMA = 10; // com 10px o mapa inteiro ainda cabe na largura de um celular
export const CELULA_MAXIMA = 80;
export const CELULA_FOCO = 40;
const BORDA = 10;
const CHAVE = 'rpg_mapa_zoom';

const limitar = (n) => Math.min(CELULA_MAXIMA, Math.max(CELULA_MINIMA, n));
const celulaNoEspaco = (px, casas) => limitar(Math.floor((px - BORDA - (casas - 1)) / casas));

// Maior casa com que o mapa inteiro cabe na área. null se a área ainda não foi medida.
export function celulaParaCaber(area, casas) {
    if (!area || !(area.largura > 0) || !(area.altura > 0) || !(casas > 0)) return null;
    return celulaNoEspaco(Math.min(area.largura, area.altura), casas);
}

export function celulaParaLargura(area, casas) {
    if (!area || !(area.largura > 0) || !(casas > 0)) return null;
    // Desconta a barra de rolagem vertical que aparece quando o mapa fica mais alto que a janela.
    return celulaNoEspaco(area.largura - 16, casas);
}

// Um passo de zoom (20%). Nunca fica menor do que o mapa inteiro na tela: afastar mais só criaria espaço vazio.
export function proximaCelula(atual, direcao, cabe) {
    const base = Number(atual) > 0 ? Number(atual) : CELULA_FOCO;
    const novo = direcao > 0 ? Math.max(base + 2, Math.round(base * 1.2)) : Math.min(base - 2, Math.round(base / 1.2));
    return Math.min(CELULA_MAXIMA, Math.max(cabe || CELULA_MINIMA, novo));
}

export function lerZoomMapa() {
    try {
        const v = localStorage.getItem(CHAVE);
        if (v === 'ajustar' || v === 'largura') return v;
        const n = Number(v);
        return Number.isFinite(n) && n > 0 ? limitar(n) : 'ajustar';
    } catch (e) { return 'ajustar'; }
}

export function gravarZoomMapa(zoom) {
    try { localStorage.setItem(CHAVE, String(zoom)); } catch (e) { /* sem armazenamento: vale só nesta visita */ }
}
