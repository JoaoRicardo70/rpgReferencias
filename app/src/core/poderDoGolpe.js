// ==========================================
// 💢 PODER DO GOLPE — lógica pura. Efeito `poder_do_golpe` (propriedade BASE; o valor é a % que o Poder ganha SÓ no golpe): entra na Disputa
// de Poder do atacante (core/disputaPoder.js), que é o que aumenta o dano no app. Com as condições do golpe dá para dizer "técnicas de Aura
// +50%" (golpe_energia:aura) ou "o dobro no corpo a corpo" (100 com golpe_corpo_a_corpo). Vários efeitos somam.
// ==========================================
import { montarContextoDeCombate, valoresDeEfeitos } from './efeitosCondicionais.js';

export const ATRIBUTO_PODER_DO_GOLPE = 'poder_do_golpe';
export const LIMITE_PODER_DO_GOLPE = 10000; // % (até 101x)

// Fator que multiplica o Poder do atacante neste golpe (1 = nada muda). `golpe`: { vantagemLiquida?, energias?, alvo? }; sem alvo, as
// condições sobre ele não valem.
export function fatorPoderDoGolpe(ficha, golpe) {
    if (!ficha || !golpe) return 1;
    const contexto = montarContextoDeCombate(ficha, golpe.alvo || null, '', golpe);
    const total = valoresDeEfeitos(ficha, ATRIBUTO_PODER_DO_GOLPE, { contexto }).reduce((s, v) => s + v, 0);
    if (!Number.isFinite(total)) return 1;
    return Math.max(0, 1 + Math.min(LIMITE_PODER_DO_GOLPE, total) / 100);
}
