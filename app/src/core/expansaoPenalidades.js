// ==========================================
// 🌀 PENALIDADES DA EXPANSÃO PARA OS INIMIGOS DE DENTRO — lógica pura.
// Efeito ativo `desvantagem_resistencia_inimigos` (base, N) numa Expansão de Domínio: enquanto ela está aberta, quem é HOSTIL ao dono
// (core/lados.js > relacaoEntre) e está dentro dela (core/expansaoDominio.js > fichaDentro) rola os testes de resistência com N
// desvantagens. Vale a maior entre as Expansões em que a pessoa está; o próprio dono não sofre. Como as outras penalidades de
// Expansão (core/efeitosDeInimigos.js): não vale com o poder anulado, contra quem tem Domínio Simples, nem contra o dono de uma
// Expansão que colide com esta.
// ==========================================
import { expansoesAbertas, fichaDentro, protegidoPorDominioSimples, colideComExpansaoDe } from './expansaoDominio.js';
import { itemAnulado } from './anulacao.js';
import { relacaoEntre } from './lados.js';

export const ATRIBUTO_DESV_RESISTENCIA = 'desvantagem_resistencia_inimigos';
const LIMITE = 10;

const valorDoPoder = (poder) => (Array.isArray(poder && poder.efeitos) ? poder.efeitos : [])
    .filter(e => e && String(e.atributo || '').toLowerCase() === ATRIBUTO_DESV_RESISTENCIA)
    .reduce((t, e) => { const v = Math.floor(Number(e.valor)); return Number.isFinite(v) && v > 0 ? t + v : t; }, 0);

// Desvantagens nos testes de resistência de `nome` (ficha `ficha`). `personagens` = { nome: ficha } da mesa; `cenario` do store.
export function desvantagemNaResistencia({ ficha, nome, personagens, cenario } = {}) {
    if (!ficha || !personagens) return 0;
    if (protegidoPorDominioSimples(ficha)) return 0;
    const cenaId = (cenario && cenario.ativa) || 'default';
    let maior = 0;
    try {
        expansoesAbertas(personagens, cenaId).forEach(({ dono, ficha: fichaDono, poder, ativa }) => {
            if (dono === nome) return;
            const v = valorDoPoder(poder);
            if (v <= 0 || v <= maior) return;
            if (!fichaDentro(ativa, ficha, cenario)) return;
            if (relacaoEntre(cenario, fichaDono, ficha) !== 'hostil') return;
            if (poder && itemAnulado(fichaDono, 'poderes', poder.id)) return;
            if (colideComExpansaoDe(poder, ficha)) return;
            maior = v;
        });
    } catch (e) { return 0; }
    return Math.min(LIMITE, maior);
}
