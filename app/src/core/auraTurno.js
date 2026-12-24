// ==========================================
// 🌩️ AURA POR TURNO — lógica pura. Uma Habilidade ou Forma ligada cria uma área em volta do personagem (acompanha o token) que age em
// quem COMEÇA O TURNO dentro dela: dano, estados, cura/penalidade e dreno de energia ("Aura relâmpago: 7d10 por turno").
//
//   poder.auraTurno = { raio: 1..30, alvos: 'inimigos' | 'aliados' | 'todos', efeitos?: (bloco de core/usoDireto.js), dreno?: { energia, pct: 1..100, roubar? } }
//
// O próprio dono nunca é afetado. Só o alcance conta: não há teste de acerto (os estados podem ter o teste de resistência deles).
// Quem aplica é o app de quem passou o turno (services/auraTurno.js), então vale com o dono desconectado.
// ==========================================
import { normalizarDireto } from './usoDireto.js';
import { getPosicaoEntidade } from './alcance.js';
import { escalaDaCena, estaDerrotado, posicaoDentro } from './expansaoDominio.js';
import { relacaoEntre } from './lados.js';
import { emPlanosDiferentes, chavesDePlanosAbertos } from './planoExpansao.js';
import { ehNomeFantasma } from './ilusoes.js';
import { itemAnulado } from './anulacao.js';
import { habilidadeEhSecreta } from './habilidadesPoder.js';

export const RAIO_AURA_PADRAO = 3;
export const RAIO_AURA_MAX = 30;
export const ALVOS_AURA = [
    { id: 'inimigos', rotulo: 'Inimigos' },
    { id: 'aliados', rotulo: 'Aliados' },
    { id: 'todos', rotulo: 'Todos, menos eu' },
];
export const ENERGIAS_AURA = ['mana', 'aura', 'chakra', 'corpo'];

const num = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };

// Dos efeitos de uso direto, uma aura só usa os que caem em quem está dentro (sem empurrar, anular, invocar nem suporte em mim).
function normalizarEfeitos(bruto) {
    if (!bruto || typeof bruto !== 'object') return null;
    const { dano, estados, suporte } = normalizarDireto({ ...bruto, passiva: false });
    const saida = { ...(dano ? { dano } : {}), ...(estados && estados.length ? { estados } : {}), ...(suporte ? { suporte } : {}) };
    return Object.keys(saida).length > 0 ? saida : null;
}

function normalizarDreno(bruto) {
    if (!bruto || typeof bruto !== 'object' || !ENERGIAS_AURA.includes(bruto.energia)) return null;
    const pct = Math.min(100, num(bruto.pct));
    return pct > 0 ? { energia: bruto.energia, pct, ...(bruto.roubar === true ? { roubar: true } : {}) } : null;
}

// Configuração limpa, ou null se a aura não faz nada.
export function normalizarAura(bruto) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
    const efeitos = normalizarEfeitos(bruto.efeitos);
    const dreno = normalizarDreno(bruto.dreno);
    if (!efeitos && !dreno) return null;
    const raio = num(bruto.raio);
    return {
        raio: raio > 0 ? Math.min(RAIO_AURA_MAX, Math.max(1, Math.floor(raio))) : RAIO_AURA_PADRAO,
        alvos: ALVOS_AURA.some(a => a.id === bruto.alvos) ? bruto.alvos : 'inimigos',
        ...(efeitos ? { efeitos } : {}), ...(dreno ? { dreno } : {}),
    };
}

// Selo do cartão. Vazio sem aura.
export function descreverAura(poder) {
    const a = normalizarAura(poder && poder.auraTurno);
    if (!a) return '';
    const e = a.efeitos || {};
    const partes = [e.dano ? `${e.dano.valor} de dano` : '', e.estados ? 'estados' : '', e.suporte ? 'cura/buffs' : '', a.dreno ? `${a.dreno.roubar ? 'rouba' : 'tira'} ${a.dreno.pct}% de ${a.dreno.energia}` : ''].filter(Boolean);
    return `aura de ${a.raio} casa(s), por turno: ${partes.join(', ')}`;
}

// Auras ligadas de uma ficha: [{ poder, aura }].
export function aurasLigadas(ficha) {
    return (Array.isArray(ficha && ficha.poderes) ? ficha.poderes : [])
        .filter(p => p && p.ativa && p.uso !== 'direto' && !itemAnulado(ficha, 'poderes', p.id))
        .map(p => ({ poder: p, aura: normalizarAura(p.auraTurno) })).filter(x => x.aura);
}

// Área de cada aura ligada agora, na cena: [{ poder, aura, area: { cenaId, x, y, z, raio } }].
export function areasDasAuras(ficha, cenaId) {
    const ligadas = aurasLigadas(ficha);
    if (ligadas.length === 0) return [];
    const pos = getPosicaoEntidade(ficha, cenaId);
    if (!pos || (cenaId && pos.cenaId !== cenaId)) return [];
    return ligadas.map(x => ({ ...x, area: { cenaId: pos.cenaId, x: num(pos.x), y: num(pos.y), z: num(pos.z), raio: x.aura.raio } }));
}

// Auras de OUTROS que alcançam `nome` no começo do turno dele: [{ dono, poder, aura }].
export function aurasSobre(nome, fichas, cenario, cenaId) {
    const alvo = fichas && fichas[nome];
    if (!alvo || estaDerrotado(alvo)) return [];
    const pos = getPosicaoEntidade(alvo, cenaId);
    if (!pos || (cenaId && pos.cenaId !== cenaId)) return [];
    const escala = escalaDaCena(cenario, cenaId);
    let planos = null;
    return Object.keys(fichas).filter(n => n !== nome && fichas[n] && !ehNomeFantasma(n)).flatMap((dono) => {
        const areas = areasDasAuras(fichas[dono], cenaId).filter(a => posicaoDentro(a.area, pos, escala));
        if (areas.length === 0 || estaDerrotado(fichas[dono])) return [];
        if (!planos) planos = chavesDePlanosAbertos(fichas);
        if (emPlanosDiferentes(fichas[dono], alvo, planos)) return [];
        const relacao = relacaoEntre(cenario, fichas[dono], alvo);
        return areas.filter(({ aura }) => aura.alvos === 'todos' || (aura.alvos === 'inimigos' ? relacao === 'hostil' : relacao === 'aliada'))
            .map(({ poder, aura }) => ({ dono, poder, aura }));
    });
}

// As auras ligadas de um personagem no formato das Zonas do Mapa 3D (core/zonas3D.js). Só visual. A de Habilidade secreta só com `verSecretas`
// (o Mestre e o dono).
export function zonasDasAuras(nome, ficha, cenaId, { verSecretas = false } = {}) {
    if (ehNomeFantasma(nome) || estaDerrotado(ficha)) return [];
    return areasDasAuras(ficha, cenaId).filter(({ poder }) => verSecretas || !habilidadeEhSecreta(poder)).map(({ poder, aura, area }) => ({
        id: `aura-${nome}-${poder.id}`, nome: `${poder.nome || 'Aura'} (${nome})`, ...area, rgb: aura.alvos === 'aliados' ? '0,255,136' : '255,204,0',
    }));
}
