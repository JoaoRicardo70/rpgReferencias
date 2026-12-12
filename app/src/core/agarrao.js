// ==========================================
// ✊ AGARRÃO — regras puras. "Quem segura quem" é o estado Agarrado da ficha do alvo, cuja `fonte` é o nome do agarrador
// (os golpes já gravam assim; o Mestre também pode criar o agarrão no Mapa).
// ==========================================
import { condicoesDaFicha } from './condicoes.js';
import { getRawBase } from './attributes.js';
import { modificadorDezena } from './utils.js';
import { EMPURRAO_MAXIMO } from './empurrao.js';

export const DIFICULDADE_AGARRADO = 8; // somada no teste de quem arremessa o agarrado
export const STACKS_AGARRE_FIRME = 3; // o mesmo ponto em que o estado passa a imobilizar (core/estadosNovos.js)

const mesmo = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const estadoAgarrado = (ficha) => condicoesDaFicha(ficha).find(c => c.id === 'agarrado') || null;

// Os stacks do agarre de `agarrador` sobre esta ficha (0 = não está sendo segurado por ele).
export function agarrePor(fichaAlvo, agarrador) {
    const e = estadoAgarrado(fichaAlvo);
    return e && e.fonte && mesmo(e.fonte, agarrador) ? e.stacks : 0;
}

// Pares { agarrador, alvo, firme } entre as fichas { nome: ficha }. Agarrão sem agarrador conhecido fica de fora.
export function listarAgarroes(fichas) {
    return Object.entries(fichas || {}).map(([alvo, ficha]) => {
        const e = estadoAgarrado(ficha);
        return e?.fonte && !mesmo(e.fonte, alvo) ? { agarrador: e.fonte, alvo, firme: e.stacks >= STACKS_AGARRE_FIRME } : null;
    }).filter(Boolean);
}

export const DIRECOES_DO_AGARRAO = [
    { id: 'longe', rotulo: 'Para longe de quem segura' },
    { id: 'n', rotulo: '↑ Norte', v: [0, -1] }, { id: 'ne', rotulo: '↗ Nordeste', v: [1, -1] },
    { id: 'l', rotulo: '→ Leste', v: [1, 0] }, { id: 'se', rotulo: '↘ Sudeste', v: [1, 1] },
    { id: 's', rotulo: '↓ Sul', v: [0, 1] }, { id: 'so', rotulo: '↙ Sudoeste', v: [-1, 1] },
    { id: 'o', rotulo: '← Oeste', v: [-1, 0] }, { id: 'no', rotulo: '↖ Noroeste', v: [-1, -1] },
    { id: 'chao', rotulo: '⤓ Contra o chão' },
];

// Sem golpe para medir, a distância vem da Força: 4 casas, +2 a cada 5 pontos de vantagem, +2 ou +4 pela vantagem de Poder.
export function casasDoAgarrao({ fichaAtacante, fichaAlvo, vantagem = 0 } = {}) {
    const forca = (f) => modificadorDezena(getRawBase(f, 'forca'));
    const sobra = Math.max(0, forca(fichaAtacante) - forca(fichaAlvo));
    return Math.min(EMPURRAO_MAXIMO, 4 + 2 * Math.floor(sobra / 5) + (vantagem >= 2 ? 4 : vantagem === 1 ? 2 : 0));
}

export const forcaDoAgarrao = ({ casas = 0, vantagem = 0 } = {}) => Math.floor(casas / 2) + (vantagem >= 2 ? 6 : vantagem === 1 ? 3 : 0);

// Para onde o agarrado voa. null = "para longe" sem direção definida (os dois na mesma casa).
export function destinoDoAgarrao({ posAtacante, posAlvo, direcao = 'longe', casas, escala = 1.5 }) {
    if (!posAlvo || !(casas > 0)) return null;
    const metros = Number(escala) > 0 ? Number(escala) : 1.5;
    const z = Number(posAlvo.z) || 0;
    if (direcao === 'chao') return { x: posAlvo.x, y: posAlvo.y, z: Math.round((z - casas * metros) * 10) / 10 };
    let v = DIRECOES_DO_AGARRAO.find(d => d.id === direcao)?.v;
    if (!v) {
        if (!posAtacante) return null;
        v = [posAlvo.x - posAtacante.x, posAlvo.y - posAtacante.y];
    }
    const tamanho = Math.hypot(v[0], v[1]);
    if (!(tamanho > 0)) return null;
    return { x: Math.round(posAlvo.x + (v[0] / tamanho) * casas), y: Math.round(posAlvo.y + (v[1] / tamanho) * casas), z };
}
