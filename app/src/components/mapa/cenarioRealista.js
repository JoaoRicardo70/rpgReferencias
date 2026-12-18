// ==========================================
// 🌄 CENÁRIO REALISTA (detalhe "elaborado")
//
// Segue a mesma descrição de core/cenariosGerados.js, mas pinta bem mais fino: relevo com luz vinda do canto superior esquerdo,
// textura de grama/areia/neve/rocha por cima do terreno, água com margem e reflexos, copas de árvore feitas de dezenas de folhas
// sombreadas, telhados com telhas, sombras suaves e uma luz geral. 1440x1440 px (48 px por casa). Sem canvas devolve false.
// ==========================================
import { TAMANHO_CENARIO, terrenoEm, criarRng, fbm } from '../../core/cenariosGerados';

export const PX_REAL = 48;
// 🗺️ Lado do mapa (casas) da descrição: 30 nas cenas de sempre, 45/60 nas maiores. `area` multiplica as quantidades
// pensadas para o mapa de 30 (mesma densidade em qualquer tamanho; no de 30, exatamente as mesmas).
const ladoDe = (d) => (d && d.tamanho) || TAMANHO_CENARIO;
const area = (c, qtd) => { const t = ladoDe(c.d); return t === TAMANHO_CENARIO ? qtd : Math.round(qtd * (t * t) / (TAMANHO_CENARIO * TAMANHO_CENARIO)); };
const PXT = 16; // o terreno-base é calculado em 16 px por casa e ampliado; a textura fina vem das camadas por cima

// ✨ Pontinho que brilha (brasas, musgo da caverna). `shadowBlur` junto com o modo 'lighter' faz o navegador
// reprocessar a tela inteira a cada ponto (no mapa 60×60, 30 s travado); então o brilho é desenhado uma vez num
// carimbo pequeno e só carimbado no cenário. Sem canvas (testes), desenha direto como antes.
const CARIMBOS = new Map();
function carimboDeBrilho(r, blur, cor, corBrilho) {
    const chave = `${r}|${blur}|${cor}|${corBrilho}`;
    if (CARIMBOS.has(chave)) return CARIMBOS.get(chave);
    const meio = Math.ceil(r + blur * 1.5) + 1;
    const tela = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    const sctx = tela && tela.getContext ? tela.getContext('2d') : null;
    let carimbo = null;
    if (sctx) {
        tela.width = meio * 2; tela.height = meio * 2;
        sctx.shadowColor = corBrilho; sctx.shadowBlur = blur; sctx.fillStyle = cor;
        sctx.beginPath(); sctx.arc(meio, meio, r, 0, Math.PI * 2); sctx.fill();
        carimbo = { tela, meio };
    }
    CARIMBOS.set(chave, carimbo); // null = este ambiente não tem canvas (testes): fica sempre no desenho direto
    return carimbo;
}
function pontoQueBrilha(ctx, x, y, r, blur, cor, corBrilho) {
    const rq = Math.max(0.5, Math.round(r * 2) / 2); const bq = Math.round(blur);
    const carimbo = carimboDeBrilho(rq, bq, cor, corBrilho);
    if (carimbo) { ctx.drawImage(carimbo.tela, x - carimbo.meio, y - carimbo.meio); return; }
    ctx.shadowColor = corBrilho; ctx.shadowBlur = blur; ctx.fillStyle = cor;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

const lim = (v, a, b) => Math.min(b, Math.max(a, v));
const rgb = (c, a = 1) => `rgba(${Math.round(lim(c[0], 0, 255))},${Math.round(lim(c[1], 0, 255))},${Math.round(lim(c[2], 0, 255))},${a})`;
const claro = (c, k) => [c[0] + k, c[1] + k, c[2] + k];
const escuro = (c, k) => [c[0] - k, c[1] - k, c[2] - k];
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const variar = (c, k, rng) => { const v = (rng() - 0.5) * 2 * k; return [c[0] + v, c[1] + v * 1.1, c[2] + v * 0.8]; };

// Relevo (amplitude da luz sobre o terreno) por bioma.
const RELEVO = { planicie: 1.0, floresta: 1.0, vila: 0.8, cidade: 0.15, neve: 0.8, gelo: 0.4, vulcanico: 2.2, magmatico: 2.2, deserto: 0.7, montanhas: 2.4, montanhas_nevadas: 2.4, rochoso: 2.2, ceu: 0, caverna: 1.8 };
const SOLO_COD = { terra: 0, agua: 1, lava: 2, rua: 3 };

// ---------- terreno-base com relevo ----------
function pintarTerrenoBase(ctx, d, lado) {
    const n = ladoDe(d) * PXT;
    const tmp = document.createElement('canvas'); tmp.width = n; tmp.height = n;
    const tctx = tmp.getContext('2d');
    const img = tctx.createImageData(n, n);
    const cores = new Float32Array(n * n * 3); const solo = new Uint8Array(n * n); const H = new Float32Array(n * n);
    const amp = RELEVO[d.bioma] ?? 1;
    for (let py = 0; py < n; py++) {
        for (let px = 0; px < n; px++) {
            const x = (px + 0.5) / PXT; const y = (py + 0.5) / PXT; const i = py * n + px;
            const t = terrenoEm(d.bioma, x, y, d.semente, true, true);
            H[i] = fbm(x * 0.55, y * 0.55, d.semente + 555, 3) + fbm(x * 1.7, y * 1.7, d.semente + 777, 2) * 0.18;
            const macro = 0.9 + 0.2 * fbm(x * 0.07, y * 0.07, d.semente + 888, 2);
            cores[i * 3] = t.cor[0] * macro; cores[i * 3 + 1] = t.cor[1] * macro; cores[i * 3 + 2] = t.cor[2] * macro;
            solo[i] = SOLO_COD[t.solo] ?? 0;
        }
    }
    for (let py = 0; py < n; py++) {
        for (let px = 0; px < n; px++) {
            const i = py * n + px;
            const vizinho = (px + 2 < n && py + 2 < n) ? H[i + 2 * n + 2] : H[i];
            const luz = solo[i] === 0 ? 1 + (H[i] - vizinho) * amp * 2.2 : 1;
            const o = i * 4;
            img.data[o] = lim(cores[i * 3] * luz, 0, 255); img.data[o + 1] = lim(cores[i * 3 + 1] * luz, 0, 255); img.data[o + 2] = lim(cores[i * 3 + 2] * luz, 0, 255); img.data[o + 3] = 255;
        }
    }
    tctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tmp, 0, 0, lado, lado);
    // Para as camadas de textura: cor e tipo de solo em qualquer ponto (unidades de casa).
    const amostra = (x, y) => {
        const ix = lim(Math.floor(x * PXT), 0, n - 1); const iy = lim(Math.floor(y * PXT), 0, n - 1); const i = iy * n + ix;
        return { cor: [img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2]], solo: solo[i] };
    };
    return amostra;
}

// ---------- camadas de textura ----------
function gramas(c, qtd, corBase = null) {
    const { ctx, rng, px, amostra } = c;
    ctx.lineCap = 'round';
    for (let i = 0, total = area(c, qtd); i < total; i++) {
        const x = rng() * ladoDe(c.d); const y = rng() * ladoDe(c.d);
        const a = amostra(x, y); if (a.solo !== 0) continue;
        const base = corBase || a.cor; const v = (rng() - 0.35) * 56;
        ctx.strokeStyle = rgb([base[0] + v * 0.5, base[1] + v, base[2] + v * 0.35], 0.8);
        ctx.lineWidth = 1 + rng() * 0.9;
        const ang = -Math.PI / 2 + (rng() - 0.5) * 1.4; const len = 6 + rng() * 11; const curva = (rng() - 0.5) * 6;
        const sx = x * px; const sy = y * px;
        ctx.beginPath(); ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + Math.cos(ang) * len * 0.5 + curva, sy + Math.sin(ang) * len * 0.5, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
        ctx.stroke();
    }
}

function luzManchada(c, qtd, alfa, composicao = 'soft-light', cor = [255, 250, 220]) {
    const { ctx, rng, lado } = c;
    ctx.save(); ctx.globalCompositeOperation = composicao;
    for (let i = 0, total = area(c, qtd); i < total; i++) {
        const x = rng() * lado; const y = rng() * lado; const r = 70 + rng() * 170;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, rgb(cor, alfa)); g.addColorStop(1, rgb(cor, 0));
        ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.restore();
}

function pontos(c, qtd, fnCor, tam, soloOk = [0]) {
    const { ctx, rng, px, amostra } = c;
    for (let i = 0, total = area(c, qtd); i < total; i++) {
        const x = rng() * ladoDe(c.d); const y = rng() * ladoDe(c.d);
        const a = amostra(x, y); if (!soloOk.includes(a.solo)) continue;
        ctx.fillStyle = fnCor(a, rng);
        ctx.beginPath(); ctx.arc(x * px, y * px, tam[0] + rng() * (tam[1] - tam[0]), 0, Math.PI * 2); ctx.fill();
    }
}

function rachaduras(c, qtd, cor, alfa, comp = [14, 46]) {
    const { ctx, rng, px, amostra } = c;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let k = 0, total = area(c, qtd); k < total; k++) {
        let x = rng() * ladoDe(c.d); let y = rng() * ladoDe(c.d);
        if (amostra(x, y).solo !== 0) continue;
        let ang = rng() * Math.PI * 2; const passos = comp[0] + Math.floor(rng() * (comp[1] - comp[0]));
        ctx.strokeStyle = rgb(cor, alfa); ctx.lineWidth = 0.8 + rng() * 1.6;
        ctx.beginPath(); ctx.moveTo(x * px, y * px);
        for (let i = 0; i < passos; i++) {
            ang += (rng() - 0.5) * 0.5; x += Math.cos(ang) * 0.12; y += Math.sin(ang) * 0.12;
            ctx.lineTo(x * px, y * px);
            if (rng() < 0.04) { ctx.stroke(); ctx.beginPath(); ctx.moveTo(x * px, y * px); ang += (rng() - 0.5) * 2; }
        }
        ctx.stroke();
    }
}

function brasas(c, qtd) {
    const { ctx, rng, px, lado } = c;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0, total = area(c, qtd); i < total; i++) {
        const x = rng() * lado; const y = rng() * lado; const r = 0.8 + rng() * 2.2;
        const blur = 8 + rng() * 8;
        const cor = rng() < 0.5 ? 'rgba(255,190,80,0.95)' : 'rgba(255,110,40,0.9)';
        pontoQueBrilha(ctx, x, y, r * (px / 32), blur, cor, 'rgba(255,120,30,0.95)');
    }
    ctx.restore();
}

function nuvensVolumetricas(c, qtd) {
    const { ctx, rng, lado } = c;
    for (let camada = 0; camada < 2; camada++) {
        for (let i = 0, total = area(c, qtd) / 2; i < total; i++) {
            const cx = rng() * lado; const cy = rng() * lado; const grupo = 7 + Math.floor(rng() * 7); const esc = 0.7 + rng() * 0.9;
            const puffs = Array.from({ length: grupo }, () => ({ x: cx + (rng() - 0.5) * 160 * esc, y: cy + (rng() - 0.5) * 70 * esc, r: (26 + rng() * 40) * esc }));
            if (camada === 0) { ctx.fillStyle = 'rgba(70,100,160,0.07)'; puffs.forEach(p => { ctx.beginPath(); ctx.arc(p.x + 18, p.y + 26, p.r, 0, Math.PI * 2); ctx.fill(); }); continue; }
            puffs.forEach((p) => {
                const g = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.1, p.x, p.y, p.r);
                g.addColorStop(0, 'rgba(255,255,255,0.97)'); g.addColorStop(0.65, 'rgba(240,246,255,0.92)'); g.addColorStop(1, 'rgba(196,212,236,0.85)');
                ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
            });
        }
    }
}

function ondasNaAgua(c, qtd) {
    const { ctx, rng, px, amostra } = c;
    ctx.lineCap = 'round';
    for (let i = 0, total = area(c, qtd); i < total; i++) {
        const x = rng() * ladoDe(c.d); const y = rng() * ladoDe(c.d);
        if (amostra(x, y).solo !== 1) continue;
        ctx.strokeStyle = `rgba(220,240,250,${0.12 + rng() * 0.2})`; ctx.lineWidth = 1 + rng();
        const w = 6 + rng() * 14; ctx.beginPath(); ctx.moveTo(x * px - w, y * px);
        ctx.quadraticCurveTo(x * px, y * px - 3 - rng() * 3, x * px + w, y * px); ctx.stroke();
    }
}

function ruasDaCidade(c) {
    const { ctx, px, d, rng, amostra } = c;
    const passo = 7; const off = d.semente % 3;
    const centros = []; for (let k = 0; k * passo <= ladoDe(d); k++) centros.push(k * passo - off + 0.75); // 30: k = 0..5, como antes
    pontos(c, 16000, (a, r) => (r() < 0.5 ? 'rgba(20,20,24,0.18)' : 'rgba(150,150,160,0.12)'), [0.6, 1.4], [3]);
    ctx.save(); ctx.lineCap = 'butt';
    ctx.setLineDash([px * 0.42, px * 0.32]); ctx.strokeStyle = 'rgba(236,204,70,0.85)'; ctx.lineWidth = 3;
    centros.forEach((cc) => {
        ctx.beginPath(); ctx.moveTo(cc * px, 0); ctx.lineTo(cc * px, ladoDe(c.d) * px); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, cc * px); ctx.lineTo(ladoDe(c.d) * px, cc * px); ctx.stroke();
    });
    ctx.setLineDash([]); ctx.restore();
    // faixas de pedestres nos cruzamentos
    ctx.fillStyle = 'rgba(240,240,244,0.82)';
    centros.forEach((cx) => centros.forEach((cy) => {
        if (cx < 1 || cy < 1 || cx > ladoDe(c.d) - 1 || cy > ladoDe(c.d) - 1) return;
        for (let s = -3; s <= 3; s++) {
            ctx.fillRect((cx + s * 0.18 - 0.05) * px, (cy - 1.22) * px, 0.1 * px, 0.34 * px);
            ctx.fillRect((cx + s * 0.18 - 0.05) * px, (cy + 0.9) * px, 0.1 * px, 0.34 * px);
            ctx.fillRect((cx - 1.22) * px, (cy + s * 0.18 - 0.05) * px, 0.34 * px, 0.1 * px);
            ctx.fillRect((cx + 0.9) * px, (cy + s * 0.18 - 0.05) * px, 0.34 * px, 0.1 * px);
        }
    }));
    // bueiros
    ctx.fillStyle = 'rgba(30,30,36,0.7)';
    for (let i = 0, total = area(c, 18); i < total; i++) { const x = rng() * ladoDe(c.d); const y = rng() * ladoDe(c.d); if (amostra(x, y).solo === 3) { ctx.beginPath(); ctx.arc(x * px, y * px, 0.16 * px, 0, Math.PI * 2); ctx.fill(); } }
}

const DETALHES = {
    planicie: (c) => { gramas(c, 34000); luzManchada(c, 26, 0.12); luzManchada(c, 12, 0.16, 'multiply', [60, 90, 70]); ondasNaAgua(c, 600); },
    floresta: (c) => { gramas(c, 38000); pontos(c, 3200, (a, r) => rgb([150 + r() * 70, 90 + r() * 50, 30], 0.55), [1, 2.6]); luzManchada(c, 46, 0.2); luzManchada(c, 34, 0.22, 'multiply', [10, 30, 16]); ondasNaAgua(c, 600); },
    vila: (c) => { gramas(c, 32000); pontos(c, 3000, (a, r) => (r() < 0.5 ? 'rgba(110,84,52,0.45)' : 'rgba(176,146,102,0.4)'), [0.8, 2], [0]); luzManchada(c, 22, 0.12); ondasNaAgua(c, 500); },
    cidade: (c) => ruasDaCidade(c),
    neve: (c) => { pontos(c, 14000, () => 'rgba(255,255,255,0.9)', [0.7, 1.6]); pontos(c, 3000, () => 'rgba(150,180,220,0.18)', [3, 9]); luzManchada(c, 18, 0.1, 'soft-light', [200, 225, 255]); },
    gelo: (c) => { rachaduras(c, 46, [250, 253, 255], 0.75, [24, 70]); rachaduras(c, 30, [70, 130, 180], 0.4, [20, 50]); pontos(c, 260, () => 'rgba(255,255,255,0.5)', [2, 7]); pontos(c, 9000, () => 'rgba(255,255,255,0.7)', [0.6, 1.4]); },
    vulcanico: (c) => { pontos(c, 12000, (a, r) => (r() < 0.5 ? 'rgba(10,10,12,0.4)' : 'rgba(120,112,110,0.28)'), [0.7, 2]); rachaduras(c, 30, [14, 12, 14], 0.5); brasas(c, 360); },
    magmatico: (c) => { pontos(c, 9000, (a, r) => (r() < 0.5 ? 'rgba(10,8,8,0.42)' : 'rgba(120,100,90,0.25)'), [0.7, 2]); brasas(c, 520); },
    deserto: (c) => {
        const { ctx, rng, px } = c; ctx.lineCap = 'round';
        for (let i = 0, total = area(c, 2600); i < total; i++) {
            const x = rng() * ladoDe(c.d); const y = rng() * ladoDe(c.d); const w = 10 + rng() * 26;
            ctx.strokeStyle = rng() < 0.5 ? 'rgba(130,96,50,0.16)' : 'rgba(255,238,190,0.2)'; ctx.lineWidth = 1 + rng() * 1.2;
            ctx.beginPath(); ctx.moveTo(x * px - w * 0.38, y * px + w * 0.15); ctx.quadraticCurveTo(x * px, y * px - 2, x * px + w * 0.38, y * px - w * 0.15); ctx.stroke();
        }
        pontos(c, 16000, (a, r) => (r() < 0.5 ? 'rgba(120,90,50,0.3)' : 'rgba(255,240,200,0.35)'), [0.5, 1.2]);
    },
    montanhas: (c) => { rachaduras(c, 30, [30, 28, 26], 0.4); pontos(c, 2600, (a, r) => (r() < 0.5 ? 'rgba(60,56,52,0.5)' : 'rgba(190,186,176,0.5)'), [1, 3]); luzManchada(c, 14, 0.14, 'multiply', [40, 70, 40]); },
    montanhas_nevadas: (c) => { rachaduras(c, 22, [40, 44, 52], 0.35); pontos(c, 9000, () => 'rgba(255,255,255,0.8)', [0.6, 1.5]); pontos(c, 1400, (a, r) => (r() < 0.5 ? 'rgba(60,60,64,0.5)' : 'rgba(210,214,220,0.5)'), [1, 2.6]); },
    rochoso: (c) => { rachaduras(c, 60, [24, 22, 22], 0.5, [20, 60]); pontos(c, 3400, (a, r) => (r() < 0.5 ? 'rgba(50,46,44,0.55)' : 'rgba(200,194,184,0.45)'), [1, 3.2]); luzManchada(c, 16, 0.18, 'multiply', [60, 90, 50]); },
    ceu: (c) => nuvensVolumetricas(c, 70),
    caverna: (c) => {
        pontos(c, 1800, () => 'rgba(255,255,255,0.1)', [2, 8]);
        pontos(c, 6000, (a, r) => (r() < 0.5 ? 'rgba(10,8,8,0.35)' : 'rgba(150,130,112,0.25)'), [0.8, 2.2]);
        const { ctx, rng, px, amostra } = c; ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (let i = 0, total = area(c, 280); i < total; i++) { const x = rng() * ladoDe(c.d); const y = rng() * ladoDe(c.d); if (amostra(x, y).solo !== 0) continue; pontoQueBrilha(ctx, x * px, y * px, 1.4 + rng() * 2, 9, 'rgba(90,255,210,0.55)', 'rgba(80,255,200,0.9)'); }
        ctx.restore();
        ondasNaAgua(c, 900);
    },
};

// ---------- objetos ----------
function esfera(ctx, x, y, r, cor) {
    const g = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r);
    g.addColorStop(0, rgb(claro(cor, 38))); g.addColorStop(0.55, rgb(cor)); g.addColorStop(1, rgb(escuro(cor, 46)));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function verdeDaCopa(bioma, rng) {
    const base = { floresta: [34, 98, 44], planicie: [66, 142, 58], vila: [72, 146, 60], montanhas: [40, 92, 62], cidade: [64, 130, 60] }[bioma] || [60, 130, 56];
    return variar(base, 14, rng);
}

function polig(ctx, pts) { ctx.beginPath(); pts.forEach(([a, b], i) => (i === 0 ? ctx.moveTo(a, b) : ctx.lineTo(a, b))); ctx.closePath(); }

const OBJ = {
    arvore(ctx, o, x, y, r, d, rng) {
        const base = verdeDaCopa(d.bioma, rng);
        ctx.fillStyle = rgb(escuro(base, 62), 0.9); ctx.beginPath(); ctx.arc(x, y, r * 0.98, 0, Math.PI * 2); ctx.fill();
        const folhas = Array.from({ length: 30 }, () => { const a = rng() * Math.PI * 2; const dist = Math.sqrt(rng()) * r * 0.72; return { x: x + Math.cos(a) * dist, y: y + Math.sin(a) * dist, r: r * (0.24 + rng() * 0.2), t: rng() }; });
        folhas.sort((p, q) => (q.x + q.y) - (p.x + p.y));
        folhas.forEach(f => esfera(ctx, f.x, f.y, f.r, variar(base, 18, rng)));
        for (let i = 0; i < 46; i++) { const a = rng() * Math.PI * 2; const dist = Math.sqrt(rng()) * r * 0.72; ctx.fillStyle = rgb(claro(base, 52 + rng() * 30), 0.6); ctx.beginPath(); ctx.arc(x + Math.cos(a) * dist - r * 0.12, y + Math.sin(a) * dist - r * 0.14, 1 + rng() * 2.4, 0, Math.PI * 2); ctx.fill(); }
        ctx.strokeStyle = rgb(escuro(base, 70), 0.55); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, r * 0.95, 0, Math.PI * 2); ctx.stroke();
    },
    pinheiro(ctx, o, x, y, r) {
        const camadas = 6;
        for (let i = 0; i < camadas; i++) {
            const rr = r * (1 - i * 0.14); const pontas = 14; const cor = [18 + i * 5, 62 + i * 8, 40 + i * 4];
            const pts = []; for (let k = 0; k < pontas * 2; k++) { const a = (k / (pontas * 2)) * Math.PI * 2; const rad = k % 2 ? rr * 0.62 : rr; pts.push([x + Math.cos(a) * rad, y + Math.sin(a) * rad]); }
            polig(ctx, pts); const g = ctx.createRadialGradient(x - rr * 0.3, y - rr * 0.35, rr * 0.1, x, y, rr);
            g.addColorStop(0, rgb(claro(cor, 40))); g.addColorStop(1, rgb(escuro(cor, 14))); ctx.fillStyle = g; ctx.fill();
            if (o.neve) { ctx.fillStyle = 'rgba(248,252,255,0.78)'; ctx.beginPath(); ctx.ellipse(x - rr * 0.2, y - rr * 0.22, rr * 0.55, rr * 0.38, -0.6, 0, Math.PI * 2); ctx.fill(); }
        }
        ctx.fillStyle = 'rgba(70,48,30,0.9)'; ctx.beginPath(); ctx.arc(x, y, r * 0.06, 0, Math.PI * 2); ctx.fill();
    },
    arbusto(ctx, o, x, y, r, d, rng) {
        const base = verdeDaCopa(d.bioma, rng);
        for (let i = 0; i < 9; i++) esfera(ctx, x + (rng() - 0.5) * r * 1.1, y + (rng() - 0.5) * r * 0.8, r * (0.32 + rng() * 0.2), variar(base, 16, rng));
        if (rng() < 0.45) { ctx.fillStyle = 'rgba(200,40,50,0.9)'; for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(x + (rng() - 0.5) * r, y + (rng() - 0.5) * r * 0.7, 1.6, 0, Math.PI * 2); ctx.fill(); } }
    },
    pedra(ctx, o, x, y, r, d, rng) {
        const base = o.escura ? [58, 52, 54] : o.arenosa ? [176, 146, 104] : o.neve ? [150, 160, 172] : [126, 122, 116];
        const pts = []; const lados = 8; for (let i = 0; i < lados; i++) { const a = (i / lados) * Math.PI * 2 + rng() * 0.4; const rad = r * (0.7 + rng() * 0.3); pts.push([x + Math.cos(a) * rad, y + Math.sin(a) * rad * 0.88]); }
        polig(ctx, pts); const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
        g.addColorStop(0, rgb(claro(base, 52))); g.addColorStop(0.5, rgb(base)); g.addColorStop(1, rgb(escuro(base, 50))); ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = rgb(escuro(base, 70), 0.6); ctx.lineWidth = 1; ctx.stroke();
        for (let i = 0; i < 3; i++) { const a = rng() * Math.PI * 2; ctx.strokeStyle = rgb(escuro(base, 50), 0.5); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.6); ctx.stroke(); }
        ctx.fillStyle = rgb(claro(base, 60), 0.55); ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.3, r * 0.3, r * 0.16, -0.5, 0, Math.PI * 2); ctx.fill();
        if (!o.escura && !o.neve && !o.arenosa && r > 8) { ctx.fillStyle = 'rgba(86,130,52,0.5)'; ctx.beginPath(); ctx.ellipse(x + r * 0.1, y - r * 0.1, r * 0.4, r * 0.22, 0.4, 0, Math.PI * 2); ctx.fill(); }
        if (o.neve) { ctx.fillStyle = 'rgba(250,252,255,0.92)'; ctx.beginPath(); ctx.ellipse(x - r * 0.1, y - r * 0.28, r * 0.6, r * 0.25, 0, 0, Math.PI * 2); ctx.fill(); }
    },
    flor(ctx, o, x, y, r, d, rng) {
        const cor = ['#f4d35e', '#ee6c4d', '#f1f1f1', '#b388eb'][o.variante % 4];
        for (let i = 0; i < 5; i++) { ctx.fillStyle = cor; ctx.beginPath(); ctx.arc(x + (rng() - 0.5) * r * 3, y + (rng() - 0.5) * r * 3, Math.max(1.4, r * 0.9), 0, Math.PI * 2); ctx.fill(); }
    },
    tufo(ctx, o, x, y, r, d, rng) {
        const cor = o.seco ? [172, 150, 92] : o.neve ? [210, 220, 232] : [70, 140, 58];
        ctx.lineCap = 'round'; ctx.lineWidth = 1.4;
        for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + (rng() - 0.5) * 2.6; const l = r * (0.7 + rng() * 0.7); ctx.strokeStyle = rgb(variar(cor, 28, rng), 0.9); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (rng() - 0.5) * 4, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke(); }
    },
    tronco(ctx, o, x, y, r, d, rng) {
        const ang = rng() * Math.PI; ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
        const w = r * 1.7; const h = r * 0.5;
        const g = ctx.createLinearGradient(0, -h, 0, h); g.addColorStop(0, 'rgb(122,86,52)'); g.addColorStop(0.5, 'rgb(96,66,40)'); g.addColorStop(1, 'rgb(58,40,26)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-w, -h, w * 2, h * 2, h * 0.7) : ctx.rect(-w, -h, w * 2, h * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(40,26,16,0.6)'; ctx.lineWidth = 1; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(-w * 0.9 + i * w * 0.34, -h * 0.8); ctx.lineTo(-w * 0.9 + i * w * 0.34 + 4, h * 0.8); ctx.stroke(); }
        ctx.fillStyle = 'rgb(176,134,88)'; ctx.beginPath(); ctx.ellipse(w, 0, h * 0.5, h, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(100,70,40,0.8)'; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.ellipse(w, 0, h * 0.5 * i / 4, h * i / 4, 0, 0, Math.PI * 2); ctx.stroke(); }
        if (!o.neve) { ctx.fillStyle = 'rgba(90,140,56,0.55)'; ctx.beginPath(); ctx.ellipse(-w * 0.2, -h * 0.4, w * 0.5, h * 0.35, 0, 0, Math.PI * 2); ctx.fill(); } else { ctx.fillStyle = 'rgba(250,252,255,0.9)'; ctx.beginPath(); ctx.ellipse(0, -h * 0.35, w * 0.9, h * 0.5, 0, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
    },
    cogumelo(ctx, o, x, y, r, d, rng) {
        const brilho = !!o.brilho;
        for (let k = 0; k < 3; k++) {
            const px = x + (rng() - 0.5) * r * 2.4; const py = y + (rng() - 0.5) * r * 1.6; const rr = r * (0.55 + rng() * 0.5);
            ctx.save(); if (brilho) { ctx.shadowColor = 'rgba(90,240,255,0.9)'; ctx.shadowBlur = 14; }
            esfera(ctx, px, py, rr, brilho ? [60, 200, 230] : [190, 50, 44]);
            ctx.restore();
            ctx.fillStyle = brilho ? 'rgba(230,255,255,0.8)' : 'rgba(255,248,236,0.92)';
            for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(px + (rng() - 0.5) * rr, py + (rng() - 0.5) * rr, Math.max(1, rr * 0.14), 0, Math.PI * 2); ctx.fill(); }
        }
    },
    samambaia(ctx, o, x, y, r, d, rng) {
        const cor = variar([54, 124, 54], 14, rng); ctx.lineCap = 'round';
        for (let i = 0; i < 9; i++) {
            const a = (i / 9) * Math.PI * 2 + rng() * 0.3; const l = r * (0.9 + rng() * 0.4);
            ctx.strokeStyle = rgb(cor, 0.95); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 3, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
            ctx.lineWidth = 1; for (let k = 1; k < 6; k++) { const t = k / 6; const bx = x + Math.cos(a) * l * t; const by = y + Math.sin(a) * l * t; ctx.strokeStyle = rgb(claro(cor, 16), 0.85); ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a + 1.3) * l * 0.22 * (1 - t), by + Math.sin(a + 1.3) * l * 0.22 * (1 - t)); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a - 1.3) * l * 0.22 * (1 - t), by + Math.sin(a - 1.3) * l * 0.22 * (1 - t)); ctx.stroke(); }
        }
    },
    junco(ctx, o, x, y, r, d, rng) {
        ctx.lineCap = 'round';
        for (let i = 0; i < 9; i++) {
            const bx = x + (rng() - 0.5) * r * 1.6; const by = y + (rng() - 0.5) * r; const l = r * (1 + rng() * 0.8); const a = -Math.PI / 2 + (rng() - 0.5) * 0.7;
            ctx.strokeStyle = rgb(variar([96, 132, 64], 18, rng), 0.95); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a) * l, by + Math.sin(a) * l); ctx.stroke();
            if (rng() < 0.35) { ctx.strokeStyle = 'rgb(96,62,36)'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(bx + Math.cos(a) * l * 0.8, by + Math.sin(a) * l * 0.8); ctx.lineTo(bx + Math.cos(a) * l, by + Math.sin(a) * l); ctx.stroke(); }
        }
    },
    casa(ctx, o, x, y, r, d, rng) {
        const w = r * 1.5; const h = r * 1.15;
        const tel = [[150, 62, 48], [78, 104, 142], [118, 90, 60]][o.variante % 3];
        ctx.fillStyle = 'rgb(226,210,176)'; ctx.fillRect(x - w / 2 - 3, y - h / 2 - 3, w + 6, h + 6);
        const g1 = ctx.createLinearGradient(x, y - h / 2, x, y); g1.addColorStop(0, rgb(claro(tel, 30))); g1.addColorStop(1, rgb(tel));
        ctx.fillStyle = g1; ctx.fillRect(x - w / 2, y - h / 2, w, h / 2);
        const g2 = ctx.createLinearGradient(x, y, x, y + h / 2); g2.addColorStop(0, rgb(escuro(tel, 20))); g2.addColorStop(1, rgb(escuro(tel, 52)));
        ctx.fillStyle = g2; ctx.fillRect(x - w / 2, y, w, h / 2);
        ctx.strokeStyle = rgb(escuro(tel, 70), 0.5); ctx.lineWidth = 1; for (let i = 1; i < 9; i++) { ctx.beginPath(); ctx.moveTo(x - w / 2, y - h / 2 + i * h / 9); ctx.lineTo(x + w / 2, y - h / 2 + i * h / 9); ctx.stroke(); }
        ctx.strokeStyle = rgb(claro(tel, 54), 0.7); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.lineTo(x + w / 2, y); ctx.stroke();
        ctx.fillStyle = 'rgb(96,84,78)'; ctx.fillRect(x + w * 0.2, y - h * 0.3, w * 0.14, w * 0.14);
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + w * 0.2 + 3, y - h * 0.3 + 3, w * 0.14, w * 0.14);
        for (let i = 0; i < 4; i++) esfera(ctx, x - w / 2 + (i + 0.5) * (w / 4), y + h / 2 + 4, 4.5, [64, 126, 56]);
    },
    predio(ctx, o, x, y, r, d, rng) {
        const w = r * 1.4; const h = r * 1.2;
        const cor = [[118, 126, 144], [140, 120, 110], [98, 110, 126], [150, 152, 158]][o.variante % 4];
        ctx.fillStyle = rgb(claro(cor, 34)); ctx.fillRect(x - w / 2, y - h / 2, w, h);
        const g = ctx.createLinearGradient(x - w / 2, y - h / 2, x + w / 2, y + h / 2); g.addColorStop(0, rgb(claro(cor, 8))); g.addColorStop(1, rgb(escuro(cor, 24)));
        ctx.fillStyle = g; ctx.fillRect(x - w / 2 + 4, y - h / 2 + 4, w - 8, h - 8);
        ctx.strokeStyle = rgb(escuro(cor, 60), 0.5); ctx.lineWidth = 1; ctx.strokeRect(x - w / 2 + 4, y - h / 2 + 4, w - 8, h - 8);
        for (let i = 0; i < 3; i++) { const bx = x - w * 0.3 + rng() * w * 0.5; const by = y - h * 0.3 + rng() * h * 0.5; ctx.fillStyle = rgb(escuro(cor, 30)); ctx.fillRect(bx, by, w * 0.18, w * 0.14); ctx.fillStyle = rgb(claro(cor, 26)); ctx.fillRect(bx, by, w * 0.18, 3); }
        ctx.fillStyle = 'rgba(130,200,230,0.55)'; ctx.fillRect(x + w * 0.1, y + h * 0.05, w * 0.2, h * 0.16);
        ctx.fillStyle = rgb(escuro(cor, 46)); ctx.fillRect(x - w * 0.34, y + h * 0.18, w * 0.16, w * 0.16);
    },
    horta(ctx, o, x, y, r, d, rng) {
        const w = r * 1.7; const h = r * 1.2;
        ctx.fillStyle = 'rgb(104,76,48)'; ctx.fillRect(x - w / 2, y - h / 2, w, h);
        for (let i = 0; i < 6; i++) { const yy = y - h / 2 + (i + 0.6) * h / 6; ctx.strokeStyle = 'rgba(58,40,26,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - w / 2 + 3, yy); ctx.lineTo(x + w / 2 - 3, yy); ctx.stroke(); for (let k = 0; k < 9; k++) esfera(ctx, x - w / 2 + 8 + k * (w - 16) / 8, yy - 3, 3.2, variar([76, 150, 60], 20, rng)); }
        ctx.strokeStyle = 'rgb(150,116,78)'; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 4);
    },
    poco(ctx, o, x, y, r) {
        esfera(ctx, x, y, r * 0.9, [130, 126, 120]); ctx.fillStyle = 'rgb(14,36,60)'; ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgb(96,66,40)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.stroke();
    },
    carro(ctx, o, x, y, r, d, rng) {
        const off = d.semente % 3; const ry = ((o.y + off) % 7 + 7) % 7; const horizontal = ry < 1.5;
        const cor = [[188, 48, 44], [52, 92, 170], [226, 226, 230], [40, 40, 46], [226, 184, 52]][o.variante % 5];
        ctx.save(); ctx.translate(x, y); if (!horizontal) ctx.rotate(Math.PI / 2);
        const w = r * 1.7; const h = r * 0.85;
        ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(-w / 2 - 1, -h / 2 + 3, w + 2, h);
        const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, rgb(claro(cor, 30))); g.addColorStop(1, rgb(escuro(cor, 30)));
        ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-w / 2, -h / 2, w, h, h * 0.3) : ctx.rect(-w / 2, -h / 2, w, h); ctx.fill();
        ctx.fillStyle = 'rgba(20,34,48,0.85)'; ctx.fillRect(-w * 0.12, -h * 0.38, w * 0.3, h * 0.76); ctx.fillRect(w * 0.26, -h * 0.34, w * 0.08, h * 0.68);
        ctx.fillStyle = rgb(claro(cor, 40)); ctx.fillRect(-w * 0.34, -h * 0.34, w * 0.22, h * 0.68);
        ctx.restore();
    },
    cacto(ctx, o, x, y, r, d, rng) {
        const g = ctx.createLinearGradient(x - r * 0.15, y, x + r * 0.15, y); g.addColorStop(0, 'rgb(96,160,92)'); g.addColorStop(1, 'rgb(40,98,52)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - r * 0.17, y - r * 0.7, r * 0.34, r * 1.3, r * 0.17) : ctx.rect(x - r * 0.17, y - r * 0.7, r * 0.34, r * 1.3); ctx.fill();
        if (o.variante === 1 || rng() < 0.5) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - r * 0.62, y - r * 0.28, r * 0.5, r * 0.2, r * 0.1) : ctx.rect(x - r * 0.62, y - r * 0.28, r * 0.5, r * 0.2); ctx.fill(); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - r * 0.62, y - r * 0.6, r * 0.2, r * 0.4, r * 0.1) : ctx.rect(x - r * 0.62, y - r * 0.6, r * 0.2, r * 0.4); ctx.fill(); }
        ctx.strokeStyle = 'rgba(20,60,32,0.6)'; ctx.lineWidth = 1; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x + i * r * 0.08, y - r * 0.65); ctx.lineTo(x + i * r * 0.08, y + r * 0.55); ctx.stroke(); }
        ctx.fillStyle = 'rgb(236,110,150)'; ctx.beginPath(); ctx.arc(x, y - r * 0.72, r * 0.1, 0, Math.PI * 2); ctx.fill();
    },
    pico(ctx, o, x, y, r, d, rng) {
        const n = 8; const ang0 = rng() * 0.6; const anel = Array.from({ length: n }, (_, i) => { const a = ang0 + (i / n) * Math.PI * 2; const rad = r * (0.85 + rng() * 0.3); return [x + Math.cos(a) * rad, y + Math.sin(a) * rad * 0.9, a]; });
        const topo = [x - r * 0.05, y - r * 0.12];
        const base = o.escura ? [70, 60, 60] : [138, 130, 120];
        anel.forEach((p, i) => {
            const q = anel[(i + 1) % n]; const mid = (p[2] + q[2]) / 2;
            const luz = Math.cos(mid - (-2.35)); // luz do canto superior esquerdo
            const cor = mixc(escuro(base, 74), claro(base, 62), (luz + 1) / 2);
            polig(ctx, [[p[0], p[1]], [q[0], q[1]], topo]); ctx.fillStyle = rgb(cor); ctx.fill();
            ctx.strokeStyle = rgb(escuro(cor, 30), 0.6); ctx.lineWidth = 1; ctx.stroke();
            if (o.neve) { const pm = [[p[0] * 0.45 + topo[0] * 0.55, p[1] * 0.45 + topo[1] * 0.55], [q[0] * 0.45 + topo[0] * 0.55, q[1] * 0.45 + topo[1] * 0.55], topo]; polig(ctx, pm); ctx.fillStyle = rgb(mixc([232, 238, 246], [252, 253, 255], (luz + 1) / 2), 0.96); ctx.fill(); }
        });
    },
    cristal(ctx, o, x, y, r, d, rng) {
        const cor = o.brasa ? [255, 140, 50] : o.gelo ? [150, 214, 244] : o.brilho ? [150, 120, 255] : [130, 220, 255];
        const qtd = 3 + Math.floor(rng() * 3);
        for (let k = 0; k < qtd; k++) {
            const cx = x + (rng() - 0.5) * r * 1.2; const cy = y + (rng() - 0.5) * r * 0.9; const rr = r * (0.35 + rng() * 0.3);
            ctx.save(); ctx.shadowColor = rgb(cor, 0.85); ctx.shadowBlur = rr * 1.6;
            for (let f = 0; f < 6; f++) {
                const a1 = (f / 6) * Math.PI * 2; const a2 = ((f + 1) / 6) * Math.PI * 2;
                polig(ctx, [[cx, cy], [cx + Math.cos(a1) * rr, cy + Math.sin(a1) * rr], [cx + Math.cos(a2) * rr, cy + Math.sin(a2) * rr]]);
                const luz = Math.cos((a1 + a2) / 2 + 2.35); ctx.fillStyle = rgb(mixc(escuro(cor, 70), claro(cor, 62), (luz + 1) / 2)); ctx.fill();
            }
            ctx.restore();
            ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(cx - rr * 0.2, cy - rr * 0.25, rr * 0.12, 0, Math.PI * 2); ctx.fill();
        }
    },
    estalagmite(ctx, o, x, y, r, d, rng) {
        for (let k = 0; k < 3; k++) {
            const cx = x + (rng() - 0.5) * r * 1.2; const cy = y + (rng() - 0.5) * r * 0.9; const rr = r * (0.4 + rng() * 0.4);
            const g = ctx.createRadialGradient(cx - rr * 0.35, cy - rr * 0.4, rr * 0.05, cx, cy, rr);
            g.addColorStop(0, 'rgb(214,196,174)'); g.addColorStop(0.55, 'rgb(136,118,102)'); g.addColorStop(1, 'rgb(52,42,38)');
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(20,16,14,0.6)'; ctx.stroke();
        }
    },
    ilha(ctx, o, x, y, r, d, rng) {
        ctx.fillStyle = 'rgba(30,60,120,0.22)'; ctx.beginPath(); ctx.ellipse(x + r * 0.35, y + r * 0.75, r * 0.95, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
        const rocha = ctx.createLinearGradient(x, y, x, y + r); rocha.addColorStop(0, 'rgb(122,96,70)'); rocha.addColorStop(1, 'rgb(58,44,34)');
        ctx.fillStyle = rocha; ctx.beginPath(); ctx.ellipse(x, y + r * 0.2, r * 0.97, r * 0.64, 0, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 6; i++) { const a = rng() * Math.PI; ctx.fillStyle = 'rgb(70,54,42)'; polig(ctx, [[x + Math.cos(a) * r * 0.7 - 5, y + r * 0.45], [x + Math.cos(a) * r * 0.7 + 5, y + r * 0.45], [x + Math.cos(a) * r * 0.7, y + r * (0.7 + rng() * 0.3)]]); ctx.fill(); }
        const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.2, r * 0.1, x, y, r); g.addColorStop(0, 'rgb(128,190,90)'); g.addColorStop(1, 'rgb(62,128,54)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * 0.95, r * 0.56, 0, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 4; i++) esfera(ctx, x + (rng() - 0.5) * r * 1.1, y + (rng() - 0.5) * r * 0.4, r * 0.18, [50, 120, 52]);
    },
};

// Tipos de objeto que o nível realista sabe desenhar (conferido por teste contra os planos de core/cenariosGerados.js).
export const TIPOS_REALISTA = Object.keys(OBJ);

// Sombra suave de cada objeto (camada própria, depois borrada): cai para baixo e para a direita.
function sombraDoObjeto(sctx, o, x, y, r) {
    const dx = r * 0.45; const dy = r * 0.55;
    sctx.fillStyle = 'rgba(0,0,0,1)';
    switch (o.tipo) {
        case 'arvore': case 'arbusto': sctx.beginPath(); sctx.ellipse(x + dx, y + dy, r * 1.0, r * 0.8, 0, 0, Math.PI * 2); sctx.fill(); break;
        case 'pinheiro': sctx.beginPath(); sctx.ellipse(x + dx * 1.2, y + dy * 1.1, r * 0.8, r * 0.95, 0.3, 0, Math.PI * 2); sctx.fill(); break;
        case 'casa': case 'predio': case 'horta': sctx.fillRect(x - r * 0.75 + dx, y - r * 0.58 + dy, r * 1.5, r * 1.15); break;
        case 'pico': sctx.beginPath(); sctx.ellipse(x + dx * 1.6, y + dy * 1.2, r * 1.1, r * 0.8, 0.5, 0, Math.PI * 2); sctx.fill(); break;
        case 'pedra': case 'cristal': case 'estalagmite': case 'cacto': case 'cogumelo': case 'poco': sctx.beginPath(); sctx.ellipse(x + dx * 0.7, y + dy * 0.7, r * 0.85, r * 0.6, 0, 0, Math.PI * 2); sctx.fill(); break;
        case 'tronco': sctx.fillRect(x - r * 0.9 + 3, y - r * 0.2 + 5, r * 1.8, r * 0.5); break;
        case 'carro': sctx.fillRect(x - r * 0.9 + 3, y - r * 0.35 + 4, r * 1.8, r * 0.85); break;
        default: break;
    }
}

function acabamento(ctx, d, lado, semVinheta = false) {
    ctx.save(); ctx.globalCompositeOperation = 'soft-light';
    const g = ctx.createLinearGradient(0, 0, lado, lado);
    const quente = ['neve', 'gelo', 'montanhas_nevadas', 'caverna', 'magmatico', 'vulcanico', 'ceu'].includes(d.bioma);
    g.addColorStop(0, quente ? 'rgba(220,235,255,0.16)' : 'rgba(255,234,190,0.3)'); g.addColorStop(1, 'rgba(24,34,70,0.26)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, lado, lado); ctx.restore();
    if (semVinheta) return;
    const v = ctx.createRadialGradient(lado / 2, lado / 2, lado * 0.4, lado / 2, lado / 2, lado * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.42)'); ctx.fillStyle = v; ctx.fillRect(0, 0, lado, lado);
}

// Pinta o cenário realista no canvas. `d` = descreverCenario(...) com realista = true.
// `semVinheta` (o chão do 3D): sem o escurecimento das bordas, que no 3D viraria uma mancha escura em volta das casas.
export function desenharRealista(canvas, d, { semVinheta = false } = {}) {
    const ctx = canvas.getContext('2d'); if (!ctx) return false;
    const px = PX_REAL; const lado = ladoDe(d) * px;
    canvas.width = lado; canvas.height = lado;
    const amostra = pintarTerrenoBase(ctx, d, lado);
    const rng = criarRng(d.semente * 31 + 7);
    const c = { ctx, rng, px, lado, amostra, d };
    if (DETALHES[d.bioma]) DETALHES[d.bioma](c);

    // sombras suaves
    const sombras = document.createElement('canvas'); sombras.width = lado; sombras.height = lado;
    const sctx = sombras.getContext('2d');
    if (sctx) {
        d.objetos.forEach(o => sombraDoObjeto(sctx, o, o.x * px, o.y * px, o.tamanho * px * 0.62));
        ctx.save(); ctx.globalAlpha = 0.34;
        try { ctx.filter = 'blur(7px)'; } catch (e) { /* sem filtro: sombra mais dura */ }
        ctx.drawImage(sombras, 0, 0); ctx.restore();
    }

    d.objetos.forEach((o) => {
        const desenhar = OBJ[o.tipo]; if (!desenhar) return;
        const rngO = criarRng(Math.round(o.x * 131 + o.y * 977) + 5);
        desenhar(ctx, o, o.x * px, o.y * px, o.tamanho * px * 0.62, d, rngO);
    });
    acabamento(ctx, d, lado, semVinheta);
    return true;
}
