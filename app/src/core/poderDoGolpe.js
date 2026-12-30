// ==========================================
// 💢 PODER DO GOLPE — lógica pura. Efeito `poder_do_golpe` (propriedade BASE; o valor é a % que o Poder ganha SÓ no golpe): entra na Disputa
// de Poder do atacante (core/disputaPoder.js), que é o que aumenta o dano no app. Com as condições do golpe dá para dizer "técnicas de Aura
// +50%" (golpe_energia:aura) ou "o dobro no corpo a corpo" (100 com golpe_corpo_a_corpo). Vários efeitos somam.
// ==========================================
import { condicoesDaFicha } from './condicoes.js';
import { definicaoEstadoNovo } from './estadosNovos.js';
import { montarContextoDeCombate, valoresDeEfeitos } from './efeitosCondicionais.js';

export const ATRIBUTO_PODER_DO_GOLPE = 'poder_do_golpe';
export const LIMITE_PODER_DO_GOLPE = 10000; // % (até 101x)

// O que os estados do ATACANTE deixam do Poder do golpe (condição da mesa com `golpeFraco`, ex.: Circuito Elétrico nas magias). 1 = nada.
export function fatorDosEstadosNoGolpe(ficha, energias = []) {
    return condicoesDaFicha(ficha).reduce((fator, c) => {
        const g = (definicaoEstadoNovo(c.id) || {}).golpeFraco;
        if (!g || (g.energia && !energias.includes(g.energia))) return fator;
        return fator * Math.max(0, 1 - (g.pct * (Number(c.stacks) || 1) * (Number(c.forca) || 1)) / 100);
    }, 1);
}

// Fator que multiplica o Poder do atacante neste golpe (1 = nada muda). `golpe`: { vantagemLiquida?, energias?, alvo? }; sem alvo, as
// condições sobre ele não valem.
export function fatorPoderDoGolpe(ficha, golpe) {
    if (!ficha || !golpe) return 1;
    const contexto = montarContextoDeCombate(ficha, golpe.alvo || null, '', golpe);
    const total = valoresDeEfeitos(ficha, ATRIBUTO_PODER_DO_GOLPE, { contexto }).reduce((s, v) => s + v, 0);
    const estados = fatorDosEstadosNoGolpe(ficha, contexto.golpeEnergias || []);
    if (!Number.isFinite(total)) return estados;
    return estados * Math.max(0, 1 + Math.min(LIMITE_PODER_DO_GOLPE, total) / 100);
}
