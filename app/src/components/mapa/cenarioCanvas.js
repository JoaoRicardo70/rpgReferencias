// ==========================================
// 🖌️ DESENHO DOS CENÁRIOS PRONTOS (canvas)
//
// Pega a descrição pura de core/cenariosGerados.js (terreno por ponto + lista de objetos) e pinta a imagem vista de cima. O resultado é
// uma imagem (data URL JPEG) guardada na memória por fundo: a cena só salva { bioma, semente, detalhe }, nunca a imagem.
// Sem canvas (testes, navegador sem suporte) devolve '' e a cena fica sem fundo, em vez de quebrar.
// ==========================================
import { TAMANHO_CENARIO, terrenoEm, descreverCenario, fundoGeradoDaCena, chaveDoFundo, criarRng } from '../../core/cenariosGerados';
import { desenharRealista } from './cenarioRealista';

const PX_CELULA = 32;      // resolução final (objetos)
const PX_TERRENO = 24;     // o terreno é calculado em resolução menor e ampliado (suave e bem mais rápido)
const cache = new Map();   // chave do fundo -> data URL

const rgb = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
const claro = (c, k) => [Math.min(255, c[0] + k), Math.min(255, c[1] + k), Math.min(255, c[2] + k)];
const escuro = (c, k) => [Math.max(0, c[0] - k), Math.max(0, c[1] - k), Math.max(0, c[2] - k)];

function pintarTerreno(ctx, d, canvasFinal) {
    const lado = ((d && d.tamanho) || TAMANHO_CENARIO) * PX_TERRENO;
    const tmp = document.createElement('canvas');
    tmp.width = lado; tmp.height = lado;
    const tctx = tmp.getContext('2d');
    const img = tctx.createImageData(lado, lado);
    for (let py = 0; py < lado; py++) {
        for (let px = 0; px < lado; px++) {
            const { cor } = terrenoEm(d.bioma, (px + 0.5) / PX_TERRENO, (py + 0.5) / PX_TERRENO, d.semente, d.elaborado);
            const i = (py * lado + px) * 4;
            img.data[i] = cor[0]; img.data[i + 1] = cor[1]; img.data[i + 2] = cor[2]; img.data[i + 3] = 255;
        }
    }
    tctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(tmp, 0, 0, canvasFinal.width, canvasFinal.height);
}

function sombra(ctx, x, y, rx, ry, d) {
    if (!d.elaborado) return;
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.beginPath(); ctx.ellipse(x + rx * 0.35, y + ry * 0.45, rx, ry * 0.8, 0, 0, Math.PI * 2); ctx.fill();
}

function poligonoIrregular(ctx, x, y, r, rng, lados = 7) {
    ctx.beginPath();
    for (let i = 0; i < lados; i++) {
        const a = (i / lados) * Math.PI * 2; const rr = r * (0.75 + rng() * 0.3);
        const px = x + Math.cos(a) * rr; const py = y + Math.sin(a) * rr * 0.9;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
}

const DESENHOS = {
    arvore(ctx, o, x, y, r, d, rng) {
        const base = d.bioma === 'floresta' ? [44, 112, 52] : [64, 138, 60];
        sombra(ctx, x, y + r * 0.2, r * 0.9, r * 0.6, d);
        ctx.fillStyle = rgb([84, 58, 34]); ctx.fillRect(x - r * 0.08, y, r * 0.16, r * 0.5);
        const copas = o.variante === 1 ? 5 : 3;
        for (let i = 0; i < copas; i++) {
            const a = rng() * Math.PI * 2; const dist = i === 0 ? 0 : r * 0.35;
            ctx.fillStyle = rgb(i % 2 ? claro(base, 16) : base);
            ctx.beginPath(); ctx.arc(x + Math.cos(a) * dist, y - r * 0.15 + Math.sin(a) * dist, r * (i === 0 ? 0.85 : 0.55), 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = rgb(escuro(base, 34), 0.8); ctx.lineWidth = 1.5; ctx.stroke();
        }
        if (d.elaborado) { ctx.fillStyle = rgb(claro(base, 36), 0.55); ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.4, r * 0.28, 0, Math.PI * 2); ctx.fill(); }
    },
    pinheiro(ctx, o, x, y, r, d) {
        sombra(ctx, x, y + r * 0.3, r * 0.7, r * 0.5, d);
        ctx.fillStyle = rgb([76, 54, 34]); ctx.fillRect(x - r * 0.07, y + r * 0.35, r * 0.14, r * 0.35);
        for (let i = 0; i < 3; i++) {
            const topo = y - r * 0.85 + i * r * 0.38; const larg = r * (0.5 + i * 0.22);
            ctx.fillStyle = rgb(i % 2 ? [30, 86, 52] : [24, 70, 44]);
            ctx.beginPath(); ctx.moveTo(x, topo); ctx.lineTo(x - larg, topo + r * 0.62); ctx.lineTo(x + larg, topo + r * 0.62); ctx.closePath(); ctx.fill();
            if (o.neve) { ctx.fillStyle = 'rgba(246,250,255,0.92)'; ctx.beginPath(); ctx.moveTo(x, topo); ctx.lineTo(x - larg * 0.62, topo + r * 0.38); ctx.lineTo(x + larg * 0.62, topo + r * 0.38); ctx.closePath(); ctx.fill(); }
        }
    },
    arbusto(ctx, o, x, y, r, d, rng) {
        sombra(ctx, x, y + r * 0.3, r * 0.8, r * 0.4, d);
        const base = d.bioma === 'floresta' ? [36, 98, 46] : [64, 128, 56];
        for (let i = 0; i < 3; i++) { ctx.fillStyle = rgb(i === 1 ? claro(base, 16) : base); ctx.beginPath(); ctx.arc(x + (rng() - 0.5) * r, y + (rng() - 0.5) * r * 0.5, r * 0.55, 0, Math.PI * 2); ctx.fill(); }
    },
    pedra(ctx, o, x, y, r, d, rng) {
        const base = o.escura ? [52, 46, 48] : o.arenosa ? [170, 140, 100] : o.neve ? [168, 178, 190] : [128, 124, 118];
        sombra(ctx, x, y + r * 0.2, r * 0.9, r * 0.5, d);
        ctx.fillStyle = rgb(base); poligonoIrregular(ctx, x, y, r * 0.8, rng); ctx.fill();
        ctx.fillStyle = rgb(claro(base, 34), 0.8); poligonoIrregular(ctx, x - r * 0.15, y - r * 0.2, r * 0.42, rng, 6); ctx.fill();
        if (o.neve) { ctx.fillStyle = 'rgba(248,252,255,0.9)'; ctx.beginPath(); ctx.ellipse(x - r * 0.1, y - r * 0.35, r * 0.5, r * 0.22, 0, 0, Math.PI * 2); ctx.fill(); }
    },
    flor(ctx, o, x, y, r) {
        ctx.fillStyle = ['#f4d35e', '#ee6c4d', '#f1f1f1', '#b388eb'][o.variante % 4];
        ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, r * 0.9), 0, Math.PI * 2); ctx.fill();
    },
    casa(ctx, o, x, y, r, d) {
        const w = r * 1.5; const h = r * 1.15;
        const telhado = [[168, 70, 56], [96, 118, 150], [128, 98, 66]][o.variante % 3];
        sombra(ctx, x, y + h * 0.4, w * 0.6, h * 0.5, d);
        ctx.fillStyle = rgb([214, 198, 164]); ctx.fillRect(x - w / 2, y - h / 2, w, h);
        ctx.fillStyle = rgb(telhado); ctx.fillRect(x - w / 2 - 2, y - h / 2 - 2, w + 4, h * 0.56);
        ctx.fillStyle = rgb(escuro(telhado, 34)); ctx.fillRect(x - w / 2 - 2, y - h / 2 + h * 0.5, w + 4, 3);
        if (d.elaborado) { ctx.fillStyle = rgb([72, 52, 36]); ctx.fillRect(x - w * 0.07, y + h * 0.1, w * 0.14, h * 0.4); }
    },
    predio(ctx, o, x, y, r, d) {
        const w = r * 1.4; const h = r * 1.2;
        const cor = [[116, 124, 142], [138, 118, 108], [96, 108, 124], [148, 150, 156]][o.variante % 4];
        sombra(ctx, x, y + h * 0.5, w * 0.65, h * 0.55, d);
        ctx.fillStyle = rgb(escuro(cor, 28)); ctx.fillRect(x - w / 2, y - h / 2, w, h);
        ctx.fillStyle = rgb(cor); ctx.fillRect(x - w / 2 + 3, y - h / 2 + 3, w - 6, h - 6);
        if (d.elaborado) {
            ctx.fillStyle = rgb(claro(cor, 40), 0.7);
            for (let i = 0; i < 3; i++) ctx.fillRect(x - w / 2 + 8 + i * (w - 20) / 3, y - h / 2 + 8, 5, 5);
            ctx.fillStyle = rgb(escuro(cor, 46)); ctx.fillRect(x - 5, y - 4, 10, 10);
        }
    },
    cacto(ctx, o, x, y, r, d) {
        sombra(ctx, x, y + r * 0.4, r * 0.4, r * 0.3, d);
        ctx.fillStyle = rgb([64, 128, 70]);
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - r * 0.13, y - r * 0.6, r * 0.26, r * 1.1, r * 0.12) : ctx.rect(x - r * 0.13, y - r * 0.6, r * 0.26, r * 1.1); ctx.fill();
        if (o.variante === 1) { ctx.fillRect(x - r * 0.42, y - r * 0.15, r * 0.3, r * 0.14); ctx.fillRect(x - r * 0.42, y - r * 0.45, r * 0.12, r * 0.4); ctx.fillRect(x + r * 0.12, y - r * 0.05, r * 0.3, r * 0.14); ctx.fillRect(x + r * 0.3, y - r * 0.35, r * 0.12, r * 0.4); }
    },
    pico(ctx, o, x, y, r, d) {
        const claroC = o.escura ? [104, 90, 88] : [168, 164, 156]; const escuroC = o.escura ? [48, 40, 42] : [96, 92, 88];
        sombra(ctx, x, y + r * 0.35, r * 1.05, r * 0.5, d);
        ctx.fillStyle = rgb(escuroC); ctx.beginPath(); ctx.moveTo(x, y - r * 0.95); ctx.lineTo(x - r, y + r * 0.5); ctx.lineTo(x + r, y + r * 0.5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = rgb(claroC); ctx.beginPath(); ctx.moveTo(x, y - r * 0.95); ctx.lineTo(x - r, y + r * 0.5); ctx.lineTo(x - r * 0.08, y + r * 0.5); ctx.closePath(); ctx.fill();
        if (o.neve) { ctx.fillStyle = 'rgba(250,252,255,0.96)'; ctx.beginPath(); ctx.moveTo(x, y - r * 0.95); ctx.lineTo(x - r * 0.42, y - r * 0.28); ctx.lineTo(x - r * 0.1, y - r * 0.42); ctx.lineTo(x + r * 0.14, y - r * 0.2); ctx.lineTo(x + r * 0.42, y - r * 0.3); ctx.closePath(); ctx.fill(); }
    },
    cristal(ctx, o, x, y, r, d) {
        const cor = o.brasa ? [255, 140, 50] : o.gelo ? [150, 214, 244] : o.brilho ? [150, 120, 255] : [130, 220, 255];
        ctx.save();
        if (d.elaborado) { ctx.shadowColor = rgb(cor, 0.85); ctx.shadowBlur = r * 1.2; }
        ctx.fillStyle = rgb(cor); ctx.beginPath(); ctx.moveTo(x, y - r * 0.9); ctx.lineTo(x + r * 0.45, y); ctx.lineTo(x, y + r * 0.6); ctx.lineTo(x - r * 0.45, y); ctx.closePath(); ctx.fill();
        ctx.restore();
        ctx.fillStyle = rgb(claro(cor, 60), 0.85); ctx.beginPath(); ctx.moveTo(x, y - r * 0.9); ctx.lineTo(x - r * 0.45, y); ctx.lineTo(x, y + r * 0.1); ctx.closePath(); ctx.fill();
    },
    estalagmite(ctx, o, x, y, r, d) {
        sombra(ctx, x, y + r * 0.3, r * 0.6, r * 0.35, d);
        ctx.fillStyle = rgb([78, 66, 58]); ctx.beginPath(); ctx.moveTo(x, y - r * 0.7); ctx.lineTo(x - r * 0.45, y + r * 0.4); ctx.lineTo(x + r * 0.45, y + r * 0.4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = rgb([112, 98, 88]); ctx.beginPath(); ctx.moveTo(x, y - r * 0.7); ctx.lineTo(x - r * 0.45, y + r * 0.4); ctx.lineTo(x - r * 0.05, y + r * 0.4); ctx.closePath(); ctx.fill();
    },
    ilha(ctx, o, x, y, r, d) {
        ctx.fillStyle = 'rgba(30,60,120,0.22)'; ctx.beginPath(); ctx.ellipse(x + r * 0.3, y + r * 0.6, r * 0.95, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgb([104, 78, 52]); ctx.beginPath(); ctx.ellipse(x, y + r * 0.18, r * 0.95, r * 0.62, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgb([84, 148, 64]); ctx.beginPath(); ctx.ellipse(x, y, r * 0.95, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
        if (d.elaborado) { ctx.fillStyle = rgb([44, 112, 50]); ctx.beginPath(); ctx.arc(x - r * 0.2, y - r * 0.12, r * 0.28, 0, Math.PI * 2); ctx.fill(); }
    },
};

function pintarObjetos(ctx, d) {
    d.objetos.forEach((o) => {
        const desenhar = DESENHOS[o.tipo];
        if (!desenhar) return;
        const rng = criarRng(Math.round(o.x * 131 + o.y * 977) + 5);
        desenhar(ctx, o, o.x * PX_CELULA, o.y * PX_CELULA, o.tamanho * PX_CELULA * 0.62, d, rng);
    });
}

function pintarAcabamento(ctx, d, lado) {
    if (!d.elaborado) return;
    const g = ctx.createRadialGradient(lado / 2, lado / 2, lado * 0.42, lado / 2, lado / 2, lado * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.38)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, lado, lado);
}

// Pinta o cenário num canvas (o chamador cria o canvas). Devolve true se desenhou.
export function desenharCenario(canvas, fundoBruto) {
    return desenharCenarioDescrito(canvas, descreverCenario(fundoBruto));
}

// Pinta uma descrição já pronta (`d` de descreverCenario, talvez com menos objetos: o chão do 3D tira os que viram 3D).
// `semVinheta`: sem o escurecimento das bordas (o chão do 3D continua para fora das casas).
export function desenharCenarioDescrito(canvas, d, { semVinheta = false } = {}) {
    const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (!d || !ctx) return false;
    if (d.realista) return desenharRealista(canvas, d, { semVinheta }); // detalhe "elaborado": nível realista (cenarioRealista.js)
    const lado = ((d && d.tamanho) || TAMANHO_CENARIO) * PX_CELULA;
    canvas.width = lado; canvas.height = lado;
    pintarTerreno(ctx, d, canvas);
    pintarObjetos(ctx, d);
    if (!semVinheta) pintarAcabamento(ctx, d, lado);
    return true;
}

// Imagem (data URL) do fundo gerado; '' se não for possível desenhar. Guardada por fundo: desenha uma vez só.
export function urlDoCenarioGerado(fundoBruto) {
    const chave = chaveDoFundo(fundoBruto);
    if (!chave) return '';
    if (cache.has(chave)) return cache.get(chave);
    let url = '';
    try {
        if (typeof document !== 'undefined') {
            const canvas = document.createElement('canvas');
            if (desenharCenario(canvas, fundoBruto)) url = canvas.toDataURL('image/jpeg', 0.9) || '';
        }
    } catch (e) { url = ''; }
    if (url) {
        if (cache.size >= 6) cache.delete(cache.keys().next().value); // poucas cenas por vez: não deixa a memória crescer
        cache.set(chave, url);
    }
    return url;
}

// O que vale como imagem de fundo da cena: o cenário gerado (se a cena tem `fundo`) ou a imagem enviada (`img`).
export function urlDoFundoDaCena(cena) {
    if (!cena) return '';
    const fundo = fundoGeradoDaCena(cena);
    if (fundo) { const url = urlDoCenarioGerado(fundo); if (url) return url; }
    return cena.img || '';
}
