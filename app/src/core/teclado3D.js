// ⌨️ Andar pelo teclado no 3D (modos Seguir e 1ª pessoa): WASD/setas andam uma casa por passo na direção para onde a
// câmera olha (8 direções), Espaço sobe e Shift (ou C) desce, e dá para combinar (W + Espaço decola andando).
// Funções puras; quem lê o teclado é components/mapa/MovimentoPorTeclado3D.jsx. Casas em x/y, altitude em METROS (a das regras).
import { ALTURA_QUE_BLOQUEIA } from './movimento3D';
import { ALTURA_MAXIMA } from './obstaculos';

export const INTERVALO_DO_PASSO = 0.3; // segundos entre passos com a tecla segurada (o primeiro sai na hora)
// Um NPC (o Mestre atuando) grava cada passo direto no servidor, sem o debounce da própria ficha: o intervalo maior limita
// (throttle) essas gravações a no máximo 2 por segundo enquanto a tecla está segurada.
export const INTERVALO_DO_PASSO_NPC = 0.5;

// e.code (posição física da tecla: vale para teclado ABNT e outros) → ação.
export const TECLAS_DE_MOVIMENTO = {
    KeyW: 'frente', ArrowUp: 'frente',
    KeyS: 'tras', ArrowDown: 'tras',
    KeyA: 'esquerda', ArrowLeft: 'esquerda',
    KeyD: 'direita', ArrowRight: 'direita',
    Space: 'subir',
    ShiftLeft: 'descer', ShiftRight: 'descer', KeyC: 'descer',
};

export function acaoDaTecla(codigo) {
    return Object.prototype.hasOwnProperty.call(TECLAS_DE_MOVIMENTO, codigo) ? TECLAS_DE_MOVIMENTO[codigo] : null;
}

// O que as teclas seguradas pedem: frente (−1..1), lado (−1 esquerda..1 direita), subir (−1..1).
export function intencaoDasTeclas(acoes) {
    const tem = (a) => (acoes && typeof acoes.has === 'function' ? acoes.has(a) : false);
    return {
        frente: (tem('frente') ? 1 : 0) - (tem('tras') ? 1 : 0),
        lado: (tem('direita') ? 1 : 0) - (tem('esquerda') ? 1 : 0),
        subir: (tem('subir') ? 1 : 0) - (tem('descer') ? 1 : 0),
    };
}

// O passo na grade [dx, dy] para andar `frente`/`lado` olhando com este giro (core/camera3D.js: giro 0 olha para −Z,
// e a casa y cresce com Z). Arredonda para a mais próxima das 8 direções; sem intenção, [0, 0].
export function passoNaGrade(frente, lado, giro) {
    const g = Number(giro) || 0;
    const fx = -Math.sin(g); const fz = -Math.cos(g); // para a frente
    const dx = Math.cos(g); const dz = -Math.sin(g); // para a direita
    const vx = fx * (Number(frente) || 0) + dx * (Number(lado) || 0);
    const vz = fz * (Number(frente) || 0) + dz * (Number(lado) || 0);
    if (Math.hypot(vx, vz) < 1e-9) return [0, 0];
    const k = Math.round(Math.atan2(vz, vx) / (Math.PI / 4));
    const a = k * (Math.PI / 4);
    return [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
}

// Quantos metros cada passo de Espaço/Shift sobe ou desce: o menor inteiro (como o campo Z) que vale pelo menos uma casa
// na escala da cena. Assim subir/descer sempre conta 1 quadrado no movimento do turno (core/movimentoNoTurno.js usa
// floor(|Δz| / escala)); com arredondamento, 1 m numa escala de 1,2 m contaria 0 e voar sairia de graça.
export function metrosPorSubida(escala) {
    const e = Number(escala);
    return Math.max(1, Math.ceil((e > 0 ? e : 1.5) - 1e-9));
}

const chave = (x, y) => `${x}_${y}`;

// Altura (em metros) do relevo numa casa: `alturas` vem de alturasDoRelevo (em casas).
function relevoEmMetros(alturas, x, y, escala) {
    const casas = alturas && typeof alturas.get === 'function' ? Number(alturas.get(chave(x, y))) || 0 : 0;
    return casas * (Number(escala) > 0 ? Number(escala) : 1.5);
}

// Dá para estar nesta casa a esta altura (metros)? Obstáculo mais alto que a folga de passo bloqueia.
function cabe(alturas, x, y, metros, escala) {
    const folga = ALTURA_QUE_BLOQUEIA * (Number(escala) > 0 ? Number(escala) : 1.5);
    return relevoEmMetros(alturas, x, y, escala) <= metros + folga;
}

// O próximo passo a partir de `de` ({ x, y, z } com z em metros). Primeiro sobe/desce, depois anda (assim W + Espaço
// sobe e já tenta passar por cima). Não sai do mapa, não entra em obstáculo mais alto que ele, não corta quina na diagonal
// e não desce para dentro do que está embaixo. Devolve { x, y, z } ou null se nada muda.
// Quina: como o caminho a pé (core/movimento3D.js), a diagonal só passa se as duas casas ao lado estão livres.
export function proximoPasso(de, intencao, giro, { alturas = new Map(), mapSize = 0, escala = 1.5 } = {}) {
    if (!de || !intencao) return null;
    const x0 = Math.round(Number(de.x) || 0); const y0 = Math.round(Number(de.y) || 0);
    const z0 = Math.round(Number(de.z) || 0);
    const piso = (x, y) => Math.ceil(relevoEmMetros(alturas, x, y, escala) - 1e-9);
    let z = z0;
    if (intencao.subir > 0) z = Math.min(ALTURA_MAXIMA, z0 + metrosPorSubida(escala));
    if (intencao.subir < 0) z = Math.max(0, Math.max(Math.min(z0, piso(x0, y0)), z0 - metrosPorSubida(escala)));
    const [dx, dy] = passoNaGrade(intencao.frente, intencao.lado, giro);
    let x = x0 + dx; let y = y0 + dy;
    const dentro = (cx, cy) => cx >= 0 && cy >= 0 && (!(mapSize > 0) || (cx < mapSize && cy < mapSize));
    if (dx || dy) {
        const quina = dx && dy && (!cabe(alturas, x0 + dx, y0, z, escala) || !cabe(alturas, x0, y0 + dy, z, escala));
        if (!dentro(x, y) || !cabe(alturas, x, y, z, escala) || quina) { x = x0; y = y0; }
    }
    if (x === x0 && y === y0 && z === z0) return null;
    return { x, y, z };
}
