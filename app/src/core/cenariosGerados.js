// ==========================================
// 🏞️ CENÁRIOS PRONTOS PARA O MAPA
//
// Detalhe 'simples' = terreno com rios/parques, objetos e sombras; 'elaborado' = nível realista (relevo com luz, texturas de grama/areia/neve,
// água com margem, copas de árvore com folhagem, telhados, carros...). A descrição devolve `realista` para o desenhista escolher o nível.
//
// Em vez de enviar uma imagem, o Mestre escolhe um bioma (Cidade, Floresta, Neve, Vulcânico...), o detalhe (simples ou elaborado)
// e uma semente. A cena guarda só { bioma, semente, detalhe } em `cena.fundo`; o app desenha o terreno vista de cima (ver
// components/mapa/cenarioCanvas.js), igual para todos os jogadores, e trocar a semente gera outra versão do mesmo bioma.
// Esta parte é PURA (sem canvas): ruído, cor do terreno por ponto e a lista de objetos (árvores, casas, rochas...), testável.
// A imagem enviada pelo Mestre (cena.img) continua funcionando: o fundo gerado só vale quando existe `cena.fundo`.
// ==========================================

export const TAMANHO_CENARIO = 30; // células por lado do mapa padrão (MAP_SIZE do Mapa)
// 🗺️ Tamanhos de mapa que o Mestre pode escolher para uma cena (cena.tamanho). Sem tamanho (cenas antigas): 30, como
// sempre. O cenário gerado de 30 sai exatamente igual ao de antes (mesmo sorteio); maior, fica mais aberto (metade
// da densidade no de 60: o dobro de objetos em 4x a área).
export const TAMANHOS_MAPA = [30, 45, 60];
export const tamanhoValido = (n) => (TAMANHOS_MAPA.includes(Number(n)) ? Number(n) : TAMANHO_CENARIO);
// O lado do mapa (em casas) de uma cena.
export const tamanhoDaCena = (cena) => tamanhoValido(cena && cena.tamanho);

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
        tamanho: tamanhoValido(f.tamanho),
    };
}

// O fundo gerado da cena, ou null (a cena usa a imagem `img`, como sempre).
// O tamanho vem da própria cena (cena.tamanho), não do fundo guardado.
export function fundoGeradoDaCena(cena) {
    if (!cena || !cena.fundo || typeof cena.fundo !== 'object') return null;
    return normalizarFundo({ ...cena.fundo, tamanho: cena.tamanho });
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

// Água com margem: `d` = distância ao centro do rio/lago; dentro de `largura` é água (mais funda no meio), logo depois vem a margem de lama.
function aguaComMargem(d, largura, corTerra, realista, x, y) {
    if (d < largura) {
        if (!realista) return { cor: RIO, agua: true };
        const t = lim(d / largura, 0, 1);
        const onda = Math.sin(x * 5 + y * 3.4) * 0.5 + Math.sin(x * 2.3 - y * 4.1) * 0.5;
        const cor = mix([18, 62, 102], [74, 150, 176], Math.pow(t, 1.7));
        return { cor: mix(cor, [190, 226, 238], Math.max(0, onda) * 0.07 * t), agua: true };
    }
    if (realista && d < largura + 0.9) {
        const t = 1 - (d - largura) / 0.9;
        return { cor: mix(corTerra, [112, 92, 62], lim(t, 0, 1) * 0.75), agua: false };
    }
    return null;
}

// ---------- terreno ----------
// Cor [r,g,b] e se dá para pôr objeto em cima ("solido") no ponto (x, y) em unidades de célula.
export function terrenoEm(bioma, x, y, semente, elaborado = false, realista = false) {
    const n = (esc, oit = 3, off = 0) => fbm(x * esc, y * esc, semente + off, oit);
    const fino = elaborado ? (ruido(x * 5, y * 5, semente + 7) - 0.5) * 0.12 : 0;
    let cor; let solido = true; let solo = 'terra';
    switch (bioma) {
        case 'planicie': {
            cor = grad(GRAMA, n(0.16));
            if (elaborado) { const a = aguaComMargem(distanciaRio(x, y, semente), 1.1, cor, realista, x, y); if (a) { cor = a.cor; if (a.agua) { solido = false; solo = 'agua'; } } }
            break;
        }
        case 'floresta': {
            cor = grad([[0, [24, 62, 32]], [0.55, [38, 84, 42]], [1, [60, 108, 52]]], n(0.22));
            if (elaborado) { const a = aguaComMargem(distanciaRio(x, y, semente), 1.0, cor, realista, x, y); if (a) { cor = a.cor; if (a.agua) { solido = false; solo = 'agua'; } } }
            break;
        }
        case 'vila': {
            cor = grad(GRAMA, n(0.16));
            const eixo = 15 + 6 * Math.sin(y * 0.22 + (semente % 11));
            if (Math.abs(x - eixo) < 1.0 || Math.abs(y - (14 + 5 * Math.sin(x * 0.2 + (semente % 5)))) < 0.8) { cor = grad([[0, [150, 118, 78]], [1, [178, 146, 100]]], n(0.5, 2, 3)); solido = false; }
            else if (elaborado) { const a = aguaComMargem(Math.hypot(x - ((semente % 9) + 6), y - ((semente % 13) + 8)), 2.2, cor, realista, x, y); if (a) { cor = a.cor; if (a.agua) { solido = false; solo = 'agua'; } } }
            break;
        }
        case 'cidade': {
            const passo = 7; const off = semente % 3;
            const rx = ((x + off) % passo + passo) % passo; const ry = ((y + off) % passo + passo) % passo;
            if (rx < 1.5 || ry < 1.5) { cor = mix([54, 56, 64], [70, 72, 80], n(0.6, 2, 5)); solido = false; solo = 'rua'; }
            else if (realista && (rx < 1.95 || ry < 1.95)) { cor = [158, 158, 166]; }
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
            if (r < 0.016) { cor = mix([255, 150, 40], [255, 70, 20], r / 0.016); solido = false; solo = 'lava'; }
            else if (r < 0.03) cor = mix(cor, [150, 40, 20], 0.5);
            else if (realista && r < 0.075) cor = mix(cor, [190, 58, 20], (1 - (r - 0.03) / 0.045) * 0.4);
            break;
        }
        case 'magmatico': {
            const v = n(0.13, 4, 17);
            if (v < 0.43) { cor = grad([[0, [255, 214, 70]], [1, [232, 72, 22]]], v / 0.43); solido = false; solo = 'lava'; }
            else if (v < 0.48) { cor = mix([232, 72, 22], [38, 28, 26], (v - 0.43) / 0.05); solido = false; solo = 'lava'; }
            else {
                cor = grad([[0.48, [40, 30, 28]], [1, [96, 76, 68]]], v);
                if (realista && v < 0.6) cor = mix(cor, [170, 56, 22], (1 - (v - 0.48) / 0.12) * 0.42);
            }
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
            const base = grad([[0, [66, 134, 226]], [1, [156, 204, 250]]], Math.min(1, y / TAMANHO_CENARIO));
            const c = n(0.13, 4, 37);
            if (c > 0.52) { const t = lim((c - 0.52) / 0.18, 0, 1); cor = mix(base, [255, 255, 255], t * 0.92); } else cor = base;
            break;
        }
        case 'caverna': {
            cor = grad([[0, [54, 45, 43]], [1, [112, 97, 86]]], n(0.25));
            const lago = n(0.1, 3, 41);
            if (lago < 0.38) { cor = grad([[0, [16, 40, 74]], [1, [42, 86, 128]]], lago / 0.38); solido = false; solo = 'agua'; }
            else if (realista && lago < 0.44) cor = mix(cor, [28, 40, 52], (1 - (lago - 0.38) / 0.06) * 0.6);
            break;
        }
        default:
            cor = [60, 60, 60];
    }
    if (fino) cor = [cor[0] * (1 + fino), cor[1] * (1 + fino), cor[2] * (1 + fino)];
    return { cor: [lim(Math.round(cor[0]), 0, 255), lim(Math.round(cor[1]), 0, 255), lim(Math.round(cor[2]), 0, 255)], solido, solo };
}

// ---------- objetos ----------
// Espalha `quantidade` objetos do tipo em pontos sólidos, a pelo menos `distMin` células uns dos outros.
function espalhar(rng, lista, bioma, semente, elaborado, realista, { tipo, quantidade: porMapaPadrao, distMin = 1.4, tamanho = [0.7, 1.1], variantes = 1, extra = null, em = 'terra', junto = null }, t = TAMANHO_CENARIO) {
    let tentativas = 0; let colocados = 0;
    // No de 30, a quantidade do plano exatamente. Maior, cresce com o LADO (não com a área): 60×60 tem o dobro de objetos
    // em 4x a área — mais espaço livre para andar, que é o motivo de escolher um mapa maior.
    const quantidade = t === TAMANHO_CENARIO ? porMapaPadrao : Math.round(porMapaPadrao * t / TAMANHO_CENARIO);
    while (colocados < quantidade && tentativas < quantidade * 25) {
        tentativas++;
        const x = 0.8 + rng() * (t - 1.6); const y = 0.8 + rng() * (t - 1.6);
        const t0 = terrenoEm(bioma, x, y, semente, elaborado, realista);
        if (em === 'rua' ? t0.solo !== 'rua' : !t0.solido) continue;
        if (junto === 'agua' && ![[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].some(([dx, dy]) => terrenoEm(bioma, x + dx, y + dy, semente, elaborado, realista).solo === 'agua')) continue;
        if (lista.some(o => Math.hypot(o.x - x, o.y - y) < Math.max(distMin, (o.tamanho + 0.5) * 0.9))) continue;
        const tam = tamanho[0] + rng() * (tamanho[1] - tamanho[0]);
        lista.push({ tipo, x, y, tamanho: Math.round(tam * 100) / 100, variante: Math.floor(rng() * variantes), ...(extra ? extra(rng) : {}) });
        colocados++;
    }
}

// Planos por bioma. `e` = true sempre (rios, parques, sombras: o nível simples); `r` = nível realista: mais objetos e tipos extras.
const PLANOS = {
    planicie: (e, r) => [{ tipo: 'arvore', quantidade: r ? 26 : 14, distMin: 3, tamanho: r ? [1.2, 1.8] : [0.9, 1.4], variantes: 2 }, { tipo: 'arbusto', quantidade: r ? 34 : 26, tamanho: [0.4, 0.7] }, { tipo: 'pedra', quantidade: r ? 14 : 10, tamanho: [0.3, 0.6] }, { tipo: 'flor', quantidade: r ? 46 : 60, distMin: 0.5, tamanho: [0.12, 0.2], variantes: 4 }, ...(r ? [{ tipo: 'tufo', quantidade: 90, distMin: 0.7, tamanho: [0.3, 0.55], variantes: 3 }, { tipo: 'tronco', quantidade: 3, distMin: 4, tamanho: [0.9, 1.4] }, { tipo: 'junco', quantidade: 40, distMin: 0.6, tamanho: [0.3, 0.5], junto: 'agua' }] : [])],
    floresta: (e, r) => [{ tipo: 'arvore', quantidade: r ? 84 : 70, distMin: r ? 1.6 : 1.7, tamanho: [1.0, 1.7], variantes: 2 }, { tipo: 'arbusto', quantidade: r ? 34 : 24, tamanho: [0.4, 0.7] }, { tipo: 'pedra', quantidade: r ? 16 : 12, tamanho: [0.3, 0.7] }, ...(r ? [{ tipo: 'tronco', quantidade: 12, distMin: 3, tamanho: [0.9, 1.5] }, { tipo: 'cogumelo', quantidade: 12, distMin: 1, tamanho: [0.25, 0.4], variantes: 2 }, { tipo: 'samambaia', quantidade: 46, distMin: 0.9, tamanho: [0.5, 0.85] }, { tipo: 'junco', quantidade: 40, distMin: 0.6, tamanho: [0.3, 0.5], junto: 'agua' }] : [])],
    vila: (e, r) => [{ tipo: 'casa', quantidade: r ? 14 : 12, distMin: 4, tamanho: [1.5, 2.1], variantes: 3 }, { tipo: 'arvore', quantidade: r ? 30 : 18, distMin: 2.2, tamanho: r ? [1.1, 1.6] : [0.9, 1.3], variantes: 2 }, { tipo: 'arbusto', quantidade: r ? 22 : 16, tamanho: [0.4, 0.6] }, ...(r ? [{ tipo: 'horta', quantidade: 4, distMin: 4, tamanho: [2.2, 3.0] }, { tipo: 'poco', quantidade: 2, distMin: 8, tamanho: [0.7, 0.9] }, { tipo: 'tufo', quantidade: 70, distMin: 0.7, tamanho: [0.3, 0.5], variantes: 3 }, { tipo: 'junco', quantidade: 30, distMin: 0.6, tamanho: [0.3, 0.5], junto: 'agua' }] : [])],
    cidade: (e, r) => [{ tipo: 'predio', quantidade: r ? 40 : 34, distMin: 3.4, tamanho: [2.2, 3.4], variantes: 4 }, { tipo: 'arvore', quantidade: 24, distMin: 2, tamanho: [0.7, 1.0], variantes: 2 }, ...(r ? [{ tipo: 'carro', quantidade: 26, distMin: 2.2, tamanho: [0.8, 1.0], variantes: 5, em: 'rua' }] : [])],
    neve: (e, r) => [{ tipo: 'pinheiro', quantidade: r ? 32 : 26, distMin: 2.4, tamanho: r ? [1.5, 2.3] : [1.0, 1.6], extra: () => ({ neve: true }) }, { tipo: 'pedra', quantidade: r ? 18 : 14, tamanho: [0.4, 0.8], extra: () => ({ neve: true }) }, ...(r ? [{ tipo: 'tufo', quantidade: 30, distMin: 1, tamanho: [0.3, 0.5], extra: () => ({ neve: true }) }, { tipo: 'tronco', quantidade: 5, distMin: 4, tamanho: [0.9, 1.4], extra: () => ({ neve: true }) }] : [])],
    gelo: (e, r) => [{ tipo: 'cristal', quantidade: r ? 30 : 22, distMin: 2, tamanho: [0.8, 1.5], extra: () => ({ gelo: true }) }, { tipo: 'pedra', quantidade: r ? 12 : 8, tamanho: [0.4, 0.7], extra: () => ({ neve: true }) }],
    vulcanico: (e, r) => [{ tipo: 'pedra', quantidade: r ? 34 : 26, tamanho: [0.5, 1.1], extra: () => ({ escura: true }) }, { tipo: 'pico', quantidade: r ? 7 : 5, distMin: 5, tamanho: [1.8, 2.6], extra: () => ({ escura: true }) }],
    magmatico: (e, r) => [{ tipo: 'pedra', quantidade: r ? 30 : 24, tamanho: [0.5, 1.1], extra: () => ({ escura: true }) }, { tipo: 'cristal', quantidade: r ? 16 : 12, distMin: 3, tamanho: [0.7, 1.2], extra: () => ({ brasa: true }) }],
    deserto: (e, r) => [{ tipo: 'cacto', quantidade: r ? 22 : 18, distMin: 2.2, tamanho: [0.7, 1.2], variantes: 2 }, { tipo: 'pedra', quantidade: r ? 20 : 14, tamanho: [0.5, 1.0], extra: () => ({ arenosa: true }) }, ...(r ? [{ tipo: 'tufo', quantidade: 34, distMin: 1.2, tamanho: [0.3, 0.55], extra: () => ({ seco: true }) }] : [])],
    montanhas: (e, r) => [{ tipo: 'pico', quantidade: r ? 14 : 12, distMin: 3.4, tamanho: [2.0, 3.2] }, { tipo: 'pinheiro', quantidade: r ? 32 : 24, distMin: 1.8, tamanho: [0.8, 1.3] }, { tipo: 'pedra', quantidade: r ? 18 : 12, tamanho: [0.4, 0.8] }, ...(r ? [{ tipo: 'tronco', quantidade: 4, distMin: 4, tamanho: [0.9, 1.4] }] : [])],
    montanhas_nevadas: (e, r) => [{ tipo: 'pico', quantidade: r ? 14 : 12, distMin: 3.4, tamanho: [2.0, 3.2], extra: () => ({ neve: true }) }, { tipo: 'pinheiro', quantidade: r ? 24 : 18, distMin: 2, tamanho: [0.8, 1.3], extra: () => ({ neve: true }) }, { tipo: 'pedra', quantidade: r ? 14 : 10, tamanho: [0.4, 0.8], extra: () => ({ neve: true }) }],
    rochoso: (e, r) => [{ tipo: 'pedra', quantidade: r ? 56 : 40, distMin: 1.2, tamanho: [0.6, 1.6] }, { tipo: 'pico', quantidade: r ? 6 : 4, distMin: 5, tamanho: [1.6, 2.4] }, ...(r ? [{ tipo: 'pedra', quantidade: 70, distMin: 0.5, tamanho: [0.15, 0.3] }] : [])],
    ceu: (e, r) => [{ tipo: 'ilha', quantidade: r ? 8 : 6, distMin: 6, tamanho: [1.8, 3.0], variantes: 2 }],
    caverna: (e, r) => [{ tipo: 'estalagmite', quantidade: r ? 44 : 34, distMin: 1.6, tamanho: [0.6, 1.3] }, { tipo: 'cristal', quantidade: r ? 16 : 12, distMin: 3, tamanho: [0.6, 1.1], extra: () => ({ brilho: true }) }, { tipo: 'pedra', quantidade: r ? 20 : 14, tamanho: [0.4, 0.9] }, ...(r ? [{ tipo: 'cogumelo', quantidade: 22, distMin: 1.2, tamanho: [0.25, 0.4], variantes: 2, extra: () => ({ brilho: true }) }, { tipo: 'junco', quantidade: 20, distMin: 0.7, tamanho: [0.3, 0.5], junto: 'agua' }] : [])],
};

// O plano de objetos de um bioma (o mesmo que o cenário usa), para o 3D espalhar enfeites em volta do tabuleiro.
export function planoDoBioma(bioma, realista = false) {
    const plano = Object.prototype.hasOwnProperty.call(PLANOS, bioma) ? PLANOS[bioma] : null;
    return typeof plano === 'function' ? plano(true, !!realista) : [];
}

// Descrição completa do cenário (dados puros): quem desenha (canvas) só segue esta lista. Mesmo fundo => mesma descrição.
export function descreverCenario(fundoBruto) {
    const fundo = normalizarFundo(fundoBruto);
    if (!fundo) return null;
    // 'simples' já traz rios, parques e sombras (elaborado = true); 'elaborado' é o nível realista (realista = true).
    const elaborado = true;
    const realista = fundo.detalhe === 'elaborado';
    const rng = criarRng(fundo.semente * 7919 + 13);
    const objetos = [];
    (PLANOS[fundo.bioma](elaborado, realista) || []).forEach(plano => espalhar(rng, objetos, fundo.bioma, fundo.semente, elaborado, realista, plano, fundo.tamanho));
    // Os maiores por último (desenhados por cima), os de baixo da imagem à frente dos de cima.
    objetos.sort((a, b) => (a.y + a.tamanho * 0.3) - (b.y + b.tamanho * 0.3));
    return { ...fundo, elaborado, realista, tamanho: fundo.tamanho, objetos };
}

// Chave estável para guardar a imagem já desenhada.
export function chaveDoFundo(fundoBruto) {
    const f = normalizarFundo(fundoBruto);
    // O tamanho só entra na chave quando não é o padrão (as chaves das cenas de 30 continuam as mesmas).
    return f ? `${f.bioma}|${f.semente}|${f.detalhe}${f.tamanho !== TAMANHO_CENARIO ? '|' + f.tamanho : ''}` : '';
}
