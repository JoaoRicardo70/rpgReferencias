// ==========================================
// 💚 Cura em % direta — lógica pura.
// Todo aumento de cura é uma PORCENTAGEM somada direto na cura: propriedade `cura_percentual` (no atributo vida), valor em %.
//   +50 = a cura vale +50% (x1,5) · +300 = x4 · +3100 = x32 · -50 = cura pela metade.
// As porcentagens de fontes diferentes SOMAM (+3100% e +50% = +3150%), e o total multiplica a cura: cura x (1 + soma/100).
// O formato antigo (`efetividade_cura`, um multiplicador escrito como fração: 0,5 = +50%, 31 = x32) continua valendo e é lido
// como a mesma porcentagem (31 → +3100%). Ao editar, importar ou entregar pacote ele vira `cura_percentual`.
// ==========================================

export const PROPRIEDADE_CURA_PCT = 'cura_percentual';
export const PROPRIEDADE_CURA_ANTIGA = 'efetividade_cura';
export const LIMITE_CURA_PCT = 1000000; // ±1.000.000% por efeito, no máximo (mesmo teto dos fatores de escala)

const minusculo = (v) => String(v == null ? '' : v).toLowerCase();
const arredondar = (n) => Math.round(n * 10000) / 10000;
const limitar = (n) => Math.min(LIMITE_CURA_PCT, Math.max(-LIMITE_CURA_PCT, n)); // o total nunca deixa a cura abaixo de 0 (fatorDaCuraPercentual)
const ESCALAS = ['escalaContador', 'escalaAliados', 'escalaMovimento']; // core/efeitos-resolver.js: fator somado ao valor, na mesma unidade

export const ehEfeitoDeCura = (e) => !!e && typeof e === 'object'
    && [PROPRIEDADE_CURA_PCT, PROPRIEDADE_CURA_ANTIGA].includes(minusculo(e.propriedade));

// % de cura de um efeito (ou null se ele não mexe na cura). O antigo é convertido (fração x 100).
export function percentualDeCura(e) {
    if (!ehEfeitoDeCura(e)) return null;
    const v = parseFloat(String(e.valor ?? '').replace(',', '.'));
    if (!Number.isFinite(v)) return 0;
    return limitar(arredondar(minusculo(e.propriedade) === PROPRIEDADE_CURA_ANTIGA ? v * 100 : v));
}

// O efeito antigo vira o novo (mesma cura final); qualquer outro fica como está (o mesmo objeto).
// Valor inválido fica como estava (quem valida decide). Escalas (contador, aliados, movimento) somam ao valor na mesma unidade,
// então o fator delas também vai x100.
export function converterEfeitoDeCura(e) {
    if (!e || typeof e !== 'object' || minusculo(e.propriedade) !== PROPRIEDADE_CURA_ANTIGA) return e;
    if (!Number.isFinite(parseFloat(String(e.valor ?? '').replace(',', '.')))) return e;
    const novo = { ...e, propriedade: PROPRIEDADE_CURA_PCT, valor: percentualDeCura(e) };
    ESCALAS.forEach((k) => {
        const esc = e[k];
        const f = esc && typeof esc === 'object' ? parseFloat(esc.fator) : NaN;
        if (Number.isFinite(f)) novo[k] = { ...esc, fator: limitar(arredondar(f * 100)) };
    });
    return novo;
}

// Lista convertida (a mesma lista se nada mudou).
export function converterListaDeCura(lista) {
    if (!Array.isArray(lista)) return lista;
    let mudou = false;
    const nova = lista.map((e) => { const c = converterEfeitoDeCura(e); if (c !== e) mudou = true; return c; });
    return mudou ? nova : lista;
}

// Fator que a soma das porcentagens dá na cura (nunca negativo): +3100 → 32.
export const fatorDaCuraPercentual = (somaPct) => Math.max(0, 1 + (Number(somaPct) || 0) / 100);

// "+3100% (x32)" · "-50% (x0,5)" · "+0%".
export function textoCuraPercentual(pct) {
    const n = Number(pct) || 0;
    const sinal = n < 0 ? '' : '+';
    const fator = arredondar(fatorDaCuraPercentual(n));
    return `${sinal}${arredondar(n).toLocaleString('pt-BR')}%${n !== 0 ? ` (x${fator.toLocaleString('pt-BR')})` : ''}`;
}
