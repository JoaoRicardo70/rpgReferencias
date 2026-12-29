// ==========================================
// 🔋 ENERGIAS DO GOLPE — lógica pura.
// As energias que entram no golpe desta ficha AGORA: Habilidades ligadas e Técnicas equipadas com custo, e a arma com energia. São as mesmas
// regras de core/engine.js > calcularDano (como Poder e Elemental inato usam Mana, Aura e Chakra juntas; o custo escolhido acima do mínimo
// sai da energia da fonte). Acerto e Dano leem daqui, para a condição `golpe_energia:<energia>` valer igual nos dois.
// ==========================================
import { fontesDoGolpe } from './fontesDoGolpe.js';
import { energiaDaTecnica } from './energiaTecnica.js';

export const ENERGIAS_DO_GOLPE = ['mana', 'aura', 'chakra', 'corpo'];
const TRES_ENERGIAS = ['mana', 'aura', 'chakra'];

const lista = (v) => (Array.isArray(v) ? v : []);
const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const minusculo = (v) => String(v || '').toLowerCase().trim();
const ehElemental = (vertente) => minusculo(vertente).includes('elemental');

// Elementos que a ficha tem de nascença (Poder/Infinity/Singularidade/Habilidade ligada de vertente elemental): Técnicas deles não gastam energia.
export function elementosInatosDaFicha(ficha) {
    const h = (ficha && ficha.hierarquia) || {};
    return [
        ...lista(ficha && ficha.poderes).filter(p => p && p.ativa && ehElemental(p.vertente) && p.elemento).map(p => minusculo(p.elemento)),
        ...(h.poder && ehElemental(h.poderVertente) && h.poderElemento ? [minusculo(h.poderElemento)] : []),
        ...(h.infinity && ehElemental(h.infinityVertente) && h.infinityElemento ? [minusculo(h.infinityElemento)] : []),
        ...(['0', '1', '2', '3'].includes(String(h.singularidade ?? '')) && ehElemental(h.singularidadeVertente) && h.singularidadeElemento ? [minusculo(h.singularidadeElemento)] : []),
    ];
}

export function energiasDeclaradas(ficha) {
    if (!ficha || typeof ficha !== 'object') return [];
    const energias = new Set();
    const juntar = (fonte, min, max, inata, energiaFonte) => {
        const comoPoder = !!fonte.comoPoder && !fonte.semComoPoder && !!(ficha.combate && ficha.combate.conjuraComoPoder) && Math.max(min, max) > 0;
        const pagaAcima = !comoPoder && max > min && Math.min(max, num(fonte.percCusto)) > min;
        if (comoPoder || (inata && min > 0)) TRES_ENERGIAS.forEach(e => energias.add(e));
        if ((!comoPoder && !inata && min > 0) || pagaAcima) energias.add(energiaFonte || fonte.energiaCombustao || 'mana');
    };
    const fontes = fontesDoGolpe(ficha);
    fontes.poderes.forEach(p => juntar(p, num(p.custoPercentual), num(p.custoPercentualMax), ehElemental(p.vertente)));
    const inatos = elementosInatosDaFicha(ficha);
    // 🎚️ O Domínio do elemento só barateia o que é drenado: a energia continua no golpe (o Poder conta o Custo cheio, core/engine.js),
    // então ela continua declarada aqui — Acerto e Dano batem.
    fontes.tecnicas.forEach(m => juntar(m, num(m.custoValor), num(m.custoValorMax), inatos.includes(minusculo(m.elemento || 'Neutro')), energiaDaTecnica(ficha, m)));
    const cfg = ficha.ataqueConfig || {};
    if (num(cfg.armaPercEnergia) > 0 && lista(ficha.inventario).some(i => i && i.equipado && i.tipo === 'arma')) energias.add(cfg.armaEnergiaCombustao || 'mana');
    return [...energias];
}
