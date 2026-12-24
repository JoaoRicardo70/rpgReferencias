// ==========================================
// ☕ DESCANSO CURTO — lógica pura. Só para quem tem o efeito `descanso_curto` (propriedade BASE; o valor é a % do máximo que volta, ex.: 25):
// recupera essa parte da Vida e das 4 Energias fora da luta. Diferente de Descansar (core/vitals.js > descansarCompleto), não devolve usos,
// não zera recargas nem Fadiga e não encerra a cena.
// ==========================================
import { valoresDeEfeitos, montarContextoDeCombate } from './efeitosCondicionais.js';
import { calcularEficaciaCura } from './engine.js';
import { getTetoExibidoComFator } from './vitals.js';

export const ATRIBUTO_DESCANSO_CURTO = 'descanso_curto';
export const VITAIS_DO_DESCANSO_CURTO = ['vida', 'mana', 'aura', 'chakra', 'corpo'];

// % do máximo que volta (0 = não tem descanso curto). Vários efeitos somam, até 100.
export function percDescansoCurto(ficha) {
    if (!ficha) return 0;
    const soma = valoresDeEfeitos(ficha, ATRIBUTO_DESCANSO_CURTO, { contexto: montarContextoDeCombate(ficha) }).reduce((t, v) => t + (Number(v) || 0), 0);
    return Math.max(0, Math.min(100, soma));
}

// Por que não dá agora ('' = pode).
export function motivoSemDescansoCurto(ficha) {
    if (!(percDescansoCurto(ficha) > 0)) return 'Este personagem não tem Descanso curto.';
    if (Number(ficha.iniciativa) > 0) return 'Não dá para descansar no meio da luta.';
    if (!((Number(ficha.vida && ficha.vida.atual) || 0) > 0)) return 'Com a Vida em 0, só um descanso completo ou uma cura.';
    return '';
}

// Muta o rascunho. Devolve [{ key, ganho }] (escala gravada) do que mudou. Quem está acima do teto não perde nada.
export function descansarCurto(ficha) {
    if (motivoSemDescansoCurto(ficha)) return [];
    const perc = percDescansoCurto(ficha) / 100;
    const eficacia = Number(calcularEficaciaCura(ficha));
    const ganhos = [];
    VITAIS_DO_DESCANSO_CURTO.forEach((key) => {
        if (!ficha[key]) return;
        const teto = getTetoExibidoComFator(key, ficha);
        const atual = Number(ficha[key].atual) || 0;
        const ganho = teto * perc * (key === 'vida' && Number.isFinite(eficacia) ? eficacia : 1);
        const novo = Math.max(atual, Math.min(teto, atual + ganho));
        if (!(novo > atual)) return;
        ficha[key].atual = novo;
        ganhos.push({ key, ganho: novo - atual });
    });
    return ganhos;
}
