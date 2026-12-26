// ==========================================
// 🔀 CONTA DA FUSÃO PERFEITA — lógica pura, sem imports (core/estagios.js depende dela). O resto da Fusão mora em core/fusao.js.
// Cada efeito que veio de uma origem leva `origemFusao` (1 a 4). Na Fusão Perfeita, o multiplicador que aparece em duas ou mais
// origens vira um só, com o PRODUTO (x50 e x50 = x2500). Só multiplicam fatores acima de 1: penalidades e o resto ficam como estão.
// Se o produto não passa da soma (1,5 e 1,5), ficam somando: a Perfeita nunca vale menos que a Imperfeita.
// Efeito acrescentado à mão não tem a marca: vale igual nos dois estados.
// ==========================================
const MULTIPLICADORES = new Set(['mbase', 'mgeral', 'mformas', 'mabs', 'munico']);
const numero = (v) => { const t = String(v ?? '').trim().replace(',', '.'); return t === '' ? NaN : Number(t); };
const prop = (e) => String(e.propriedade || '').toLowerCase();
const cresceSozinho = (e) => !!(e.escalaContador || e.escalaAliados || e.escalaMovimento);
const multiplicaNaFusao = (e) => !!e && Number(e.origemFusao) >= 1 && MULTIPLICADORES.has(prop(e)) && Number.isFinite(numero(e.valor)) && !cresceSozinho(e);

// Dois multiplicadores são "iguais" quando só o nome e o valor mudam (mesmo atributo, grupo, condição...).
const FORA_DA_ASSINATURA = new Set(['nome', 'valor', 'bonus', 'fixo', 'propriedade', 'origemFusao']);
// Sem `quando` e 'sempre' são a mesma condição (core/efeitosCondicionais.js).
const semValor = (k, v) => v === undefined || (k === 'quando' && (v === null || v === '' || v === 'sempre'));
const assinatura = (e) => `${prop(e)}|${JSON.stringify(Object.keys(e).filter(k => !FORA_DA_ASSINATURA.has(k) && !semValor(k, e[k])).sort().map(k => [k, e[k]]))}`;

// Quanto os multiplicadores iguais de UMA origem valem juntos, pela regra de cada campo (core/poder.js e core/attributes.js).
function fatorDaOrigem(efeitos) {
    const ehUnico = prop(efeitos[0]) === 'munico';
    if (ehUnico) return efeitos.reduce((t, e) => t * numero(e.valor), 1);
    if (efeitos[0].atributo !== 'poder_direto') return efeitos.reduce((t, e) => t + numero(e.valor), 0);
    let fator = 0, bonus = 0; // Poder Direto: abaixo de 1 é bônus (0,5 = x1,5)
    efeitos.forEach(e => { const v = numero(e.valor); if (v < 1 || e.bonus) bonus += v; else fator += v; });
    return (fator || 1) + bonus;
}

function calcular(efeitos) {
    const grupos = new Map(); // assinatura -> (origem -> efeitos)
    efeitos.forEach((e) => {
        if (!multiplicaNaFusao(e)) return;
        const k = assinatura(e);
        if (!grupos.has(k)) grupos.set(k, new Map());
        const porOrigem = grupos.get(k);
        const o = Number(e.origemFusao);
        if (!porOrigem.has(o)) porOrigem.set(o, []);
        porOrigem.get(o).push(e);
    });
    const trocas = new Map(); // efeito -> o efeito com o produto, ou null (já entrou no produto)
    grupos.forEach((porOrigem) => {
        const fortes = [...porOrigem.values()].map(lista => ({ lista, fator: fatorDaOrigem(lista) })).filter(x => x.fator > 1);
        const produto = fortes.reduce((t, x) => t * x.fator, 1);
        if (fortes.length < 2 || !Number.isFinite(produto)) return;
        const usados = fortes.flatMap(x => x.lista);
        if (produto <= fatorDaOrigem(usados)) return;
        usados.forEach(e => trocas.set(e, null));
        const { bonus: _b, fixo: _f, origemFusao: _o, ...resto } = usados[0];
        trocas.set(usados[0], { ...resto, nome: 'Fusão Perfeita', valor: String(Math.round(produto * 1e6) / 1e6), ...(usados.every(e => e.fixo) ? { fixo: true } : {}) });
    });
    if (trocas.size === 0) return efeitos;
    return efeitos.map(e => (trocas.has(e) ? trocas.get(e) : e)).filter(e => e !== null);
}

// Lido muitas vezes por render: a conta fica guardada por lista. Só nas congeladas (o estado do Immer): um rascunho ainda pode mudar.
const guardadas = new WeakMap();
export function efeitosPerfeitos(efeitos) {
    if (!Array.isArray(efeitos)) return efeitos;
    if (!Object.isFrozen(efeitos)) return calcular(efeitos);
    if (!guardadas.has(efeitos)) guardadas.set(efeitos, calcular(efeitos));
    return guardadas.get(efeitos);
}

export const efeitosDaFusao = (efeitos, poder) => (poder && poder.fusao && poder.fusao.perfeita === true ? efeitosPerfeitos(efeitos) : efeitos);
