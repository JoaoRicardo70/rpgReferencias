// ==========================================
// 🎮 HUD 3D (resto do mockup): retratos de iniciativa no topo, cartão do personagem e painel de Movimento
// (components/mapa/MapaHud3D.jsx). Lógica pura: as mesmas regras que o 2D já usa, só reunidas para a tela cheia.
// ==========================================
import { getVitalMax, getVitalMaxEstavel, calcularBarrasVida, FATOR_EXIBICAO_VITAIS } from './vitals';
import { calcularFatorMultiplicadorForca, calcularPoderAtual } from './poder';
import { calcularCA } from './engine';
import { CATEGORIAS_PODER } from './categoriasPoder';
import { condicoesDaFicha, ESTADOS } from './condicoes';
import { resumoDeMovimento } from './movimentoInfo';
import { ocultoPara } from './invocacao';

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
        // 👥 O dono vê as próprias cópias invisíveis (core/invocacao.js > ocultoPara).
        .map(([nome, ficha]) => ({ nome, ficha, init: numero(ficha && ficha.iniciativa), oculto: ocultos.includes(nome), escondido: ocultoPara({ nome, ficha, tokensOcultos: ocultos, isMestre, meuNome }) }))
        .filter(e => !e.escondido)
        .filter(e => !naoDistingue || e.nome === meuNome)
        .sort((a, b) => b.init - a.init)
        .map(e => ({ ...e, rolou: e.init > 0, vez: !!daVez && e.init > 0 && daVez.nome === e.nome }));
}

// Vitais do cartão: os MESMOS da aba Ficha (StatusVitalsGrid + Energias Primordiais) e com a MESMA conta da barra dela
// (components/status/StatusSubComponents.jsx > StatusVitalBar): fator de Ascensão por vital nos 5 principais,
// calcularBarrasVida (total de todas as barras de Vida) e FATOR_EXIBICAO_VITAIS só nos 5 principais (PV/PM ficam de fora).
// Vital sem máximo fica de fora. `cor` = a cor que o jogador escolheu na aba Ficha (ficha.cores), se houver.
export const VITAIS_DO_CARTAO = [
    { chave: 'vida', rotulo: 'Vida' }, { chave: 'mana', rotulo: 'Mana' }, { chave: 'aura', rotulo: 'Aura' },
    { chave: 'chakra', rotulo: 'Chakra' }, { chave: 'corpo', rotulo: 'Corpo' },
    { chave: 'pv', rotulo: 'PV' }, { chave: 'pm', rotulo: 'PM' },
];
const PRINCIPAIS = ['vida', 'mana', 'aura', 'chakra', 'corpo'];
const corValida = (c) => (typeof c === 'string' && /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c.trim()) ? c.trim() : null);

export function vitaisDoCartao(ficha) {
    if (!ficha || typeof ficha !== 'object') return { vida: null, energias: [] };
    const lista = VITAIS_DO_CARTAO.map(({ chave, rotulo }) => {
        try {
            const principal = PRINCIPAIS.includes(chave);
            const fator = principal ? calcularFatorMultiplicadorForca(ficha, chave) : 1;
            const info = calcularBarrasVida(getVitalMax(chave, ficha) * fator, chave, ficha[chave] && ficha[chave].atual, getVitalMaxEstavel(chave, ficha) * fator);
            const exib = principal ? FATOR_EXIBICAO_VITAIS : 1;
            if (!info || !(info.totalMax > 0)) return null;
            return { chave, rotulo, atual: info.atual / exib, max: info.totalMax / exib, cor: corValida(ficha.cores && ficha.cores[chave]) };
        } catch (e) { return null; }
    }).filter(Boolean);
    return { vida: lista.find(v => v.chave === 'vida') || null, energias: lista.filter(v => v.chave !== 'vida') };
}

// ❤️ Vida falsa (ilusão sobre mim): a mesma troca da moldura do Mapa (MapaCombate.jsx > fichaBase) — só o que é
// mostrado muda; a ficha real não. `pct` null = sem ilusão.
export function fichaComVidaFalsa(ficha, pct) {
    if (!ficha || pct === null || pct === undefined || !Number.isFinite(Number(pct))) return ficha;
    let maximoReal = 0;
    try { maximoReal = getVitalMax('vida', ficha) * calcularFatorMultiplicadorForca(ficha, 'vida'); } catch (e) { return ficha; }
    return { ...ficha, vida: { ...(ficha.vida || {}), atual: (maximoReal * Number(pct)) / 100 } };
}

// CA da moldura do 2D: Evasiva e Resistência (core/engine.js > calcularCA).
export function defesasDoCartao(ficha) {
    if (!ficha) return null;
    try { return { eva: calcularCA(ficha, 'evasiva'), res: calcularCA(ficha, 'resistencia') }; } catch (e) { return null; }
}

// Nível de luta = o ⚡ Poder da moldura do 2D (core/poder.js > calcularPoderAtual, com o divisor da mesa). null se não der.
export function nivelDeLuta(ficha, divisorPoderMesa) {
    if (!ficha) return null;
    try {
        const r = calcularPoderAtual(ficha, divisorPoderMesa);
        return r && Number.isFinite(Number(r.poderGlobal)) ? Number(r.poderGlobal) : null;
    } catch (e) { return null; }
}

// Formas ligadas agora (Grimório: categorias de forma), na ordem da ficha.
export function formasAtivas(ficha) {
    return (Array.isArray(ficha && ficha.poderes) ? ficha.poderes : [])
        .filter(p => p && p.ativa && (CATEGORIAS_PODER.find(c => c.id === p.categoria) || {}).ehForma)
        .map(p => (typeof p.nome === 'string' && p.nome.trim() ? p.nome.trim() : 'Forma sem nome'));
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
