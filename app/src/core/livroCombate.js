// ==========================================
// 📖 LIVRO DE COMBATE (Mapa) — lógica pura da página da esquerda: energias da ficha em %, o estado do Acerto
// e a numeração dos capítulos. Os números vêm das MESMAS contas das barras do Mapa (MapaCombate.jsx > molduras):
// teto exibido com o Multiplicador de Força e a escala de notação, para o % bater com o que a ficha mostra.
// ==========================================
import { calcularFatorMultiplicadorForca } from './poder.js';
import { getVitalMax, getVitalMaxEstavel, calcVitalScale, calcularBarrasVida, FATOR_EXIBICAO_VITAIS } from './vitals.js';

export const ENERGIAS_DO_LIVRO = [
    { key: 'vida', rotulo: 'Vida', sigla: 'PV' },
    { key: 'mana', rotulo: 'Mana', sigla: 'MP' },
    { key: 'aura', rotulo: 'Aura', sigla: 'AU' },
    { key: 'chakra', rotulo: 'Chakra', sigla: 'CK' },
    { key: 'corpo', rotulo: 'Corpo', sigla: 'CO' },
];

const ROMANOS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
export const numeroRomano = (i) => ROMANOS[i] || String(i + 1);

const limitar = (n) => Math.max(0, Math.min(100, n));

function porcentagem(ficha, key) {
    const v = ficha && ficha[key];
    if (!v || typeof v !== 'object') return null;
    try {
        const fator = calcularFatorMultiplicadorForca(ficha, key) || 1;
        if (key === 'vida') {
            const info = calcularBarrasVida(getVitalMax('vida', ficha) * fator, 'vida', v.atual, getVitalMaxEstavel('vida', ficha) * fator);
            return info && info.totalMax > 0 ? limitar((info.atual / info.totalMax) * 100) : null;
        }
        const maximo = calcVitalScale(getVitalMax(key, ficha) * fator, key, getVitalMaxEstavel(key, ficha) * fator).mxDisplay / FATOR_EXIBICAO_VITAIS;
        if (!(maximo > 0)) return null;
        return limitar(((parseFloat(v.atual) || 0) / FATOR_EXIBICAO_VITAIS / maximo) * 100);
    } catch (e) {
        return null;
    }
}

// [{ key, rotulo, sigla, pct }] das energias que a ficha tem (pct inteiro, 0–100). Corpo só se tiver máximo.
// `pctVidaFalsa`: a Vida que uma ilusão mostra a quem está enganado (core/ilusoes.js > vidaFalsaPara), como nas molduras do Mapa.
export function energiasDoLivro(ficha, { pctVidaFalsa = null } = {}) {
    if (!ficha) return [];
    const falsa = pctVidaFalsa !== null && pctVidaFalsa !== undefined && Number.isFinite(Number(pctVidaFalsa)) ? limitar(Number(pctVidaFalsa)) : null;
    return ENERGIAS_DO_LIVRO
        .map(e => ({ ...e, pct: e.key === 'vida' && falsa !== null && ficha.vida ? falsa : porcentagem(ficha, e.key) }))
        .filter(e => e.pct !== null && Number.isFinite(e.pct))
        .map(e => ({ ...e, pct: Math.round(e.pct) }));
}

// Estado do Acerto para o dano: 'liberado' (acertou), 'ignorado' (trava de Acerto ignorada) ou 'aguardando'.
export function estadoDoAcerto({ podeRolarDano, ignorarTravaAcerto } = {}) {
    if (podeRolarDano) return { id: 'liberado', texto: 'Acerto confirmado: pode rolar o dano' };
    if (ignorarTravaAcerto) return { id: 'ignorado', texto: 'Trava de Acerto ignorada (Saving Throw ou Área)' };
    return { id: 'aguardando', texto: 'Role o Acerto antes do dano (aba Acerto)' };
}

// Próximo/anterior capítulo, dando a volta (setas ← → no Livro).
export function capituloVizinho(ids, atual, passo) {
    const lista = Array.isArray(ids) ? ids : [];
    if (!lista.length) return atual;
    const i = lista.indexOf(atual);
    const base = i < 0 ? 0 : i;
    return lista[(base + passo + lista.length) % lista.length];
}
