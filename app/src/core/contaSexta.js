// 🧮 "quanto é 250 x 3?", "15% de 8000", "(20+5)*4": conta simples, sem eval. Lógica pura.
const NUMERO = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?|^\d+(?:[.,]\d+)?/;
function ler(texto) {
    let resto = texto;
    const passo = () => { resto = resto.replace(/^\s+/, ''); };
    const come = (c) => { passo(); if (!resto.startsWith(c)) return false; resto = resto.slice(c.length); return true; };
    const atomo = () => {
        if (come('-')) return -potencia();
        if (come('(')) { const v = soma(); if (!come(')')) throw new Error('parêntese'); return v; }
        passo();
        const m = NUMERO.exec(resto);
        if (!m) throw new Error('número');
        resto = resto.slice(m[0].length);
        const v = Number(m[0].includes(',') || /^\d{1,3}(?:\.\d{3})+$/.test(m[0]) ? m[0].replace(/\./g, '').replace(',', '.') : m[0]);
        return come('%') ? v / 100 : v;
    };
    const potencia = () => { const b = atomo(); return come('^') ? b ** potencia() : b; };
    const produto = () => { let v = potencia(); for (;;) { if (come('*')) v *= potencia(); else if (come('/')) v /= potencia(); else return v; } };
    const soma = () => { let v = produto(); for (;;) { if (come('+')) v += produto(); else if (come('-')) v -= produto(); else return v; } };
    const v = soma();
    passo();
    if (resto) throw new Error('sobrou');
    return v;
}

const porZero = (t) => /\/\s*\(?\s*0+(?:[.,]0+)?(?![\d.,])/.test(t);
// → { conta, valor } (valor null = divisão por zero) ou null (não é conta).
export function lerConta(original) {
    let t = String(original || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[?!=]+\s*$/, '').trim();
    t = t.replace(/^(?:sexta(?:[ -]?feira)?|bb(?:-?chan)?)[,\s]+/, '').replace(/^(?:me )?(?:diz |fala )?(?:quantos? (?:e|eh|da|sao|fica)|calcul[ae]r?|faz a conta|resultado de)[:\s]+/, '');
    t = t.replace(/\b(?:multiplicado por|vezes)\b/g, '*').replace(/\b(?:dividido (?:por|para)|sobre)\b/g, '/').replace(/\bmais\b/g, '+').replace(/\bmenos\b/g, '-')
        .replace(/(\d|\))\s*[x×]\s*(?=[\d(-])/g, '$1*').replace(/÷/g, '/').replace(/%\s*d[eo]s?\s+(?=[\d(])/g, '%*').trim();
    if (!t || t.length > 80 || !/^[\d\s.,()+\-*/^%]+$/.test(t) || !/[\d)%]\s*[+\-*/^]\s*[\d(-]/.test(t)) return null;
    if (/^[\d.,]+\s*[-/]\s*[\d.,]+$/.test(t) && !/\d\s+[-/]\s+\d|\/\s*0+$|quant|calcul|conta|resultado|menos|divid|sobre/i.test(String(original))) return null; // "3-4", "10/13": intervalo ou atual/máximo
    if (/[+-]\s*[\d.,]+\s*%(?!\s*\*)/.test(t)) return null; // "100 + 10%" cada um entende de um jeito
    if (/^\s*(?:0?[1-9]|[12]\d|3[01])\s*\/\s*(?:0?[1-9]|1[0-2])(?:\s*\/\s*\d{2,4})?\s*[?!.]*\s*$/.test(String(original))) return null; // "25/12" é data
    try {
        const v = ler(t);
        if (!Number.isFinite(v) && !porZero(t)) return null; // 2^10000, raiz de negativo
        return { conta: t.replace(/%\s*\*/g, '% de ').replace(/\s*([*/+-])\s*/g, (_, o) => ` ${{ '*': '×', '/': '÷' }[o] || o} `).trim(), valor: Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : null };
    } catch (e) { return null; }
}
