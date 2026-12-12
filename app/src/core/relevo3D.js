// ==========================================
// 🏔️ RELEVO DO TABULEIRO 3D — regras puras.
// O 3D mostra exatamente as alturas que o 2D usa nas regras (core/obstaculos.js): cada casa com obstáculo vira uma
// coluna da altura dele, na escala da cena (metros por casa). Escombros ficam rentes ao chão. Nada é inventado só para
// o 3D: se a altura muda no 2D (o Mestre pinta, um arremesso quebra), muda igual aqui.
// Coordenadas: a casa (x, y) ocupa [x, x+1] × [y, y+1] no chão do 3D (eixo X = x, eixo Z = y), centro em (x+0.5, y+0.5).
// ==========================================
import { obstaculosDaCena, ESCOMBROS } from './obstaculos';

export const ESCALA_PADRAO = 1.5; // metros por casa, o mesmo padrão do arremesso
export const ALTURA_ESCOMBROS = 0.15; // em casas: só um monte de pedras no chão

// Paleta do relevo (three.js não lê classes CSS): tons de terreno com um brilho neon bem discreto do tema.
// `forma`: 'cone' para o que é fino (árvore, cerca, cacto) não esconder o tabuleiro; 'caixa' para o resto.
export const CORES_RELEVO = {
    leve: { base: '#2f5d36', brilho: '#00ff88', forma: 'cone' },
    medio: { base: '#6b5a48', brilho: '#00ccff', forma: 'caixa' },
    duro: { base: '#4a4f5c', brilho: '#0088ff', forma: 'caixa' },
    montanha: { base: '#6e665a', brilho: '#00ffcc', forma: 'caixa' },
    escombros: { base: '#4a3e34', brilho: '#ff00aa', forma: 'caixa' },
};
export const COR_ARREDORES = '#0b0c10';
export const COR_CHAO_SEM_IMAGEM = '#11131a';

export function metrosPorCasa(cena) {
    const e = Number(cena?.escala);
    return Number.isFinite(e) && e > 0 ? e : ESCALA_PADRAO;
}

// Metros -> casas (unidade do 3D). Valores inválidos ou negativos viram 0.
export function metrosEmCasas(metros, escala = ESCALA_PADRAO) {
    const m = Number(metros);
    if (!Number.isFinite(m) || m <= 0) return 0;
    const e = Number(escala) > 0 ? Number(escala) : ESCALA_PADRAO;
    return m / e;
}

function lerChave(chave) {
    const partes = String(chave).split('_');
    if (partes.length !== 2 || partes.some(p => p.trim() === '')) return null;
    const x = Number(partes[0]);
    const y = Number(partes[1]);
    return Number.isInteger(x) && Number.isInteger(y) ? { x, y } : null;
}

const dentroDoMapa = (x, y, mapSize) => x >= 0 && y >= 0 && x < mapSize && y < mapSize;

function tipoDoObstaculo(o) {
    if (o.indestrutivel) return 'montanha';
    return CORES_RELEVO[o.classe] ? o.classe : 'medio';
}

// Colunas do relevo da cena: [{ x, y, altura (casas), metros, tipo, nome }]. Mesma fonte das regras de arremesso.
export function relevoDaCena(cena, mapSize) {
    if (!cena || !(mapSize > 0)) return [];
    const escala = metrosPorCasa(cena);
    const blocos = [];
    obstaculosDaCena(cena).forEach((o, chave) => {
        const casa = lerChave(chave);
        if (!casa || !dentroDoMapa(casa.x, casa.y, mapSize)) return;
        const altura = metrosEmCasas(o.altura, escala);
        if (altura <= 0) return;
        blocos.push({ ...casa, altura, metros: o.altura, tipo: tipoDoObstaculo(o), nome: o.nome });
    });
    Object.entries(cena.obstaculos || {}).forEach(([chave, m]) => {
        if (m?.t !== ESCOMBROS) return;
        const casa = lerChave(chave);
        if (!casa || !dentroDoMapa(casa.x, casa.y, mapSize)) return;
        blocos.push({ ...casa, altura: ALTURA_ESCOMBROS, metros: 0, tipo: 'escombros', nome: 'Escombros' });
    });
    return blocos;
}

// { leve: [...], medio: [...], ... } — só os tipos que existem, para desenhar cada um de uma vez.
export function agruparPorTipo(blocos) {
    const grupos = {};
    (blocos || []).forEach((b) => {
        if (!CORES_RELEVO[b?.tipo]) return;
        (grupos[b.tipo] = grupos[b.tipo] || []).push(b);
    });
    return grupos;
}

// Ponto do chão (eixos X e Z do 3D) -> casa { x, y }, ou null fora do tabuleiro.
export function casaDoPonto(px, pz, mapSize) {
    const x = Math.floor(Number(px));
    const y = Math.floor(Number(pz));
    if (!Number.isFinite(x) || !Number.isFinite(y) || !dentroDoMapa(x, y, mapSize)) return null;
    return { x, y };
}
