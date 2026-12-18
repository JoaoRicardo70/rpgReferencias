// ==========================================
// 🌱 GRAMA 3D — onde nascem os tufos de grama do tabuleiro 3D (só visual, nada disso é gravado nem muda o jogo).
// O chão do 3D é o desenho do 2D visto de cima: de perto ele é liso. Os tufos dão volume onde o terreno é verde
// (planície, floresta, vila, parques da cidade, a base das montanhas), nunca na água, na rua, na areia ou na neve,
// nem nas casas ocupadas por estruturas (prédio, árvore, rocha...). Mesma semente, mesmos tufos para todos.
// Unidades: casas (x, z no chão; a casa (x, y) vai de x a x+1).
// ==========================================
import { criarRng, terrenoEm, TAMANHO_CENARIO } from './cenariosGerados';

export const ALTURA_DO_TUFO = [0.16, 0.3]; // casas (≈ 25 a 45 cm numa escala de 1,5 m)
export const MAXIMO_DE_TUFOS = 30000; // teto de segurança (mapa 60×60 na Alta)

// A cor é de grama? Verde claro de verdade (o verde domina o vermelho e o azul), em terreno firme (não água/rua/lava).
export function ehGrama(cor, solo = 'terra') {
    if (!Array.isArray(cor) || solo !== 'terra') return false;
    const [r, g, b] = cor;
    return g >= 40 && g > r * 1.12 && g > b * 1.15;
}

// Os tufos de um cenário gerado: [{ x, z, altura, giro, cor: [r, g, b] }] (x, z em casas no chão do tabuleiro).
// `porCasa`: tufos por casa (a qualidade gráfica decide; 0 = sem grama). `alturas`: Map "x_y" do relevo (casas
// ocupadas por estruturas ficam sem grama).
export function tufosDeGrama(fundo, { lado = TAMANHO_CENARIO, alturas = null, porCasa = 0 } = {}) {
    if (!fundo || !fundo.bioma || !(porCasa > 0)) return [];
    const l = Math.max(1, Math.round(Number(lado) || TAMANHO_CENARIO));
    const realista = fundo.detalhe === 'elaborado';
    const semente = Number(fundo.semente) || 0;
    const rng = criarRng(semente * 53 + 11);
    const ocupada = (x, y) => !!alturas && typeof alturas.has === 'function' && alturas.has(`${x}_${y}`);
    const total = Math.min(MAXIMO_DE_TUFOS, Math.round(l * l * porCasa));
    const tufos = [];
    for (let i = 0; i < total; i++) {
        // Sempre os mesmos 4 sorteios por tentativa: a posição de um tufo não depende de os anteriores terem nascido.
        const x = rng() * l; const z = rng() * l; const a = rng(); const giro = rng() * Math.PI * 2;
        if (ocupada(Math.floor(x), Math.floor(z))) continue;
        const t = terrenoEm(fundo.bioma, x, z, semente, true, realista);
        if (!t || !ehGrama(t.cor, t.solo)) continue;
        tufos.push({ x, z, altura: ALTURA_DO_TUFO[0] + a * (ALTURA_DO_TUFO[1] - ALTURA_DO_TUFO[0]), giro, cor: t.cor });
    }
    return tufos;
}
