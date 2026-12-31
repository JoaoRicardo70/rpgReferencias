// ==========================================
// 🔀 CONTA DA FUSÃO PERFEITA — lógica pura; só importa core/multiplicadorComoPoder.js, que não importa nada (core/estagios.js depende dela). O resto da Fusão mora em core/fusao.js.
// Cada efeito que veio de uma origem leva `origemFusao` (1 a 4). Na Fusão Perfeita, o multiplicador que aparece em duas ou mais
// origens vira um só, com o PRODUTO (x50 e x50 = x2500). Só multiplicam fatores acima de 1: penalidades e o resto ficam como estão.
// Se o produto não passa da soma (1,5 e 1,5), ficam somando: a Perfeita nunca vale menos que a Imperfeita.
// Efeito acrescentado à mão não tem a marca: vale igual nos dois estados.
// Na Imperfeita, cada multiplicador repetido entre as origens pode ter um valor posto à mão no lugar da soma, guardado em
//   poder.fusao.manuais: [{ chave, valor }] (a chave é a assinatura do efeito). A Perfeita continua saindo dos valores das origens.
// ==========================================
import { viraPoderDireto, fatorDePoderDireto } from './multiplicadorComoPoder.js';

const MULTIPLICADORES = new Set(['mbase', 'mgeral', 'mformas', 'mabs', 'munico']);
const numero = (v) => { const t = String(v ?? '').trim().replace(',', '.'); return t === '' ? NaN : Number(t); };
const prop = (e) => String(e.propriedade || '').toLowerCase();
const cresceSozinho = (e) => !!(e.escalaContador || e.escalaAliados || e.escalaMovimento);
const multiplicaNaFusao = (e) => !!e && Number(e.origemFusao) >= 1 && MULTIPLICADORES.has(prop(e)) && Number.isFinite(numero(e.valor)) && !cresceSozinho(e);

// Dois multiplicadores são "iguais" quando só o nome e o valor mudam (mesmo atributo, grupo, condição...).
const FORA_DA_ASSINATURA = new Set(['nome', 'valor', 'bonus', 'fixo', 'propriedade', 'origemFusao']);
// Sem `quando` e 'sempre' são a mesma condição (core/efeitosCondicionais.js). O Firebase apaga null e coleções vazias.
const semValor = (k, v) => v === undefined || v === null || v === '' || (typeof v === 'object' && Object.keys(v).length === 0) || (k === 'quando' && v === 'sempre');
// ⚡ Multiplicador de Status/Vida/Dano de Poder vale como Poder direto (core/multiplicadorComoPoder.js): entra no mesmo grupo dele.
const atributoNaConta = (e) => (viraPoderDireto(e) ? 'poder_direto' : e.atributo);
const assinaturaCom = (e, atributo) => `${prop(e)}|${JSON.stringify(Object.keys(e).filter(k => !FORA_DA_ASSINATURA.has(k) && !semValor(k, e[k])).sort().map(k => [k, k === 'atributo' ? atributo : e[k]]))}`;
const assinatura = (e) => assinaturaCom(e, atributoNaConta(e));
// A chave de antes da regra nova (com o atributo do jeito que está), para um valor posto à mão antigo continuar valendo.
const assinaturaAntiga = (e) => assinaturaCom(e, e.atributo);

// Quanto os multiplicadores iguais de UMA origem valem juntos, pela regra de cada campo (core/poder.js e core/attributes.js).
// Poder direto e multiplicador convertido seguem o motor (core/multiplicadorComoPoder.js): só o maior dentro da origem.
// Com `usados` de várias origens (a soma da Imperfeita), o maior é escolhido em cada uma e depois elas somam.
function fatorDaOrigem(efeitos) {
    if (atributoNaConta(efeitos[0]) === 'poder_direto') return fatorDePoderDireto(efeitos);
    const ehUnico = prop(efeitos[0]) === 'munico';
    if (ehUnico) return efeitos.reduce((t, e) => t * numero(e.valor), 1);
    return efeitos.reduce((t, e) => t + numero(e.valor), 0);
}

// Os multiplicadores que se repetem em duas ou mais origens: [{ chave, usados, soma, produto }].
function gruposRepetidos(efeitos) {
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
    const saida = [];
    grupos.forEach((porOrigem, chave) => {
        const fortes = [...porOrigem.values()].map(lista => ({ lista, fator: fatorDaOrigem(lista) })).filter(x => x.fator > 1);
        const produto = fortes.reduce((t, x) => t * x.fator, 1);
        if (fortes.length < 2 || !Number.isFinite(produto)) return;
        const usados = fortes.flatMap(x => x.lista);
        saida.push({ chave, chaveAntiga: assinaturaAntiga(usados[0]), usados, soma: fatorDaOrigem(usados), produto });
    });
    return saida;
}

// Troca os efeitos de cada grupo por um só, com o valor de `valorDe(grupo)` (null = deixa como está).
function trocarGrupos(efeitos, nome, valorDe) {
    const trocas = new Map(); // efeito -> o efeito com o valor novo, ou null (já entrou nele)
    gruposRepetidos(efeitos).forEach((g) => {
        const valor = valorDe(g);
        if (valor === null) return;
        g.usados.forEach(e => trocas.set(e, null));
        const { bonus: _b, fixo: _f, origemFusao: _o, ...resto } = g.usados[0];
        trocas.set(g.usados[0], { ...resto, nome, valor: String(Math.round(valor * 1e6) / 1e6), ...(g.usados.every(e => e.fixo) ? { fixo: true } : {}) });
    });
    if (trocas.size === 0) return efeitos;
    return efeitos.map(e => (trocas.has(e) ? trocas.get(e) : e)).filter(e => e !== null);
}

const calcular = (efeitos) => trocarGrupos(efeitos, 'Fusão Perfeita', g => (g.produto > g.soma ? g.produto : null));

// Valor posto à mão: um número a partir de 1 (abaixo disso o Poder Direto leria como bônus), ou null. "2.500" é dois mil e quinhentos.
const MILHAR = /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/;
export function valorManualValido(v) {
    const n = typeof v === 'string' && MILHAR.test(v.trim()) ? numero(v.replace(/\./g, '')) : numero(v);
    return Number.isFinite(n) && n >= 1 ? n : null;
}
export const lerManuais = (fusao) => {
    const m = fusao && fusao.manuais;
    return (Array.isArray(m) ? m : (m && typeof m === 'object' ? Object.values(m) : []))
        .filter(x => x && typeof x.chave === 'string' && numero(x.valor) >= 1 && Number.isFinite(numero(x.valor))).map(x => ({ chave: x.chave, valor: String(numero(x.valor)) }));
};

// Para a tela: os multiplicadores que a Fusão junta, com o valor automático e o posto à mão (null = automático).
export function multiplicadoresDaFusao(poder) {
    if (!poder || !poder.fusao || !Array.isArray(poder.efeitos)) return [];
    const manuais = new Map(lerManuais(poder.fusao).map(m => [m.chave, m.valor]));
    return gruposRepetidos(poder.efeitos).map(({ chave, chaveAntiga, usados, soma }) => ({ chave, chaveAntiga, efeito: usados[0], automatico: Math.round(soma * 1e6) / 1e6, manual: manuais.get(chave) ?? manuais.get(chaveAntiga) ?? null }));
}

// Lido muitas vezes por render: a conta fica guardada por lista. Só nas congeladas (o estado do Immer): um rascunho ainda pode mudar.
const guardadas = new WeakMap();
export function efeitosPerfeitos(efeitos) {
    if (!Array.isArray(efeitos)) return efeitos;
    if (!Object.isFrozen(efeitos)) return calcular(efeitos);
    if (!guardadas.has(efeitos)) guardadas.set(efeitos, calcular(efeitos));
    return guardadas.get(efeitos);
}

const guardadasManuais = new WeakMap(); // lista de efeitos -> { manuais, saida }
function efeitosImperfeitos(efeitos, fusao) {
    if (!Array.isArray(efeitos) || !fusao.manuais) return efeitos;
    const congelados = Object.isFrozen(efeitos) && Object.isFrozen(fusao.manuais);
    const guardado = congelados ? guardadasManuais.get(efeitos) : null;
    if (guardado && guardado.manuais === fusao.manuais) return guardado.saida;
    const manuais = new Map(lerManuais(fusao).map(m => [m.chave, Number(m.valor)]));
    const saida = manuais.size ? trocarGrupos(efeitos, 'Fusão Imperfeita', g => manuais.get(g.chave) ?? manuais.get(g.chaveAntiga) ?? null) : efeitos;
    if (congelados) guardadasManuais.set(efeitos, { manuais: fusao.manuais, saida });
    return saida;
}

// `doMarco`: efeitos próprios de um marco de Estágio. O valor à mão é o dos efeitos da base e não vale neles.
export function efeitosDaFusao(efeitos, poder, doMarco = false) {
    if (!poder || !poder.fusao) return efeitos;
    if (poder.fusao.perfeita === true) return efeitosPerfeitos(efeitos);
    return doMarco ? efeitos : efeitosImperfeitos(efeitos, poder.fusao);
}
