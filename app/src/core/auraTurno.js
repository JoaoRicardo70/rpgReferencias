// ==========================================
// 🌩️ AURA POR TURNO — lógica pura. Uma Habilidade ou Forma ligada cria uma área em volta do personagem (acompanha o token) que age em
// quem COMEÇA O TURNO dentro dela: dano, estados, cura/penalidade e dreno de energia ("Aura relâmpago: 7d10 por turno").
//
//   poder.auraTurno = { raio: 1..30, alvos: 'inimigos' | 'aliados' | 'todos', efeitos?: (bloco de core/usoDireto.js), dreno?: { energia, pct: 1..100, roubar? },
//                       fixa?: true, onde?: 'alvo', turnos?: 3 | '1d4+1', aoAbrir?: true, age?: 'detonar', acaoDetonar?: 'bonus' | 'padrao' }
//
// 📍 `fixa`: a área fica PARADA no lugar onde foi aberta (bolha de trevas, rastro, objeto largado no chão), embaixo de quem usa ou do alvo escolhido (`onde`).
// O lugar é gravado por hooks/useAurasNoChao.js em poder.auraNoChao = { cenaId, x, y, z, em, rodada, turnos?, controlador? } enquanto o item está ligado.
//   turnos: quantas RODADAS dura (vazio = até desligar) · aoAbrir: também age em quem já está dentro ao abrir
//   age 'detonar': só age quando o dono manda (botão Detonar), uma vez, e some. Fixa sem efeito nenhum = só marca o lugar (campo molhado).
//
// O próprio dono nunca é afetado. Só o alcance conta: não há teste de acerto (os estados podem ter o teste de resistência deles).
// Quem aplica é o app de quem passou o turno (services/auraTurno.js), então vale com o dono desconectado.
// ==========================================
import { normalizarDireto } from './usoDireto.js';
import { normalizarValorDano, rolarDanoDaHabilidade } from './habilidadesPoder.js';
import { getPosicaoEntidade } from './alcance.js';
import { ehAlvoPersonagem, nomeAlvoPersonagem } from './alvoCombate.js';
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
export const TURNOS_AURA_MAX = 99;
export const ACOES_DETONAR = [
    { id: '', rotulo: 'Nenhuma Ação' },
    { id: 'bonus', rotulo: 'Ação Bônus' },
    { id: 'padrao', rotulo: 'Ação' },
];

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

// Duração em rodadas: número (3) ou dados ('1d4+1'); '' = até desligar.
function normalizarTurnos(bruto) {
    const v = normalizarValorDano(bruto);
    if (!v) return '';
    return /d/i.test(v) ? v : String(Math.min(TURNOS_AURA_MAX, Number(v)));
}

// Só da aura fixa no chão. `temEfeito`: sem efeito nenhum ela apenas marca o lugar.
function normalizarFixa(bruto, temEfeito) {
    if (bruto.fixa !== true) return {};
    const turnos = normalizarTurnos(bruto.turnos);
    const detonar = temEfeito && bruto.age === 'detonar';
    return {
        fixa: true,
        ...(bruto.onde === 'alvo' ? { onde: 'alvo' } : {}), ...(turnos ? { turnos } : {}),
        ...(detonar ? { age: 'detonar', ...(bruto.acaoDetonar === 'bonus' || bruto.acaoDetonar === 'padrao' ? { acaoDetonar: bruto.acaoDetonar } : {}) } : {}),
        ...(temEfeito && !detonar && bruto.aoAbrir === true ? { aoAbrir: true } : {}),
    };
}

// Configuração limpa, ou null se a aura não faz nada (a fixa sem efeito vale: marca o lugar).
export function normalizarAura(bruto) {
    if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
    const efeitos = normalizarEfeitos(bruto.efeitos);
    const dreno = normalizarDreno(bruto.dreno);
    const temEfeito = !!(efeitos || dreno);
    if (!temEfeito && bruto.fixa !== true) return null;
    const raio = num(bruto.raio);
    return {
        raio: raio > 0 ? Math.min(RAIO_AURA_MAX, Math.max(1, Math.floor(raio))) : RAIO_AURA_PADRAO,
        alvos: ALVOS_AURA.some(a => a.id === bruto.alvos) ? bruto.alvos : 'inimigos',
        ...(efeitos ? { efeitos } : {}), ...(dreno ? { dreno } : {}), ...normalizarFixa(bruto, temEfeito),
    };
}

// Ao LIGAR um item com área fixa "no alvo": anota nele quem era o alvo de quem ligou (muta o item). Quem grava o lugar pode ser outro app.
export function anotarAlvoDaArea(poder, idAlvo) {
    if (!poder) return;
    delete poder.auraAlvo;
    const aura = poder.ativa ? normalizarAura(poder.auraTurno) : null;
    if (aura && aura.fixa && aura.onde === 'alvo' && ehAlvoPersonagem(idAlvo)) poder.auraAlvo = nomeAlvoPersonagem(idAlvo);
}

// Rola quantas rodadas a área fixa dura (0 = até desligar).
export function rolarTurnosDaAura(aura, rng = Math.random) {
    if (!aura || !aura.turnos) return 0;
    const r = rolarDanoDaHabilidade({ valor: aura.turnos }, rng);
    const n = Math.floor(Number(r && typeof r === 'object' ? r.total : r));
    return n > 0 ? Math.min(TURNOS_AURA_MAX, n) : 0;
}

// A área fixa já durou o que tinha de durar? `rodadaAgora` = 0 sem combate. Aberta fora de combate, conta a partir da rodada 1.
export function auraNoChaoAcabou(noChao, rodadaAgora) {
    const turnos = num(noChao && noChao.turnos);
    if (turnos <= 0) return false;
    const aberta = num(noChao.rodada); const agora = num(rodadaAgora);
    if (aberta <= 0) return agora >= 1 + turnos;
    return agora < aberta || agora >= aberta + turnos; // menor: o combate acabou ou recomeçou
}

// Rodadas que ainda faltam (null = sem prazo).
export function rodadasRestantes(noChao, rodadaAgora) {
    const turnos = num(noChao && noChao.turnos);
    if (turnos <= 0) return null;
    return Math.max(0, (num(noChao.rodada) || 1) + turnos - Math.max(num(rodadaAgora), num(noChao.rodada) || 1));
}

// Selo do cartão. Vazio sem aura.
export function descreverAura(poder) {
    const a = normalizarAura(poder && poder.auraTurno);
    if (!a) return '';
    const e = a.efeitos || {};
    const partes = [e.dano ? `${e.dano.valor} de dano` : '', e.estados ? 'estados' : '', e.suporte ? 'cura/buffs' : '', a.dreno ? `${a.dreno.roubar ? 'rouba' : 'tira'} ${a.dreno.pct}% de ${a.dreno.energia}` : ''].filter(Boolean);
    if (!a.fixa) return `aura de ${a.raio} casa(s), por turno: ${partes.join(', ')}`;
    const prazo = a.turnos ? `, ${a.turnos} rodada(s)` : '';
    const oQue = partes.length === 0 ? 'só marca o lugar' : `${a.age === 'detonar' ? 'ao detonar' : (a.aoAbrir ? 'ao abrir e por turno' : 'por turno')}: ${partes.join(', ')}`;
    return `área fixa de ${a.raio} casa(s)${a.onde === 'alvo' ? ' no alvo' : ''}${prazo}, ${oQue}`;
}

// Auras ligadas de uma ficha: [{ poder, aura }].
export function aurasLigadas(ficha) {
    return (Array.isArray(ficha && ficha.poderes) ? ficha.poderes : [])
        .filter(p => p && p.ativa && p.uso !== 'direto' && !itemAnulado(ficha, 'poderes', p.id))
        .map(p => ({ poder: p, aura: normalizarAura(p.auraTurno) })).filter(x => x.aura);
}

// Área de cada aura ligada agora, na cena: [{ poder, aura, area: { cenaId, x, y, z, raio } }]. A fixa usa o lugar gravado (sem ele, ainda não abriu).
export function areasDasAuras(ficha, cenaId) {
    const ligadas = aurasLigadas(ficha);
    if (ligadas.length === 0) return [];
    const minhaPos = getPosicaoEntidade(ficha, cenaId);
    return ligadas.map(x => ({ x, pos: x.aura.fixa ? x.poder.auraNoChao : minhaPos })).filter(({ pos }) => pos && (!cenaId || (pos.cenaId || 'default') === cenaId)).map(({ x, pos }) => ({ ...x, area: { cenaId: pos.cenaId, x: num(pos.x), y: num(pos.y), z: num(pos.z), raio: x.aura.raio } }));
}

// Age sozinha no começo do turno de quem está dentro? (a de detonar e a que só marca o lugar, não)
const agePorTurno = (aura) => !!(aura.efeitos || aura.dreno) && aura.age !== 'detonar';

// `ficha` é afetada por uma aura de `fichaDono` (lado, plano da Expansão)?
function auraVale(aura, fichaDono, ficha, cenario, planos) {
    if (emPlanosDiferentes(fichaDono, ficha, planos)) return false;
    if (aura.alvos === 'todos') return true;
    return relacaoEntre(cenario, fichaDono, ficha) === (aura.alvos === 'inimigos' ? 'hostil' : 'aliada');
}

// Quem está AGORA dentro da área de um item do dono e é afetado por ela: [nome] (ao abrir e ao detonar).
export function alvosNaAura(dono, poderId, fichas, cenario) {
    const fichaDono = fichas && fichas[dono];
    const achada = areasDasAuras(fichaDono, null).find(a => String(a.poder.id) === String(poderId));
    if (!achada) return [];
    const cenaId = achada.area.cenaId || 'default';
    const escala = escalaDaCena(cenario, cenaId);
    const planos = chavesDePlanosAbertos(fichas);
    return Object.keys(fichas).filter((n) => {
        const f = fichas[n];
        if (n === dono || !f || ehNomeFantasma(n) || estaDerrotado(f)) return false;
        const pos = getPosicaoEntidade(f, cenaId);
        return !!pos && (pos.cenaId || 'default') === cenaId && posicaoDentro(achada.area, pos, escala) && auraVale(achada.aura, fichaDono, f, cenario, planos);
    });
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
        const areas = areasDasAuras(fichas[dono], cenaId).filter(a => agePorTurno(a.aura) && posicaoDentro(a.area, pos, escala));
        if (areas.length === 0 || estaDerrotado(fichas[dono])) return [];
        if (!planos) planos = chavesDePlanosAbertos(fichas);
        return areas.filter(({ aura }) => auraVale(aura, fichas[dono], alvo, cenario, planos))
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
