// Rótulo curto de um alvo de Habilidade de Redução de Dano ("Todo dano", "Elemento Yin", "Fogo"), sem emojis:
// usado nas listas do Livro de Combate do Mapa. (A ficha mostra a versão com ícones, em FichaSubComponents.jsx.)
import { getAlvosReducao, limitarReducaoFixa } from './reducaoDano.js';
import { rotuloAlvoDano } from './alvoDano.js';

export const rotuloAlvoReducao = (alvo) => (alvo ? rotuloAlvoDano(alvo) : '');

// "30%", "−10 por golpe" ou "30% e −10 por golpe".
export function descreverValorReducao(r) {
    const pct = Number(r && r.percentual) || 0;
    const fixo = limitarReducaoFixa(r && r.fixo);
    if (fixo === 0) return `${pct}%`;
    return [pct !== 0 ? `${pct}%` : '', `−${fixo.toLocaleString('pt-BR')} por golpe`].filter(Boolean).join(' e ');
}

// "Fogo, Água" / "Todo dano"
export function descreverAlvosReducao(r) {
    return getAlvosReducao(r).map(rotuloAlvoReducao).join(', ');
}
