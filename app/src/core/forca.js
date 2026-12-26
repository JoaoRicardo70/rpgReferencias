// ==========================================
// 🌌 A FORÇA — regras puras (catálogo em core/forcaCatalogo.js).
// - A barra é ficha.energiaForca (atual na escala gravada; o máximo vem da ficha, ver maximoForca).
// - Só o Mestre libera o acesso, ensina técnicas e ajusta as barras (ficha.forcaConexao).
// - Afinidade: uma barra de 0 a 100% para cada Lado (Luz, Sombrio, Neutro); dá para ter os três altos. Ela muda o custo:
//   100% de afinidade com o Lado da técnica = custo normal; 0% = 1,5x (no meio, proporcional).
// - Custo em % da barra de Força. Faixa (10-50): quem usa escolhe quanto gastar.
// - Maestria de 0 a 100% em cada técnica (faixas com nome). Técnicas sem número ("–"): o custo cai com a maestria e, em 100%, viram passivas (0%).
// - A barra volta inteira no descanso completo e no fim da luta (core/vitals.js e core/gatilhosAplicar.js).
// ==========================================
import { tecnicaDaForca } from './forcaCatalogo.js';
import { normalizarAplicaEstados } from './estadosGolpe.js';

export const MAESTRIAS_FORCA = ['Iniciante', 'Aprendiz', 'Adepto', 'Perito', 'Mestre', 'Grão-Mestre'];
export const MAESTRIA_MAXIMA = 100; // % (Grão-Mestre)
export const CUSTO_INICIAL_MAESTRIA = 25; // % das técnicas sem número com maestria 0; cai até 0 em 100% de maestria
export const FATOR_SEM_AFINIDADE = 1.5; // custo com 0% de afinidade com o Lado da técnica
export const LADOS_AFINIDADE = ['luz', 'sombrio', 'neutro'];
// Nome da faixa de maestria: 0-19 Iniciante, 20-39 Aprendiz, 40-59 Adepto, 60-79 Perito, 80-99 Mestre, 100 Grão-Mestre.
export const nomeMaestria = (pct) => MAESTRIAS_FORCA[pct >= MAESTRIA_MAXIMA ? 5 : Math.max(0, Math.min(4, Math.floor((Number(pct) || 0) / 20)))];

const num = (v, padrao = 0) => (Number.isFinite(Number(v)) ? Number(v) : padrao);
const limitar = (v, min, max) => Math.max(min, Math.min(max, v));

// Afinidades { luz, sombrio, neutro } em %. Fichas da primeira versão (um Lado só) mantêm o que pagavam: o próprio Lado e as
// Neutras a 100% e o Lado oposto a 0%; quem era Neutro (ou não tinha Lado) pagava o normal em tudo, então fica 100% nos três.
// Quem conecta já na versão nova começa com as três barras em 0% (definirAcessoForca).
const OPOSTO_V1 = { luz: 'sombrio', sombrio: 'luz' };
export function afinidadesDaForca(ficha) {
    const c = (ficha && ficha.forcaConexao) || {};
    const a = (c.afinidades && typeof c.afinidades === 'object') ? c.afinidades : null;
    const daV1 = !a && (c.acesso === true || c.jaConectado === true || LADOS_AFINIDADE.includes(c.lado)); // conectado na primeira versão, antes das barras
    return Object.fromEntries(LADOS_AFINIDADE.map(l => {
        if (a) return [l, limitar(num(a[l]), 0, 100)];
        if (!daV1) return [l, 0];
        return [l, OPOSTO_V1[c.lado] === l ? 0 : 100];
    }));
}

export function conexaoDaForca(ficha) {
    const c = (ficha && ficha.forcaConexao) || {};
    return {
        acesso: c.acesso === true,
        afinidades: afinidadesDaForca(ficha),
        tecnicas: (c.tecnicas && typeof c.tecnicas === 'object') ? c.tecnicas : {},
        custos: (c.custos && typeof c.custos === 'object') ? c.custos : {},
    };
}

// Máximo da barra (escala gravada). A ficha (Marcados > getSupremas) guarda o valor com os fatores de Ascensão em energiaForca.max;
// sem ele, a média das bases de Mana, Aura, Chakra e Corpo (a mesma fórmula, sem o fator).
export function maximoForca(ficha) {
    if (!ficha) return 0;
    const guardado = num(ficha.energiaForca && ficha.energiaForca.max, NaN);
    if (guardado > 0) return guardado;
    const bases = ['mana', 'aura', 'chakra', 'corpo'].map(k => num(ficha[k] && ficha[k].base));
    return Math.floor(bases.reduce((a, b) => a + b, 0) / 4) || 0;
}

export function atualForca(ficha) {
    const max = maximoForca(ficha);
    const bruto = ficha && ficha.energiaForca ? ficha.energiaForca.atual : undefined;
    if (bruto === undefined || bruto === null || bruto === '') return max; // nunca gasta = cheia
    return max > 0 ? limitar(num(bruto), 0, max) : Math.max(0, num(bruto)); // o teto caiu (perdeu Ascensão/bases): nunca acima do máximo
}

// Maestria em % (0-100). Fichas da primeira versão guardavam o nível 0-5 em `maestria`: vira nível x 20.
export function maestriaDe(ficha, id) {
    const reg = conexaoDaForca(ficha).tecnicas[id];
    if (!reg) return 0;
    if (reg.maestriaPct !== undefined && reg.maestriaPct !== null && reg.maestriaPct !== '') return limitar(num(reg.maestriaPct), 0, MAESTRIA_MAXIMA);
    return limitar(Math.floor(num(reg.maestria)) * 20, 0, MAESTRIA_MAXIMA);
}
export const conheceTecnica = (ficha, id) => Object.prototype.hasOwnProperty.call(conexaoDaForca(ficha).tecnicas, id);

// Fator de custo pela afinidade com o Lado da técnica: 100% = 1x, 0% = 1,5x, proporcional no meio.
export function fatorDeAfinidade(ficha, tecnica) {
    if (!tecnica) return 1;
    const afinidade = afinidadesDaForca(ficha)[tecnica.lado] ?? 0;
    return 1 + (FATOR_SEM_AFINIDADE - 1) * (1 - afinidade / 100);
}

// { min, max, passiva, deMaestria, afinidade, fator } em % da barra (já com o fator da afinidade).
export function custoDaTecnica(ficha, id) {
    const t = tecnicaDaForca(id);
    if (!t) return null;
    const { custos } = conexaoDaForca(ficha);
    const fator = fatorDeAfinidade(ficha, t);
    const afinidade = afinidadesDaForca(ficha)[t.lado] ?? 0;
    const ajuste = Number(custos[id]);
    let min; let max; let deMaestria = false;
    if (Number.isFinite(ajuste) && ajuste >= 0) { min = ajuste; max = ajuste; } // o Mestre fixou o custo desta técnica nesta ficha
    else if (t.custo) { min = t.custo.min; max = t.custo.max; }
    else {
        deMaestria = true;
        const pct = Math.max(0, CUSTO_INICIAL_MAESTRIA * (1 - maestriaDe(ficha, id) / MAESTRIA_MAXIMA));
        min = pct; max = pct;
    }
    // Técnica de maestria ("–") vira passiva no nível máximo mesmo com custo fixado pelo Mestre.
    const passiva = !t.custo && maestriaDe(ficha, id) >= MAESTRIA_MAXIMA;
    // O fator da afinidade nunca leva o custo acima de 100% da barra (senão a técnica ficaria impossível de usar).
    const r = (v) => Math.min(100, Math.round(v * fator * 100) / 100);
    return { min: passiva ? 0 : r(min), max: passiva ? 0 : r(max), passiva, deMaestria, afinidade, fator };
}

// Por que não dá para usar ('' = pode). pct = quanto quer gastar (dentro da faixa).
export function motivoSemUsar(ficha, id, pct) {
    const c = conexaoDaForca(ficha);
    if (!c.acesso) return 'Sem conexão com a Força (o Mestre libera).';
    const t = tecnicaDaForca(id);
    if (!t) return 'Técnica desconhecida.';
    if (!conheceTecnica(ficha, id)) return 'Técnica ainda não ensinada pelo Mestre.';
    const custo = custoDaTecnica(ficha, id);
    if (custo.passiva) return 'Técnica passiva: já está sempre ativa.';
    const p = num(pct, custo.min);
    if (p < custo.min - 1e-9 || p > custo.max + 1e-9) return `Escolha entre ${custo.min}% e ${custo.max}%.`;
    const max = maximoForca(ficha);
    const gasto = (p / 100) * max;
    if (gasto > atualForca(ficha) + Math.max(1e-6, max * 1e-9)) return 'Força insuficiente.'; // folga relativa: arredondamento em barras grandes
    return '';
}

// Muta o rascunho. Devolve { ok, motivo, gasto, pct, texto }.
export function usarTecnicaDaForca(ficha, id, pct) {
    const custo = custoDaTecnica(ficha, id);
    const p = custo ? num(pct, custo.min) : 0;
    const motivo = motivoSemUsar(ficha, id, p);
    if (motivo) return { ok: false, motivo, gasto: 0, pct: p, texto: '' };
    const t = tecnicaDaForca(id);
    const gasto = (p / 100) * maximoForca(ficha);
    if (!ficha.energiaForca) ficha.energiaForca = {};
    const sobra = atualForca(ficha) - gasto;
    ficha.energiaForca.atual = sobra < Math.max(1e-6, maximoForca(ficha) * 1e-9) ? 0 : sobra;
    const reg = ficha.forcaConexao.tecnicas[id] || {};
    ficha.forcaConexao.tecnicas[id] = { ...reg, usos: num(reg.usos) + 1 };
    const travado = custo.max >= 100 && t.custo && t.custo.max * custo.fator > 100;
    const extra = custo.fator > 1.0001 ? ` (afinidade ${Math.round(custo.afinidade)}%, ${travado ? 'custo travado em 100%' : `custo x${custo.fator.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}`})` : '';
    const pctTexto = Number(p).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
    return { ok: true, motivo: '', gasto, pct: p, texto: `🌌 usou ${t.nome} gastando ${pctTexto}% da Força${extra}.` };
}

// ---------- Ações do Mestre (mutam o rascunho) ----------
const garantir = (ficha) => {
    if (!ficha.forcaConexao || typeof ficha.forcaConexao !== 'object') ficha.forcaConexao = {};
    if (!ficha.forcaConexao.tecnicas || typeof ficha.forcaConexao.tecnicas !== 'object') ficha.forcaConexao.tecnicas = {};
    return ficha.forcaConexao;
};
// Na primeira conexão a barra começa cheia (o padrão da ficha guarda atual 0, que ninguém gastou de verdade).
export function definirAcessoForca(ficha, acesso) {
    const c = garantir(ficha);
    c.acesso = !!acesso;
    if (c.acesso && !c.jaConectado) {
        c.jaConectado = true;
        if (!c.afinidades && !c.lado) c.afinidades = { luz: 0, sombrio: 0, neutro: 0 }; // conexão nova: afinidade evolui aos poucos
        if (!ficha.energiaForca) ficha.energiaForca = {};
        ficha.energiaForca.atual = ''; // vazio = cheia (atualForca e a barra da ficha); '' sobrevive à carga da ficha, delete não
    }
}
// Barra de afinidade de um Lado (0-100%). Na primeira mudança, as barras da primeira versão (um Lado só) são preservadas.
export function definirAfinidade(ficha, lado, pct) {
    if (!LADOS_AFINIDADE.includes(lado)) return false;
    const c = garantir(ficha);
    if (!c.afinidades || typeof c.afinidades !== 'object') c.afinidades = afinidadesDaForca(ficha);
    c.afinidades[lado] = limitar(Math.round(num(pct)), 0, 100);
    delete c.lado;
    return true;
}
export function ensinarTecnica(ficha, id) {
    if (!tecnicaDaForca(id)) return false;
    const c = garantir(ficha);
    if (!c.tecnicas[id]) c.tecnicas[id] = { maestriaPct: 0, usos: 0 };
    return true;
}
export function esquecerTecnica(ficha, id) { const c = garantir(ficha); delete c.tecnicas[id]; if (c.custos) delete c.custos[id]; }
// 🩸 Estados (debuffs) que uma técnica conhecida aplica em quem ela atinge (core/estadosGolpe.js). O Mestre define, técnica por técnica;
// ao Usar, quem usa escolhe os alvos e cada um pode resistir com o teste configurado (services/habilidadesEfeitos.js).
// Técnica da Força não tem crítico: "só em crítico" nunca valeria, então não é guardado.
const semCritico = (lista) => lista.map(({ apenasCritico, ...e }) => e); // eslint-disable-line no-unused-vars
export function estadosDaTecnica(ficha, id) {
    const reg = ficha && ficha.forcaConexao && ficha.forcaConexao.tecnicas && ficha.forcaConexao.tecnicas[id];
    return semCritico(normalizarAplicaEstados(reg && reg.estados));
}
export function definirEstadosTecnica(ficha, id, lista) {
    const c = garantir(ficha);
    if (!c.tecnicas[id]) return false;
    const estados = semCritico(normalizarAplicaEstados(lista));
    const { estados: _antigos, ...resto } = c.tecnicas[id]; // eslint-disable-line no-unused-vars
    c.tecnicas[id] = estados.length ? { ...resto, estados } : resto;
    return true;
}
// Maestria em % (0-100); grava em maestriaPct e tira o nível antigo.
export function definirMaestria(ficha, id, pct) {
    const c = garantir(ficha);
    if (!c.tecnicas[id]) return false;
    const { maestria, ...resto } = c.tecnicas[id]; // eslint-disable-line no-unused-vars
    c.tecnicas[id] = { ...resto, maestriaPct: limitar(Math.round(num(pct)), 0, MAESTRIA_MAXIMA) };
    return true;
}
// Custo fixo desta técnica nesta ficha (vazio/negativo = volta ao do catálogo).
export function ajustarCustoTecnica(ficha, id, valor) {
    const c = garantir(ficha);
    if (!c.custos || typeof c.custos !== 'object') c.custos = {};
    const v = Number(valor);
    if (valor === '' || valor === null || !Number.isFinite(v) || v < 0) delete c.custos[id];
    else c.custos[id] = limitar(v, 0, 100);
}

// 💤 Descanso completo e fim da luta: a barra volta inteira. Muta; devolve true se mudou.
export function restaurarForca(ficha) {
    if (!ficha) return false;
    const max = maximoForca(ficha);
    if (!(max > 0)) return false;
    const atual = ficha.energiaForca ? ficha.energiaForca.atual : undefined;
    if (atual === undefined || atual === null || atual === '' || num(atual) >= max) return false;
    if (!ficha.energiaForca) ficha.energiaForca = {};
    ficha.energiaForca.atual = max;
    return true;
}
