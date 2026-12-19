// ==========================================
// 🌦️ CLIMA E HORA DO 3D — a hora do dia e o clima de uma cena mudam o céu, o sol, a luz e a névoa do tabuleiro 3D
// e trazem chuva, neve, relâmpagos e estrelas. O Mestre escolhe por cena (cena.hora / cena.clima); sem nada escolhido
// fica como sempre foi (dia, limpo). Só visual: nada aqui muda regras, e o 2D não muda.
// ==========================================

export const HORAS = [
    { id: 'dia', rotulo: '☀️ Dia' },
    { id: 'amanhecer', rotulo: '🌅 Amanhecer' },
    { id: 'entardecer', rotulo: '🌇 Entardecer' },
    { id: 'noite', rotulo: '🌙 Noite' },
];
export const CLIMAS = [
    { id: 'limpo', rotulo: '🌤️ Limpo' },
    { id: 'nublado', rotulo: '☁️ Nublado' },
    { id: 'chuva', rotulo: '🌧️ Chuva' },
    { id: 'tempestade', rotulo: '⛈️ Tempestade' },
    { id: 'neve', rotulo: '🌨️ Neve' },
    { id: 'neblina', rotulo: '🌫️ Neblina' },
];
const IDS_HORAS = HORAS.map(h => h.id);
const IDS_CLIMAS = CLIMAS.map(c => c.id);

// { hora, clima } válidos de uma cena (o que não for conhecido vira dia / limpo).
export function climaDaCena(cena) {
    const hora = cena && IDS_HORAS.includes(cena.hora) ? cena.hora : 'dia';
    const clima = cena && IDS_CLIMAS.includes(cena.clima) ? cena.clima : 'limpo';
    return { hora, clima };
}

// O que gravar na cena: só o que difere do padrão (cena sem clima escolhido continua sem os campos).
export function camposDoClima(hora, clima) {
    const c = climaDaCena({ hora, clima });
    return { hora: c.hora === 'dia' ? null : c.hora, clima: c.clima === 'limpo' ? null : c.clima };
}

// '#rrggbb' entre a e b (t = 0 → a, 1 → b). Cor inválida: devolve a outra.
export function misturar(a, b, t) {
    const ler = (h) => (/^#[0-9a-f]{6}$/i.test(String(h)) ? [1, 3, 5].map(i => parseInt(String(h).slice(i, i + 2), 16)) : null);
    const ca = ler(a); const cb = ler(b);
    if (!ca) return cb ? String(b).toLowerCase() : '#000000';
    if (!cb) return String(a).toLowerCase();
    const k = Math.max(0, Math.min(1, Number(t) || 0));
    return '#' + ca.map((v, i) => Math.round(v + (cb[i] - v) * k).toString(16).padStart(2, '0')).join('');
}

const DIRECAO_DIA = [0.6, 1.4, 0.35];
const HORA = {
    dia: null,
    amanhecer: { direcao: [-1.3, 0.38, 0.3], sol: ['#ffb27a', 0.6], forcaSol: 0.75, horizonte: ['#f0a27c', 0.5], ceuTopo: ['#3a4a8a', 0.45], luzCeu: ['#ffd2b4', 0.35], forcaAmbiente: 0.9 },
    entardecer: { direcao: [1.3, 0.32, -0.25], sol: ['#ff8a48', 0.7], forcaSol: 0.7, horizonte: ['#e2704c', 0.55], ceuTopo: ['#2a1a4a', 0.55], luzCeu: ['#ffb08a', 0.4], forcaAmbiente: 0.85 },
    noite: { direcao: [0.4, 1.2, -0.6], sol: ['#9fb4ff', 1], forcaSol: 0.45, horizonte: ['#0a1020', 0.78], ceuTopo: ['#02040c', 0.88], luzCeu: ['#3a4a7a', 0.7], luzChao: ['#05060a', 0.5], forcaAmbiente: 0.8, estrelas: true },
};
// cinza: a cor das nuvens (de noite ela escurece junto). nevoa: quanto a névoa chega perto (multiplica perto/longe).
const CLIMA = {
    limpo: null,
    nublado: { cinza: '#8a929c', quanto: 0.5, forcaSol: 0.45, forcaAmbiente: 1.12, nevoa: [0.8, 0.9] },
    chuva: { cinza: '#5c646e', quanto: 0.62, forcaSol: 0.35, forcaAmbiente: 1.05, nevoa: [0.6, 0.72], particulas: 'chuva', quantidade: 1600 },
    tempestade: { cinza: '#3a4048', quanto: 0.72, forcaSol: 0.25, forcaAmbiente: 0.95, nevoa: [0.5, 0.62], particulas: 'chuva', quantidade: 2800, relampagos: true },
    neve: { cinza: '#c8d0da', quanto: 0.5, forcaSol: 0.6, forcaAmbiente: 1.15, nevoa: [0.7, 0.8], particulas: 'neve', quantidade: 1800 },
    neblina: { cinza: '#b8c0c8', quanto: 0.6, forcaSol: 0.65, forcaAmbiente: 1.1, nevoa: [0.45, 0.7] },
};

// O ambiente do bioma (core/arredores3D.js) com a hora e o clima por cima. Acrescenta:
// direcaoSol [x, y, z] (multiplica o tamanho do mapa), nevoa { perto, longe } (multiplicadores), estrelas,
// particulas { tipo: 'chuva' | 'neve', quantidade (num mapa 30×30, qualidade Alta) } ou null, relampagos.
export function ambienteComClima(base, { hora = 'dia', clima = 'limpo' } = {}) {
    const a = { ...(base || {}) };
    const h = HORA[hora] || null;
    const c = CLIMA[clima] || null;
    a.direcaoSol = h ? h.direcao : DIRECAO_DIA;
    a.estrelas = !!(h && h.estrelas) && (!c || clima === 'limpo' || clima === 'neblina');
    a.nevoa = { perto: 1, longe: 1 };
    a.particulas = null;
    a.relampagos = false;
    if (h) {
        ['sol', 'horizonte', 'ceuTopo', 'luzCeu', 'luzChao'].forEach(k => { if (h[k] && a[k]) a[k] = misturar(a[k], h[k][0], h[k][1]); });
        a.forcaSol = (Number(a.forcaSol) || 1) * h.forcaSol;
        a.forcaAmbiente = (Number(a.forcaAmbiente) || 0.6) * h.forcaAmbiente;
    }
    if (c) {
        const noite = hora === 'noite';
        const cinza = noite ? misturar(c.cinza, a.horizonte || '#000000', 0.75) : c.cinza;
        a.horizonte = misturar(a.horizonte, cinza, c.quanto);
        a.ceuTopo = misturar(a.ceuTopo, misturar(cinza, '#000000', 0.25), c.quanto);
        a.luzCeu = misturar(a.luzCeu, cinza, c.quanto * 0.6);
        a.forcaSol = (Number(a.forcaSol) || 1) * c.forcaSol;
        a.forcaAmbiente = (Number(a.forcaAmbiente) || 0.6) * c.forcaAmbiente;
        a.nevoa = { perto: c.nevoa[0], longe: c.nevoa[1] };
        a.particulas = c.particulas ? { tipo: c.particulas, quantidade: c.quantidade } : null;
        a.relampagos = !!c.relampagos;
    }
    return a;
}

// Quantas partículas desenhar: a base vale para 30×30 na Alta; cresce com a área do mapa e cai com a qualidade.
export function quantidadeDeParticulas(base, mapSize = 30, fator = 1) {
    const lado = Math.max(1, Number(mapSize) || 30);
    const n = Math.round((Number(base) || 0) * (lado * lado) / 900 * Math.max(0, Number(fator) || 0));
    return Math.max(0, Math.min(12000, n));
}

// Rótulo curto para o botão/legenda ("🌙 Noite · 🌧️ Chuva").
export function textoDoClima(cena) {
    const { hora, clima } = climaDaCena(cena);
    return `${HORAS.find(x => x.id === hora).rotulo} · ${CLIMAS.find(x => x.id === clima).rotulo}`;
}
