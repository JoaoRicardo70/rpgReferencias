// ==========================================
// 🎮 HUD 3D (resto do mockup): retratos de iniciativa no topo, cartão do personagem e painel de Movimento
// (components/mapa/MapaHud3D.jsx). Lógica pura: as mesmas regras que o 2D já usa, só reunidas para a tela cheia.
// ==========================================
import { getVitalMax, getVitalMaxEstavel, calcVitalScale, calcularBarrasVida, FATOR_EXIBICAO_VITAIS } from './vitals';
import { calcularFatorMultiplicadorForca } from './poder';
import { condicoesDaFicha, ESTADOS } from './condicoes';
import { resumoDeMovimento } from './movimentoInfo';

const numero = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// A ficha está nesta cena? (posicoes[cenaId] no sistema novo, posicao.cenaId no antigo — igual ao painel de Iniciativa.)
export function posicaoNaCena(ficha, cenaId) {
    if (!ficha) return null;
    if (ficha.posicoes && ficha.posicoes[cenaId]) return ficha.posicoes[cenaId];
    if (ficha.posicao && (ficha.posicao.cenaId || 'default') === cenaId) return ficha.posicao;
    return null;
}

// Retratos da faixa de iniciativa: quem está na cena, em ordem de iniciativa, com as MESMAS regras do painel de
// Iniciativa do 2D (MapaCombate.jsx > MapaIniciativaTracker): jogador não vê token oculto; cego sem distinguir só se vê.
// `vez` = quem está agindo (ordem[turnoIndex]).
export function retratosDaIniciativa({ jogadores, cenaId, tokensOcultos = [], isMestre = false, meuNome = '', naoDistingue = false, ordem = [], turnoIndex = 0 } = {}) {
    const ocultos = Array.isArray(tokensOcultos) ? tokensOcultos : [];
    const ordemSegura = Array.isArray(ordem) ? ordem : [];
    const daVez = ordemSegura.length > 0 ? ordemSegura[((Number(turnoIndex) || 0) % ordemSegura.length + ordemSegura.length) % ordemSegura.length] : null;
    return Object.entries(jogadores || {})
        .filter(([, f]) => posicaoNaCena(f, cenaId))
        .map(([nome, ficha]) => ({ nome, ficha, init: numero(ficha && ficha.iniciativa), oculto: ocultos.includes(nome) }))
        .filter(e => isMestre || !e.oculto)
        .filter(e => !naoDistingue || e.nome === meuNome)
        .sort((a, b) => b.init - a.init)
        .map(e => ({ ...e, rolou: e.init > 0, vez: !!daVez && e.init > 0 && daVez.nome === e.nome }));
}

// Vida e energias para o cartão, com o MESMO teto exibido da moldura do 2D (MapaHologramaAcao): fator de Ascensão por
// vital, escala de notação e FATOR_EXIBICAO_VITAIS. Energias sem máximo ficam de fora.
const ENERGIAS = [
    { chave: 'mana', rotulo: 'Mana' }, { chave: 'aura', rotulo: 'Aura' },
    { chave: 'chakra', rotulo: 'Chakra' }, { chave: 'corpo', rotulo: 'Corpo' },
];
export function vitaisDoCartao(ficha) {
    if (!ficha || typeof ficha !== 'object') return { vida: null, energias: [] };
    let vida = null;
    try {
        const fator = calcularFatorMultiplicadorForca(ficha, 'vida');
        const info = calcularBarrasVida(getVitalMax('vida', ficha) * fator, 'vida', ficha.vida && ficha.vida.atual, getVitalMaxEstavel('vida', ficha) * fator);
        if (info && info.totalMax > 0) vida = { atual: info.atual / FATOR_EXIBICAO_VITAIS, max: info.totalMax / FATOR_EXIBICAO_VITAIS };
    } catch (e) { vida = null; }
    const energias = ENERGIAS.map(({ chave, rotulo }) => {
        try {
            const fator = calcularFatorMultiplicadorForca(ficha, chave);
            const max = calcVitalScale(getVitalMax(chave, ficha) * fator, chave, getVitalMaxEstavel(chave, ficha) * fator).mxDisplay / FATOR_EXIBICAO_VITAIS;
            if (!(max > 0)) return null;
            return { chave, rotulo, atual: numero(ficha[chave] && ficha[chave].atual) / FATOR_EXIBICAO_VITAIS, max };
        } catch (e) { return null; }
    }).filter(Boolean);
    return { vida, energias };
}

// 0..100 para a largura da barra.
export const porcentagem = (atual, max) => (max > 0 ? Math.max(0, Math.min(100, (numero(atual) / max) * 100)) : 0);

// A posição está dentro da zona? (mesma conta do Mapa: maior diferença em x, y e altura convertida pela escala.)
export function dentroDaZona(pos, zona, escala = 1.5) {
    if (!pos || !zona) return false;
    const esc = numero(escala) > 0 ? numero(escala) : 1.5;
    const dX = Math.abs(numero(pos.x) - numero(zona.x));
    const dY = Math.abs(numero(pos.y) - numero(zona.y));
    const dZ = Math.floor(Math.abs(numero(pos.z) - numero(zona.z)) / esc);
    return Math.max(dX, dY, dZ) <= numero(zona.raio);
}

const ESTADO_POR_ID = Object.fromEntries(ESTADOS.map(e => [e.id, e]));

// Etiquetas do cartão: Voando (altitude), Oculto (só para quem pode saber), Na zona e os estados ativos.
export function etiquetasDoPersonagem({ ficha, nome, pos, tokensOcultos = [], zonas = [], cenaId, escala = 1.5, verOculto = false } = {}) {
    const lista = [];
    const z = numero(pos && pos.z);
    if (z > 0) lista.push({ id: 'voando', tipo: 'voando', texto: `Voando ${z} m` });
    if (verOculto && Array.isArray(tokensOcultos) && tokensOcultos.includes(nome)) lista.push({ id: 'oculto', tipo: 'oculto', texto: 'Oculto' });
    if (pos) {
        (Array.isArray(zonas) ? zonas : [])
            .filter(zo => zo && (zo.cenaId || 'default') === cenaId && dentroDaZona(pos, zo, escala))
            .forEach((zo, i) => lista.push({ id: 'zona' + (zo.id ?? i), tipo: 'zona', texto: `Na zona: ${zo.nome || 'Zona'}` }));
    }
    condicoesDaFicha(ficha).forEach(c => {
        const est = ESTADO_POR_ID[c.id];
        lista.push({ id: 'estado-' + c.id, tipo: 'estado', texto: `${est ? est.nome : c.id}${c.stacks > 1 ? ' ×' + c.stacks : ''}` });
    });
    return lista;
}

// Painel de Movimento: quadrados no turno (só em combate), velocidade 0 / bônus / multiplicador e a altitude.
export function movimentoDoPainel(ficha, nome = '', pos = null) {
    const r = resumoDeMovimento(ficha, nome);
    return {
        emCombate: r.emCombate,
        quadrados: r.quadradosNoTurno,
        velocidadeZero: r.velocidadeZero,
        bonus: r.bonusQuadrados,
        mult: r.mult,
        altitude: numero(pos && pos.z),
    };
}
