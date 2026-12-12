// ==========================================
// 🌄 ARREDORES DO TABULEIRO 3D — regras puras (sem canvas, sem three).
// Fora das casas não há jogo: é só paisagem para o tabuleiro não flutuar num vazio. O terreno do cenário gerado continua
// para fora (o mesmo ruído do 2D, core/cenariosGerados.js), escurecendo e sumindo na névoa; céu, névoa e luz combinam
// com o bioma. Nada aqui muda regras nem o que acontece dentro das casas.
// ==========================================
import { terrenoEm, normalizarFundo } from './cenariosGerados';

export const MARGEM_ARREDORES = 1; // em "tabuleiros": a paisagem vai até 1 tabuleiro inteiro para cada lado
export const PX_POR_CASA_ARREDORES = 5; // resolução da paisagem (é vista de longe e sob névoa)

// Céu (topo e horizonte), névoa, sol e luz ambiente (céu/chão) por bioma. three.js não lê classes CSS: a paleta mora aqui.
const AMBIENTES = {
    padrao: { ceuTopo: '#0b1022', horizonte: '#2a2f45', sol: '#fff1d6', forcaSol: 1.3, luzCeu: '#9fb6ff', luzChao: '#2a2420', forcaAmbiente: 0.55 },
    cidade: { ceuTopo: '#120a2a', horizonte: '#3a2a55', sol: '#ffd6f0', forcaSol: 1.1, luzCeu: '#b49cff', luzChao: '#1e1a26', forcaAmbiente: 0.6 },
    vila: { ceuTopo: '#3d6fb0', horizonte: '#c9dbe8', sol: '#fff1d6', forcaSol: 1.5, luzCeu: '#cfe3ff', luzChao: '#3a3324', forcaAmbiente: 0.6 },
    floresta: { ceuTopo: '#2d5a8a', horizonte: '#a9c4b8', sol: '#fff4dc', forcaSol: 1.35, luzCeu: '#c8e6d0', luzChao: '#22301e', forcaAmbiente: 0.55 },
    planicie: { ceuTopo: '#3a74c0', horizonte: '#d2e2ee', sol: '#fff3d8', forcaSol: 1.55, luzCeu: '#d6e8ff', luzChao: '#3a3a22', forcaAmbiente: 0.6 },
    neve: { ceuTopo: '#6f8fb0', horizonte: '#e3ecf2', sol: '#f4f8ff', forcaSol: 1.25, luzCeu: '#e8f1ff', luzChao: '#8a96a0', forcaAmbiente: 0.75 },
    gelo: { ceuTopo: '#4f7fa8', horizonte: '#d4ecf6', sol: '#eaf6ff', forcaSol: 1.25, luzCeu: '#d8f0ff', luzChao: '#6a8a9a', forcaAmbiente: 0.75 },
    vulcanico: { ceuTopo: '#1a0a0a', horizonte: '#5a2414', sol: '#ffb070', forcaSol: 1.1, luzCeu: '#ff9a6a', luzChao: '#2a1008', forcaAmbiente: 0.5 },
    magmatico: { ceuTopo: '#220806', horizonte: '#7a2a10', sol: '#ff9a50', forcaSol: 1.05, luzCeu: '#ff8a4a', luzChao: '#3a1206', forcaAmbiente: 0.55 },
    deserto: { ceuTopo: '#4a86c8', horizonte: '#f0dcb4', sol: '#fff0cc', forcaSol: 1.6, luzCeu: '#ffe9c4', luzChao: '#5a4628', forcaAmbiente: 0.6 },
    montanhas: { ceuTopo: '#3a6aa0', horizonte: '#c4d2dc', sol: '#fff2dc', forcaSol: 1.45, luzCeu: '#d0e0f0', luzChao: '#3a3a30', forcaAmbiente: 0.6 },
    montanhas_nevadas: { ceuTopo: '#5a80a8', horizonte: '#dde8f0', sol: '#f6f9ff', forcaSol: 1.35, luzCeu: '#e4eeff', luzChao: '#7a848c', forcaAmbiente: 0.7 },
    rochoso: { ceuTopo: '#4a6a8a', horizonte: '#b8bcc0', sol: '#fff0dc', forcaSol: 1.4, luzCeu: '#d0d8e0', luzChao: '#3a3632', forcaAmbiente: 0.55 },
    ceu: { ceuTopo: '#2f6ad0', horizonte: '#cfe6ff', sol: '#ffffff', forcaSol: 1.5, luzCeu: '#e0efff', luzChao: '#9ab8e0', forcaAmbiente: 0.8 },
    caverna: { ceuTopo: '#07070a', horizonte: '#1c1814', sol: '#ffd9aa', forcaSol: 0.95, luzCeu: '#b4a08a', luzChao: '#2a2018', forcaAmbiente: 0.75 },
};
// 🕶️ Cego: escuridão total, só um fio de luz para enxergar o próprio tabuleiro.
const AMBIENTE_CEGO = { ceuTopo: '#000000', horizonte: '#000000', sol: '#5a6a80', forcaSol: 0.3, luzCeu: '#20262e', luzChao: '#000000', forcaAmbiente: 0.25 };

export function ambienteDaCena(cena, escuro = false) {
    if (escuro) return AMBIENTE_CEGO;
    const fundo = normalizarFundo(cena?.fundo);
    return (fundo && AMBIENTES[fundo.bioma]) || AMBIENTES.padrao;
}

// Câmera presa perto da mesa: não atravessa o chão, não se afasta até o tabuleiro virar um ponto, não foge dele.
export function limitesDaCamera(mapSize) {
    const lado = Number(mapSize) > 0 ? Number(mapSize) : 1;
    return { distanciaMinima: lado * 0.2, distanciaMaxima: lado * 2, anguloMaximo: Math.PI / 2 - 0.12, folga: lado * 0.15 };
}

// O ponto para onde a câmera olha fica sobre o tabuleiro (com uma folga), no chão ou pouco acima. Devolve [x, y, z].
export function limitarAlvo(x, y, z, mapSize) {
    const { folga } = limitesDaCamera(mapSize);
    const lado = Number(mapSize) > 0 ? Number(mapSize) : 1;
    const prender = (v, a, b) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : (a + b) / 2);
    return [prender(x, -folga, lado + folga), prender(y, 0, lado * 0.5), prender(z, -folga, lado + folga)];
}

// Quanto a paisagem escurece num ponto (1 = igual ao tabuleiro, perto de 0 = longe). `dist` em casas a partir da borda.
export function brilhoDoArredor(dist, mapSize) {
    const d = Math.max(0, Number(dist) || 0);
    const alcance = Math.max(1, (Number(mapSize) || 1) * MARGEM_ARREDORES);
    const t = Math.min(1, d / alcance);
    return 0.72 - 0.42 * t; // já começa um pouco mais escuro que o tabuleiro, para a borda das casas se destacar
}

// Cor [r,g,b] da paisagem no ponto (x, y) em casas (fora do tabuleiro), continuando o terreno do cenário gerado.
export function corDoArredor(fundoBruto, x, y, mapSize) {
    const fundo = normalizarFundo(fundoBruto);
    if (!fundo) return null;
    const lado = Number(mapSize) || 1;
    const dx = Math.max(0, -x, x - lado);
    const dy = Math.max(0, -y, y - lado);
    const k = brilhoDoArredor(Math.hypot(dx, dy), lado);
    const { cor } = terrenoEm(fundo.bioma, x, y, fundo.semente, true, fundo.detalhe === 'elaborado');
    return [Math.round(cor[0] * k), Math.round(cor[1] * k), Math.round(cor[2] * k)];
}
