// ==========================================
// 🌌 A FORÇA — regras puras (catálogo em core/forcaCatalogo.js).
// - A barra é ficha.energiaForca (atual na escala gravada; o máximo vem da ficha, ver maximoForca).
// - Só o Mestre libera o acesso, define o Lado e ensina técnicas (ficha.forcaConexao).
// - Custo em % da barra. Faixa (10-50): quem usa escolhe quanto gastar. Técnica do Lado oposto (Luz x Sombrio) custa 1,5x.
// - Técnicas sem número ("–"): o custo cai com a maestria e, na maestria máxima, viram passivas (0%).
// - A barra volta inteira no descanso completo e no fim da luta (core/vitals.js e core/gatilhosAplicar.js).
// ==========================================
import { tecnicaDaForca } from './forcaCatalogo.js';

export const MAESTRIAS_FORCA = ['Iniciante', 'Aprendiz', 'Adepto', 'Perito', 'Mestre', 'Grão-Mestre'];
export const MAESTRIA_MAXIMA = MAESTRIAS_FORCA.length - 1;
export const CUSTO_INICIAL_MAESTRIA = 25; // % das técnicas sem número na maestria 0; cai 5 por nível até 0
export const FATOR_LADO_OPOSTO = 1.5;
export const OPOSTOS = { luz: 'sombrio', sombrio: 'luz' };

const num = (v, padrao = 0) => (Number.isFinite(Number(v)) ? Number(v) : padrao);
const limitar = (v, min, max) => Math.max(min, Math.min(max, v));

export function conexaoDaForca(ficha) {
    const c = (ficha && ficha.forcaConexao) || {};
    return {
        acesso: c.acesso === true,
        lado: ['luz', 'sombrio', 'neutro'].includes(c.lado) ? c.lado : 'neutro',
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

export const maestriaDe = (ficha, id) => limitar(Math.floor(num(conexaoDaForca(ficha).tecnicas[id] && conexaoDaForca(ficha).tecnicas[id].maestria)), 0, MAESTRIA_MAXIMA);
export const conheceTecnica = (ficha, id) => Object.prototype.hasOwnProperty.call(conexaoDaForca(ficha).tecnicas, id);

// Lado da técnica em relação ao personagem: 'oposto' custa mais; neutras e personagens neutros pagam o normal.
export function relacaoDeLado(ficha, tecnica) {
    const lado = conexaoDaForca(ficha).lado;
    if (!tecnica || tecnica.lado === 'neutro' || lado === 'neutro') return 'normal';
    return OPOSTOS[lado] === tecnica.lado ? 'oposto' : 'proprio';
}

// { min, max, passiva, deMaestria, oposto } em % da barra (já com o 1,5x do Lado oposto).
export function custoDaTecnica(ficha, id) {
    const t = tecnicaDaForca(id);
    if (!t) return null;
    const { custos } = conexaoDaForca(ficha);
    const oposto = relacaoDeLado(ficha, t) === 'oposto';
    const fator = oposto ? FATOR_LADO_OPOSTO : 1;
    const ajuste = Number(custos[id]);
    let min; let max; let deMaestria = false;
    if (Number.isFinite(ajuste) && ajuste >= 0) { min = ajuste; max = ajuste; } // o Mestre fixou o custo desta técnica nesta ficha
    else if (t.custo) { min = t.custo.min; max = t.custo.max; }
    else {
        deMaestria = true;
        const pct = Math.max(0, CUSTO_INICIAL_MAESTRIA - (CUSTO_INICIAL_MAESTRIA / MAESTRIA_MAXIMA) * maestriaDe(ficha, id));
        min = pct; max = pct;
    }
    // Técnica de maestria ("–") vira passiva no nível máximo mesmo com custo fixado pelo Mestre.
    const passiva = !t.custo && maestriaDe(ficha, id) >= MAESTRIA_MAXIMA;
    // O 1,5x do Lado oposto nunca passa de 100% da barra (senão a técnica ficaria impossível de usar).
    const r = (v) => Math.min(100, Math.round(v * fator * 100) / 100);
    return { min: passiva ? 0 : r(min), max: passiva ? 0 : r(max), passiva, deMaestria, oposto };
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
    const extra = custo.oposto ? ' (Lado oposto, 1,5x)' : '';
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
        if (!ficha.energiaForca) ficha.energiaForca = {};
        ficha.energiaForca.atual = ''; // vazio = cheia (atualForca e a barra da ficha); '' sobrevive à carga da ficha, delete não
    }
}
export function definirLadoForca(ficha, lado) { if (['luz', 'sombrio', 'neutro'].includes(lado)) garantir(ficha).lado = lado; }
export function ensinarTecnica(ficha, id) {
    if (!tecnicaDaForca(id)) return false;
    const c = garantir(ficha);
    if (!c.tecnicas[id]) c.tecnicas[id] = { maestria: 0, usos: 0 };
    return true;
}
export function esquecerTecnica(ficha, id) { const c = garantir(ficha); delete c.tecnicas[id]; if (c.custos) delete c.custos[id]; }
export function definirMaestria(ficha, id, nivel) {
    const c = garantir(ficha);
    if (!c.tecnicas[id]) return false;
    c.tecnicas[id] = { ...c.tecnicas[id], maestria: limitar(Math.floor(num(nivel)), 0, MAESTRIA_MAXIMA) };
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
