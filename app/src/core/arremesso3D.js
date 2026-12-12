// 💥 Arremesso no 3D: quem é arremessado não anda nem contorna nada, sai voando em linha reta até onde as regras
// (core/obstaculos.js) disseram que ele parou, com um arco leve e, se bateu em algo, um tranco na direção da batida.
// Também as contas dos efeitos: onda do impacto e estilhaços das estruturas quebradas. Tudo em casas (1 casa = 1 unidade).

export const SEGUNDOS_POR_CASA_ARREMESSADO = 0.07;
export const DURACAO_MINIMA_ARREMESSO = 0.45;
export const DURACAO_MAXIMA_ARREMESSO = 1.6;
export const ARCO_POR_CASA = 0.12; // quanto o arco sobe por casa de distância
export const ARCO_MAXIMO = 1.5;
export const PONTOS_DO_VOO = 16; // pontos da curva (o desenho anda reto entre eles)
export const AVANCO_NA_BATIDA = 0.4; // quanto ele avança em direção ao que bateu antes de voltar para a casa final

export const DURACAO_DO_EFEITO = 2.5; // segundos: o mesmo tempo da animação do 2D (useAnimacaoArremesso)
export const DURACAO_DA_ONDA = 0.8;
export const ESTILHACOS_POR_CASA = 7;
export const GRAVIDADE = 14; // casas/s²
export const ALTURA_DO_CHAO_DOS_ESTILHACOS = 0.05;

const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const numero = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// A casa [x, y] de uma lista do efeito, se for válida.
function casaValida(c) {
    return Array.isArray(c) && Number.isFinite(Number(c[0])) && Number.isFinite(Number(c[1])) ? [Number(c[0]), Number(c[1])] : null;
}

// O efeito (cenario.efeitoArremesso) é deste token parado nesta posição? Pelo nome e, quando o efeito traz o destino,
// também pela casa (uma posição de outro movimento não vira arremesso).
export function arremessoDoToken(efeito, nome, x, y) {
    if (!efeito || !nome || efeito.nome !== nome) return null;
    const destino = casaValida(efeito.destino);
    if (destino && (destino[0] !== x || destino[1] !== y)) return null;
    return efeito;
}

// O voo do arremesso. `de` = onde o token está desenhado agora [x, altura, z]; `para` = { x, y, alt } (casa e altura em
// casas). `impacto` = a casa [x, y] em que ele bateu (ou null). Devolve um trajeto como o de core/movimento3D.js
// ({ voando, pontos, comprimento, duracao }) com `arremesso: true`, ou null se não há para onde ir.
export function trajetoDoArremesso(de, para, impacto = null) {
    if (!Array.isArray(de) || de.length < 3 || !para) return null;
    const x0 = numero(de[0]); const a0 = Math.max(0, numero(de[1])); const z0 = numero(de[2]);
    const x1 = numero(para.x) + 0.5; const z1 = numero(para.y) + 0.5; const a1 = Math.max(0, numero(para.alt));
    const horizontal = Math.hypot(x1 - x0, z1 - z0);
    if (horizontal < 1e-6 && Math.abs(a1 - a0) < 1e-6 && !casaValida(impacto)) return null;
    // Jogado contra o chão (termina mais baixo) não faz arco para cima.
    const arco = a1 >= a0 ? Math.min(ARCO_MAXIMO, horizontal * ARCO_POR_CASA) : 0;
    const pontos = [];
    for (let i = 0; i <= PONTOS_DO_VOO; i++) {
        const u = i / PONTOS_DO_VOO;
        pontos.push([x0 + (x1 - x0) * u, a0 + (a1 - a0) * u + arco * 4 * u * (1 - u), z0 + (z1 - z0) * u]);
    }
    // Bateu em algo na casa ao lado: avança um pouco até a batida e volta para a casa onde parou.
    const bateu = casaValida(impacto);
    if (bateu && (bateu[0] !== numero(para.x) || bateu[1] !== numero(para.y))) {
        const bx = bateu[0] + 0.5; const bz = bateu[1] + 0.5;
        const d = Math.hypot(bx - x1, bz - z1);
        if (d > 0 && d < 1.6) {
            pontos.push([x1 + ((bx - x1) / d) * AVANCO_NA_BATIDA, a1, z1 + ((bz - z1) / d) * AVANCO_NA_BATIDA]);
            pontos.push([x1, a1, z1]);
        }
    }
    let comprimento = 0;
    for (let i = 1; i < pontos.length; i++) {
        const p = pontos[i - 1]; const q = pontos[i];
        comprimento += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    }
    if (comprimento < 1e-6) return null;
    const duracao = limitar(comprimento * SEGUNDOS_POR_CASA_ARREMESSADO, DURACAO_MINIMA_ARREMESSO, DURACAO_MAXIMA_ARREMESSO);
    return { voando: true, arremesso: true, pontos, comprimento, duracao };
}

// Onde fica a onda de choque do impacto: a casa da batida, na altura em que ele terminou (no chão, se bateu no chão).
export function lugarDoImpacto(efeito, alturaFinal = 0) {
    const casa = casaValida(efeito?.impacto);
    if (!casa) return null;
    return [casa[0] + 0.5, Math.max(0, numero(alturaFinal)), casa[1] + 0.5];
}

// A onda no instante t (segundos desde o começo): cresce rápido e some.
export function ondaDeImpacto(t) {
    const u = limitar(numero(t) / DURACAO_DA_ONDA, 0, 1);
    const saida = 1 - (1 - u) * (1 - u);
    return { raio: 0.2 + 1.6 * saida, opacidade: 1 - u, visivel: u < 1 };
}

// Número pseudoaleatório estável (0..1) para uma casa e um índice: todos na mesa veem os mesmos estilhaços.
export function acaso(x, y, i, canal = 0) {
    let h = (Math.imul(numero(x) | 0, 73856093) ^ Math.imul(numero(y) | 0, 19349663) ^ Math.imul((i | 0) + 1, 83492791) ^ Math.imul(canal + 7, 2654435761)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Os estilhaços das estruturas quebradas (efeito.quebradas): cada um com posição inicial, velocidade, giro e tamanho.
export function estilhacosDasQuebradas(quebradas) {
    const lista = [];
    (Array.isArray(quebradas) ? quebradas : []).forEach((c) => {
        const casa = casaValida(c);
        if (!casa) return;
        const [x, y] = casa;
        for (let i = 0; i < ESTILHACOS_POR_CASA; i++) {
            const r = (canal) => acaso(x, y, i, canal);
            const angulo = r(1) * Math.PI * 2;
            const forca = 1 + r(2) * 2;
            lista.push({
                x: x + 0.2 + r(3) * 0.6,
                y: 0.2 + r(4) * 1.3,
                z: y + 0.2 + r(5) * 0.6,
                vx: Math.cos(angulo) * forca,
                vy: 2 + r(6) * 2.5,
                vz: Math.sin(angulo) * forca,
                giro: (r(7) - 0.5) * 12,
                tamanho: 0.08 + r(8) * 0.14,
            });
        }
    });
    return lista;
}

// Onde está um estilhaço no instante t: cai com gravidade e para no chão (para de deslizar quando encosta).
export function posicaoDoEstilhaco(e, t) {
    const tt = Math.max(0, numero(t));
    // Instante em que toca o chão: y + vy·t − g·t²/2 = chão.
    const c = e.y - ALTURA_DO_CHAO_DOS_ESTILHACOS;
    const pouso = (e.vy + Math.sqrt(e.vy * e.vy + 2 * GRAVIDADE * Math.max(0, c))) / GRAVIDADE;
    const voo = Math.min(tt, pouso);
    const y = tt >= pouso ? ALTURA_DO_CHAO_DOS_ESTILHACOS : e.y + e.vy * voo - (GRAVIDADE * voo * voo) / 2;
    return { x: e.x + e.vx * voo, y, z: e.z + e.vz * voo, angulo: e.giro * voo };
}

// Some aos poucos no último terço do efeito.
export function opacidadeDoEfeito(t, duracao = DURACAO_DO_EFEITO) {
    const u = numero(t) / duracao;
    if (u <= 2 / 3) return 1;
    return limitar((1 - u) * 3, 0, 1);
}

// Cores dos efeitos (tema neon do 3D, como as de core/relevo3D.js).
export const COR_IMPACTO = '#ffcc66';
export const COR_ESTILHACO = '#7a6a58';
