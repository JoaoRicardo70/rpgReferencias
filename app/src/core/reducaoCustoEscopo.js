// ==========================================
// 💸 REDUÇÃO DE CUSTO COM ESCOPO — lógica pura.
// Um efeito com propriedade `reducaocusto` e `escopo` só barateia as técnicas daquele elemento, categoria de elementos ou
// polaridade ("custo das habilidades Yin em 1/4", "custo zero no Yin"). Sem escopo, a Redução de Custo vale para tudo da
// energia, como sempre (core/attributes.js > getBuffs soma em buffs.reducaoCusto; a com escopo vai para buffs.reducaoCustoEscopo).
// Quem drena a energia do golpe (core/engine.js > calcularDreno, core/custoPoder.js) soma as que combinam com o elemento dele.
// Os escopos são os mesmos da Redução de Dano (core/alvoDano.js), sem "Tipo de ataque" e "Tipo de Dano" (que não são de técnica).
// ==========================================
import { normalizarAlvoDano, rotuloAlvoDano, GRUPOS_ALVO_DANO } from './alvoDano.js';
import { golpeEhDoAlvo } from './reducaoDano.js';

export const PROPRIEDADE_REDUCAO_CUSTO = 'reducaocusto';
const FORA_DO_CUSTO = /(^|&)(tipo|dano):/; // também numa parte de um escopo combinado ("fogo&tipo:golpe")

// Escopo canônico ('' = todas as técnicas) ou null se não serve para custo.
export function normalizarEscopoDoCusto(valor) {
    const alvo = normalizarAlvoDano(valor);
    if (alvo === null) return null;
    return FORA_DO_CUSTO.test(alvo) ? null : alvo;
}

// Grupos para o seletor (Todas as técnicas fica por conta de quem usa).
export const GRUPOS_ALVO_CUSTO = GRUPOS_ALVO_DANO
    .map(g => ({ ...g, itens: g.itens.filter(i => !FORA_DO_CUSTO.test(i.id)) }))
    .filter(g => g.itens.length > 0);

// Soma das Reduções de Custo com escopo (buffs.reducaoCustoEscopo de getBuffs) que valem para a técnica `golpe` ({ elemento }).
// Técnica sem elemento (Neutro) não recebe nenhuma: quem tem escopo é de elemento.
export function reducaoCustoDoGolpe(buffs, golpe) {
    const lista = buffs && Array.isArray(buffs.reducaoCustoEscopo) ? buffs.reducaoCustoEscopo : [];
    const elemento = golpe && typeof golpe.elemento === 'string' ? golpe.elemento.trim() : '';
    if (!lista.length || !elemento || elemento.toLowerCase() === 'neutro') return 0;
    return lista.reduce((t, r) => {
        const v = parseFloat(r && r.valor);
        return Number.isFinite(v) && r.escopo && golpeEhDoAlvo(r.escopo, { elemento }) ? t + v : t;
    }, 0);
}

// " nas técnicas de Elemento Yin" ('' sem escopo ou fora da Redução de Custo).
export function textoEscopoDoCusto(e) {
    if (!e || String(e.propriedade || '').toLowerCase() !== PROPRIEDADE_REDUCAO_CUSTO || !e.escopo) return '';
    return ` nas técnicas de ${rotuloAlvoDano(e.escopo)}`;
}
