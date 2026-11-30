// ==========================================
// 🏞️ CENÁRIOS PRONTOS PARA O MAPA
//
// Em vez de enviar uma imagem, o Mestre escolhe um bioma (Cidade, Floresta, Neve, Vulcânico...), o detalhe (simples ou elaborado)
// e uma semente. A cena guarda só { bioma, semente, detalhe } em `cena.fundo`; o app desenha o terreno vista de cima (ver
// components/mapa/cenarioCanvas.js), igual para todos os jogadores, e trocar a semente gera outra versão do mesmo bioma.
// Esta parte é PURA (sem canvas): ruído, cor do terreno por ponto e a lista de objetos (árvores, casas, rochas...), testável.
// A imagem enviada pelo Mestre (cena.img) continua funcionando: o fundo gerado só vale quando existe `cena.fundo`.
// ==========================================

export const TAMANHO_CENARIO = 30; // células por lado (MAP_SIZE do Mapa)

export const BIOMAS = [
    { id: 'cidade', nome: 'Cidade', emoji: '🏙️' },
    { id: 'vila', nome: 'Vila', emoji: '🏘️' },
    { id: 'floresta', nome: 'Floresta', emoji: '🌲' },
    { id: 'planicie', nome: 'Planície', emoji: '🌾' },
    { id: 'neve', nome: 'Neve', emoji: '❄️' },
    { id: 'gelo', nome: 'Gelo', emoji: '🧊' },
    { id: 'vulcanico', nome: 'Vulcânico', emoji: '🌋' },
    { id: 'magmatico', nome: 'Magmático', emoji: '🔥' },
    { id: 'deserto', nome: 'Deserto', emoji: '🏜️' },
    { id: 'montanhas', nome: 'Montanhas', emoji: '⛰️' },
    { id: 'montanhas_nevadas', nome: 'Montanhas Nevadas', emoji: '🏔️' },
    { id: 'rochoso', nome: 'Rochoso', emoji: '🪨' },
    { id: 'ceu', nome: 'Céu', emoji: '☁️' },
    { id: 'caverna', nome: 'Caverna', emoji: '🕳️' },
];
export const DETALHES = [{ id: 'simples', nome: 'Simples' }, { id: 'elaborado', nome: 'Elaborado' }];

const IDS_BIOMA = new Set(BIOMAS.map(b => b.id));
const IDS_DETALHE = new Set(DETALHES.map(d => d.id));

export function nomeDoBioma(id) {
    const b = BIOMAS.find(x => x.id === id);
    return b ? b.nome : '';
}

export function sementeAleatoria() { return Math.floor(Math.random() * 1000000) + 1; }

// { bioma, semente, detalhe } válido ou null. É o que a cena guarda em `fundo`.
export function normalizarFundo(f) {
    if (!f || typeof f !== 'object' || !IDS_BIOMA.has(f.bioma)) return null;
    const s = Math.trunc(Number(f.semente));
    return {
        bioma: f.bioma,
        semente: Number.isFinite(s) && s > 0 ? s % 1000000007 : 1,
        detalhe: IDS_DETALHE.has(f.detalhe) ? f.detalhe : 'simples',
    };
}

// O fundo gerado da cena, ou null (a cena usa a imagem `img`, como sempre).
export function fundoGeradoDaCena(cena) {
    return cena ? normalizarFundo(cena.fundo) : null;
}

// ---------- ruído determinístico ----------
export function criarRng(semente) {
    let a = (Math.trunc(Number(semente)) || 1) >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function hash2(ix, iy, s) {
    let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(s, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export function ruido(x, y, s) {
    const x0 = Math.floor(x); const y0 = Math.floor(y);
    const fx = x - x0; const fy = y - y0;
    const u = fx * fx * (3 - 2 * fx); const v = fy * fy * (3 - 2 * fy);
    const a = hash2(x0, y0, s); const b = hash2(x0 + 1, y0, s); const c = hash2(x0, y0 + 1, s); const d = hash2(x0 + 1, y0 + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x, y, s, oitavas = 3) {
    let v = 0; let amp = 0.5; let f = 1; let total = 0;
    for (let i = 0; i < oitavas; i++) { v += ruido(x * f, y * f, s + i * 101) * amp; total += amp; amp *= 0.5; f *= 2; }
    return v / total;
}

const lim = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (c1, c2, t) => [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t];
const escurecer = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
// Gradiente por faixas: stops = [[limite, [r,g,b]], ...] em ordem crescente.
function grad(stops, v) {
    if (v <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
        if (v <= stops[i][0]) {
            const [l0, c0] = stops[i - 1]; const [l1, c1] = stops[i];
            return mix(c0, c1, (v - l0) / ((l1 - l0) || 1));
        }
    }
    return stops[stops.length - 1][1];
}

const GRAMA = [[0, [88, 142, 60]], [0.5, [112, 164, 72]], [1, [146, 186, 90]]];
const RIO = [34, 96, 150];

// Rio sinuoso (só no detalhe elaborado): distância horizontal ao eixo em x(y).
function distanciaRio(x, y, s) {
    const eixo = 15 + 7 * Math.sin(y * 0.21 + (s % 17)) + 3 * Math.sin(y * 0.53 + (s % 7));
    return Math.abs(x - eixo);
}

// ---------- terreno ----------
// Cor [r,g,b] e se dá para pôr objeto em cima ("solido") no ponto (x, y) em unidades de célula.
export function terrenoEm(bioma, x, y, semente, elaborado = false) {
    const n = (esc, oit = 3, off = 0) => fbm(x * esc, y * esc, semente + off, oit);
    const fino = elaborado ? (ruido(x * 5, y * 5, semente + 7) - 0.5) * 0.12 : 0;
    let cor; let solido = true;
    switch (bioma) {
        case 'planicie': {
            cor = grad(GRAMA, n(0.16));
            if (elaborado && distanciaRio(x, y, semente) < 1.1) { cor = RIO; solido = false; }
            break;
        }
        case 'floresta': {
            cor = grad([[0, [24, 62, 32]], [0.55, [38, 84, 42]], [1, [60, 108, 52]]], n(0.22));
            if (elaborado && distanciaRio(x, y, semente) < 1.0) { cor = RIO; solido = false; }
            break;
        }
        case 'vila': {
            cor = grad(GRAMA, n(0.16));
            const eixo = 15 + 6 * Math.sin(y * 0.22 + (semente % 11));
            if (Math.abs(x - eixo) < 1.0 || Math.abs(y - (14 + 5 * Math.sin(x * 0.2 + (semente % 5)))) < 0.8) { cor = grad([[0, [150, 118, 78]], [1, [178, 146, 100]]], n(0.5, 2, 3)); solido = false; }
            else if (elaborado && Math.hypot(x - ((semente % 9) + 6), y - ((semente % 13) + 8)) < 2.2) { cor = RIO; solido = false; }
            break;
        }
        case 'cidade': {
            const passo = 7; const off = semente % 3;
            const rx = ((x + off) % passo + passo) % passo; const ry = ((y + off) % passo + passo) % passo;
            if (rx < 1.5 || ry < 1.5) { cor = mix([54, 56, 64], [70, 72, 80], n(0.6, 2, 5)); solido = false; }
            else {
                const parque = elaborado && hash2(Math.floor((x + off) / passo), Math.floor((y + off) / passo), semente) < 0.22;
                cor = parque ? grad(GRAMA, n(0.3, 2, 9)) : mix([112, 114, 122], [138, 140, 148], n(0.5, 2, 6));
                if (parque) solido = true;
            }
            break;
        }
        case 'neve': {
            cor = grad([[0, [208, 222, 238]], [1, [248, 251, 255]]], n(0.2));
            break;
        }
        case 'gelo': {
            cor = grad([[0, [138, 192, 224]], [0.6, [188, 228, 246]], [1, [232, 247, 255]]], n(0.17));
            const r = Math.abs(n(0.3, 2, 11) - 0.5);
            if (r < 0.012) cor = mix(cor, [248, 252, 255], 0.7);
            else if (r < 0.022) cor = mix(cor, [96, 150, 196], 0.45);
            break;
        }
        case 'vulcanico': {
            cor = grad([[0, [30, 28, 32]], [1, [82, 74, 74]]], n(0.2));
            const r = Math.abs(n(0.26, 3, 13) - 0.5);
            if (r < 0.016) { cor = mix([255, 150, 40], [255, 70, 20], r / 0.016); solido = false; }
            else if (r < 0.03) cor = mix(cor, [150, 40, 20], 0.5);
            break;
        }
        case 'magmatico': {
            const v = n(0.13, 4, 17);
            if (v < 0.43) { cor = grad([[0, [255, 214, 70]], [1, [232, 72, 22]]], v / 0.43); solido = false; }
            else if (v < 0.48) { cor = mix([232, 72, 22], [38, 28, 26], (v - 0.43) / 0.05); solido = false; }
            else cor = grad([[0.48, [40, 30, 28]], [1, [96, 76, 68]]], v);
            break;
        }
        case 'deserto': {
            const f = n(0.1, 3, 19);
            const duna = 0.5 + 0.5 * Math.sin(x * 0.45 + y * 0.18 + f * 9);
            cor = grad([[0, [190, 152, 92]], [1, [238, 208, 142]]], duna);
            break;
        }
        case 'montanhas':
        case 'montanhas_nevadas': {
            const e = n(0.1, 4, 23);
            const sombra = 1 + (n(0.1, 4, 23) - fbm((x + 0.35) * 0.1, (y + 0.35) * 0.1, semente + 23, 4)) * 9;
            const stops = bioma === 'montanhas'
                ? [[0, [78, 102, 66]], [0.45, [118, 112, 90]], [0.7, [148, 140, 128]], [1, [196, 192, 184]]]
                : [[0, [92, 108, 98]], [0.4, [148, 154, 160]], [0.62, [222, 230, 238]], [1, [252, 253, 255]]];
            cor = escurecer(grad(stops, e), lim(sombra, 0.7, 1.3));
            solido = e < 0.74;
            break;
        }
        case 'rochoso': {
            cor = grad([[0, [92, 88, 84]], [1, [150, 144, 136]]], n(0.3, 3, 29));
            if (Math.abs(n(0.34, 2, 31) - 0.5) < 0.012) cor = escurecer(cor, 0.6);
            break;
        }
        case 'ceu': {
            const base = grad([[0, [66, 134, 226]], [1, [156, 204, 250]]], y / TAMANHO_CENARIO);
            const c = n(0.13, 4, 37);
            if (c > 0.52) { const t = lim((c - 0.52) / 0.18, 0, 1); cor = mix(base, [255, 255, 255], t * 0.92); } else cor = base;
            break;
        }
        case 'caverna': {
            cor = grad([[0, [40, 33, 33]], [1, [90, 77, 68]]], n(0.25));
            const lago = n(0.1, 3, 41);
            if (lago < 0.34) { cor = grad([[0, [16, 40, 74]], [1, [42, 86, 128]]], lago / 0.34); solido = false; }
            break;
        }
        default:
            cor = [60, 60, 60];
    }
    if (fino) cor = [cor[0] * (1 + fino), cor[1] * (1 + fino), cor[2] * (1 + fino)];
    return { cor: [lim(Math.round(cor[0]), 0, 255), lim(Math.round(cor[1]), 0, 255), lim(Math.round(cor[2]), 0, 255)], solido };
}

// ---------- objetos ----------
// Espalha `quantidade` objetos do tipo em pontos sólidos, a pelo menos `distMin` células uns dos outros.
function espalhar(rng, lista, bioma, semente, elaborado, { tipo, quantidade, distMin = 1.4, tamanho = [0.7, 1.1], variantes = 1, extra = null }) {
    let tentativas = 0; let colocados = 0;
    const t = TAMANHO_CENARIO;
    while (colocados < quantidade && tentativas < quantidade * 25) {
        tentativas++;
        const x = 0.8 + rng() * (t - 1.6); const y = 0.8 + rng() * (t - 1.6);
        if (!terrenoEm(bioma, x, y, semente, elaborado).solido) continue;
        if (lista.some(o => Math.hypot(o.x - x, o.y - y) < Math.max(distMin, (o.tamanho + 0.5) * 0.9))) continue;
        const tam = tamanho[0] + rng() * (tamanho[1] - tamanho[0]);
        lista.push({ tipo, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, tamanho: Math.round(tam * 100) / 100, variante: Math.floor(rng() * variantes), ...(extra ? extra(rng) : {}) });
        colocados++;
    }
}

const PLANOS = {
    planicie: (e) => [{ tipo: 'arvore', quantidade: e ? 14 : 8, distMin: 3, tamanho: [0.9, 1.4], variantes: 2 }, { tipo: 'arbusto', quantidade: e ? 26 : 12, tamanho: [0.4, 0.7] }, { tipo: 'pedra', quantidade: e ? 10 : 4, tamanho: [0.3, 0.6] }, ...(e ? [{ tipo: 'flor', quantidade: 60, distMin: 0.5, tamanho: [0.15, 0.25], variantes: 4 }] : [])],
    floresta: (e) => [{ tipo: 'arvore', quantidade: e ? 70 : 46, distMin: 1.7, tamanho: [1.0, 1.7], variantes: 2 }, { tipo: 'arbusto', quantidade: e ? 24 : 10, tamanho: [0.4, 0.7] }, { tipo: 'pedra', quantidade: e ? 12 : 5, tamanho: [0.3, 0.7] }],
    vila: (e) => [{ tipo: 'casa', quantidade: e ? 12 : 8, distMin: 4, tamanho: [1.5, 2.1], variantes: 3 }, { tipo: 'arvore', quantidade: e ? 18 : 10, distMin: 2.2, tamanho: [0.9, 1.3], variantes: 2 }, { tipo: 'arbusto', quantidade: e ? 16 : 6, tamanho: [0.4, 0.6] }],
    cidade: (e) => [{ tipo: 'predio', quantidade: e ? 34 : 24, distMin: 3.4, tamanho: [2.2, 3.4], variantes: 4 }, ...(e ? [{ tipo: 'arvore', quantidade: 24, distMin: 2, tamanho: [0.7, 1.0], variantes: 2 }] : [])],
    neve: (e) => [{ tipo: 'pinheiro', quantidade: e ? 26 : 14, distMin: 2.4, tamanho: [1.0, 1.6], extra: () => ({ neve: true }) }, { tipo: 'pedra', quantidade: e ? 14 : 6, tamanho: [0.4, 0.8], extra: () => ({ neve: true }) }],
    gelo: (e) => [{ tipo: 'cristal', quantidade: e ? 22 : 12, distMin: 2, tamanho: [0.8, 1.5], extra: () => ({ gelo: true }) }, { tipo: 'pedra', quantidade: e ? 8 : 3, tamanho: [0.4, 0.7], extra: () => ({ neve: true }) }],
    vulcanico: (e) => [{ tipo: 'pedra', quantidade: e ? 26 : 14, tamanho: [0.5, 1.1], extra: () => ({ escura: true }) }, { tipo: 'pico', quantidade: e ? 5 : 2, distMin: 5, tamanho: [1.8, 2.6], extra: () => ({ escura: true }) }],
    magmatico: (e) => [{ tipo: 'pedra', quantidade: e ? 24 : 12, tamanho: [0.5, 1.1], extra: () => ({ escura: true }) }, { tipo: 'cristal', quantidade: e ? 12 : 4, distMin: 3, tamanho: [0.7, 1.2], extra: () => ({ brasa: true }) }],
    deserto: (e) => [{ tipo: 'cacto', quantidade: e ? 18 : 9, distMin: 2.2, tamanho: [0.7, 1.2], variantes: 2 }, { tipo: 'pedra', quantidade: e ? 14 : 6, tamanho: [0.5, 1.0], extra: () => ({ arenosa: true }) }],
    montanhas: (e) => [{ tipo: 'pico', quantidade: e ? 12 : 7, distMin: 3.4, tamanho: [2.0, 3.2] }, { tipo: 'pinheiro', quantidade: e ? 24 : 10, distMin: 1.8, tamanho: [0.8, 1.3] }, { tipo: 'pedra', quantidade: e ? 12 : 5, tamanho: [0.4, 0.8] }],
    montanhas_nevadas: (e) => [{ tipo: 'pico', quantidade: e ? 12 : 7, distMin: 3.4, tamanho: [2.0, 3.2], extra: () => ({ neve: true }) }, { tipo: 'pinheiro', quantidade: e ? 18 : 8, distMin: 2, tamanho: [0.8, 1.3], extra: () => ({ neve: true }) }, { tipo: 'pedra', quantidade: e ? 10 : 4, tamanho: [0.4, 0.8], extra: () => ({ neve: true }) }],
    rochoso: (e) => [{ tipo: 'pedra', quantidade: e ? 40 : 24, distMin: 1.2, tamanho: [0.6, 1.6] }, { tipo: 'pico', quantidade: e ? 4 : 2, distMin: 5, tamanho: [1.6, 2.4] }],
    ceu: (e) => [{ tipo: 'ilha', quantidade: e ? 6 : 3, distMin: 6, tamanho: [1.8, 3.0], variantes: 2 }],
    caverna: (e) => [{ tipo: 'estalagmite', quantidade: e ? 34 : 20, distMin: 1.6, tamanho: [0.6, 1.3] }, { tipo: 'cristal', quantidade: e ? 12 : 5, distMin: 3, tamanho: [0.6, 1.1], extra: () => ({ brilho: true }) }, { tipo: 'pedra', quantidade: e ? 14 : 6, tamanho: [0.4, 0.9] }],
};

// Descrição completa do cenário (dados puros): quem desenha (canvas) só segue esta lista. Mesmo fundo => mesma descrição.
export function descreverCenario(fundoBruto) {
    const fundo = normalizarFundo(fundoBruto);
    if (!fundo) return null;
    const elaborado = fundo.detalhe === 'elaborado';
    const rng = criarRng(fundo.semente * 7919 + 13);
    const objetos = [];
    (PLANOS[fundo.bioma](elaborado) || []).forEach(plano => espalhar(rng, objetos, fundo.bioma, fundo.semente, elaborado, plano));
    // Os maiores por último (desenhados por cima), os de baixo da imagem à frente dos de cima.
    objetos.sort((a, b) => (a.y + a.tamanho * 0.3) - (b.y + b.tamanho * 0.3));
    return { ...fundo, elaborado, tamanho: TAMANHO_CENARIO, objetos };
}

// Chave estável para guardar a imagem já desenhada.
export function chaveDoFundo(fundoBruto) {
    const f = normalizarFundo(fundoBruto);
    return f ? `${f.bioma}|${f.semente}|${f.detalhe}` : '';
}
