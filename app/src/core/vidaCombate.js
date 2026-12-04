// ==========================================
// ❤️‍🔥 VIDA DE COMBATE — régua que iguala a resistência dos personagens sem mexer na Vida da ficha (nem no Poder).
// Cada golpe tira da barra real a MESMA FRAÇÃO que tiraria de uma "Vida de Combate":
//   Vida de Combate = golpe de referência × golpes que a luta deve durar × resistência (0,7 a 1,5) × ajuste do Mestre
//   dano na barra   = dano do golpe (já com Reduções e escudo) × (Vida da ficha ÷ Vida de Combate)
// Configuração da mesa: cenario.vidaCombate = { ativa, quando: 'sempre'|'combate', golpeReferencia, golpes, vidaMediana }.
// Por personagem: ficha.vidaCombate = { modo: 'auto'|'sim'|'nao', ajuste }. 'auto' = jogadores participam, NPCs não.
// Valores FIXOS (dano, cura, escudo) estão em "pontos de golpe"; o que é % da Vida já é fração e não muda; o dado proporcional à Vida é
// convertido para pontos na origem (paraPontos), para tirar a mesma fração da barra.
// ==========================================
import { getVidaMaxBrutaNpc } from './gavetaNpc.js';
import { FATOR_EXIBICAO_VITAIS } from './vitals.js';
import { ehNpc } from './tipoPersonagem.js';
import { combateAtivo } from './combateEstado.js';

export const GOLPE_REFERENCIA_PADRAO = 4000;
export const GOLPES_PADRAO = 20;
export const RESISTENCIA_MIN = 0.7;
export const RESISTENCIA_MAX = 1.5;
export const AJUSTE_MIN = 0.1;
export const AJUSTE_MAX = 20;
export const GOLPES_POR_ROUND = 6; // referência do texto "≈ N rounds" (20 golpes ≈ 3 a 4 rounds)

export const DURACOES = [
    { id: 'curta', rotulo: 'Curta', golpes: 12, rounds: '≈ 2 rounds' },
    { id: 'normal', rotulo: 'Normal', golpes: 20, rounds: '≈ 3 a 4 rounds' },
    { id: 'longa', rotulo: 'Longa', golpes: 35, rounds: '≈ 6 rounds' }
];

const entre = (v, min, max) => Math.min(max, Math.max(min, v));
const positivo = (v, padrao) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : padrao; };

export function configVidaCombate(cenario) {
    const c = (cenario && cenario.vidaCombate) || {};
    return {
        ativa: c.ativa === true,
        quando: c.quando === 'combate' ? 'combate' : 'sempre',
        golpeReferencia: positivo(c.golpeReferencia, GOLPE_REFERENCIA_PADRAO),
        golpes: positivo(c.golpes, GOLPES_PADRAO),
        vidaMediana: positivo(c.vidaMediana, 0)
    };
}

export function configDoPersonagem(ficha) {
    const c = (ficha && ficha.vidaCombate) || {};
    return {
        modo: c.modo === 'sim' || c.modo === 'nao' ? c.modo : 'auto',
        ajuste: entre(positivo(c.ajuste, 1), AJUSTE_MIN, AJUSTE_MAX)
    };
}

export function participaDaVidaCombate(ficha) {
    if (!ficha) return false;
    const { modo } = configDoPersonagem(ficha);
    if (modo === 'sim') return true;
    if (modo === 'nao') return false;
    return !ehNpc(ficha);
}

const vidaExibida = (ficha) => getVidaMaxBrutaNpc(ficha) / FATOR_EXIBICAO_VITAIS;

// Mediana da Vida máxima (escala exibida) dos JOGADORES: o "personagem médio" da mesa, que fica com resistência ×1.
export function medianaVidaJogadores(personagens) {
    const vidas = Object.values(personagens || {})
        .filter(f => f && !ehNpc(f))
        .map(vidaExibida)
        .filter(v => v > 0)
        .sort((a, b) => a - b);
    if (vidas.length === 0) return 0;
    const meio = Math.floor(vidas.length / 2);
    return Math.round(vidas.length % 2 ? vidas[meio] : (vidas[meio - 1] + vidas[meio]) / 2);
}

// A Vida da ficha ainda pesa um pouco: raiz quarta da razão com a mediana, presa entre 0,7 e 1,5.
export function fatorResistencia(vidaFicha, mediana) {
    if (!(vidaFicha > 0) || !(mediana > 0)) return 1;
    return entre(Math.pow(vidaFicha / mediana, 0.25), RESISTENCIA_MIN, RESISTENCIA_MAX);
}

// Os números de UM personagem com a configuração atual, ignorando se a regra está valendo agora (para a tela do Mestre).
export function detalharVidaCombate(ficha, cenario) {
    const cfg = configVidaCombate(cenario);
    const vidaFicha = vidaExibida(ficha);
    const { ajuste } = configDoPersonagem(ficha);
    const resistencia = fatorResistencia(vidaFicha, cfg.vidaMediana);
    const vidaCombate = Math.max(1, Math.round(cfg.golpeReferencia * cfg.golpes * resistencia * ajuste));
    return { participa: participaDaVidaCombate(ficha), vidaFicha, vidaCombate, resistencia, ajuste, fator: vidaFicha > 0 ? vidaFicha / vidaCombate : 1 };
}

// 'combate' = com QUALQUER combate iniciado na mesa (o combate é por Cena, e a Cena em que ele roda nem sempre é a ativa).
export function vidaCombateValendo(cenario) {
    const cfg = configVidaCombate(cenario);
    if (!cfg.ativa) return false;
    return cfg.quando === 'sempre' || Object.keys((cenario && cenario.combates) || {}).some(id => combateAtivo(cenario, id));
}

// Quanto cada ponto de golpe tira da barra deste personagem AGORA (1 = regra desligada ou não vale para ele).
export function fatorVidaCombate(ficha, cenario) {
    try {
        if (!vidaCombateValendo(cenario) || !participaDaVidaCombate(ficha)) return 1;
        const f = detalharVidaCombate(ficha, cenario).fator;
        return Number.isFinite(f) && f > 0 ? f : 1;
    } catch (e) {
        return 1;
    }
}

// Pontos de golpe -> pontos na barra (inteiro; um golpe que causa dano nunca vira 0). Sem a regra, devolve o valor como veio.
export function paraBarra(valor, fator) {
    const v = Number(valor) || 0;
    const f = Number(fator);
    if (!(v > 0)) return 0;
    if (!Number.isFinite(f) || !(f > 0) || f === 1) return v;
    return Math.max(1, Math.round(v * f));
}

// O caminho inverso, para o que nasce como fração da barra (dado proporcional à Vida): vira pontos de golpe na ORIGEM e segue o caminho
// normal (escudo, gatilhos, Reflexo e barra), sem exceções adiante.
export function paraPontos(naBarra, fator) {
    const v = Number(naBarra) || 0;
    const f = Number(fator);
    if (!(v > 0)) return 0;
    if (!Number.isFinite(f) || !(f > 0) || f === 1) return v;
    return Math.max(1, Math.round(v / f));
}

// "% da Vida" em pontos de golpe: a Vida máxima "vista" por curas e escudos percentuais.
export function vidaMaxEmPontos(vidaMaxExibida, fator) {
    const f = Number(fator);
    return Number.isFinite(f) && f > 0 ? vidaMaxExibida / f : vidaMaxExibida;
}

export function textoNaBarra(pontos, naBarra) {
    if (naBarra === undefined || naBarra === null || Math.floor(naBarra) === Math.floor(pontos)) return '';
    return `❤️‍🔥 Vida de Combate: ${Math.floor(naBarra).toLocaleString('pt-BR')} na barra`;
}
