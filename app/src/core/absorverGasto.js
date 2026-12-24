// ==========================================
// 🌀 ABSORVER A ENERGIA GASTA — lógica pura. Um Domínio Simples com `absorve: true` dá ao dono a energia que OUTRO personagem gastou num golpe
// feito de dentro da área (quem atacou não perde nada a mais). Uma vez por rodada do combate; fora de combate não vale.
// ==========================================
import { dominioSimplesAtivo, dominioSimplesAlcanca, normalizarDominioSimples } from './dominioSimples.js';
import { emPlanosDiferentes, chavesDePlanosAbertos } from './planoExpansao.js';
import { getCombateDaCena, getRodada } from './combateEstado.js';
import { getTetoExibidoComFator } from './vitals.js';
import { estaDerrotado } from './expansaoDominio.js';

export const CAMINHO_ABSORVEU = 'combate/absorveuGasto';
const ENERGIAS = ['mana', 'aura', 'chakra', 'corpo'];

// Marca do uso: muda a cada rodada e a cada combate novo. '' = sem combate.
export function rodadaDeAbsorcao(cenario, cenaId) {
    const rodada = getRodada(cenario, cenaId);
    return rodada > 0 ? `${cenaId || 'default'}:${Number((getCombateDaCena(cenario, cenaId) || {}).iniciadoEm) || 0}:${rodada}` : '';
}

// Junta os gastos do golpe por energia (bruto).
export function somarGastos(drenos) {
    const total = {};
    (Array.isArray(drenos) ? drenos : []).forEach((d) => {
        const v = Number(d && d.valor);
        if (d && ENERGIAS.includes(d.key) && v > 0 && Number.isFinite(v)) total[d.key] = (total[d.key] || 0) + v;
    });
    return total;
}

// Quem absorve este gasto: [{ dono, poder, campos: { '<energia>/atual': n, 'combate/absorveuGasto': marca }, ganhos: { energia: bruto } }].
// `fichas` = { nome: ficha }, com a de quem atacou.
export function absorcoesDoGolpe({ atacante, fichas, drenos, cenario }) {
    const fichaAtacante = (fichas || {})[atacante];
    const gastos = somarGastos(drenos);
    const cenaId = (cenario && cenario.ativa) || 'default';
    const marca = rodadaDeAbsorcao(cenario, cenaId);
    if (!fichaAtacante || !marca || Object.keys(gastos).length === 0) return [];
    const planos = chavesDePlanosAbertos(fichas);
    const saida = [];
    Object.keys(fichas).forEach((dono) => {
        const ficha = fichas[dono];
        if (dono === atacante || !ficha) return;
        const ds = dominioSimplesAtivo(ficha);
        if (!ds || !normalizarDominioSimples(ds.poder.dominioSimples).absorve || estaDerrotado(ficha)) return;
        if ((ficha.combate || {}).absorveuGasto === marca || emPlanosDiferentes(ficha, fichaAtacante, planos) || !dominioSimplesAlcanca(ficha, fichaAtacante, cenario)) return;
        const campos = {}; const ganhos = {};
        Object.keys(gastos).forEach((k) => {
            if (!ficha[k]) return;
            const atual = Number(ficha[k].atual) || 0;
            const novo = Math.max(atual, Math.min(getTetoExibidoComFator(k, ficha), atual + gastos[k]));
            if (novo > atual) { campos[`${k}/atual`] = novo; ganhos[k] = novo - atual; }
        });
        if (Object.keys(ganhos).length > 0) saida.push({ dono, poder: ds.poder, campos: { ...campos, [CAMINHO_ABSORVEU]: marca }, ganhos });
    });
    return saida;
}
