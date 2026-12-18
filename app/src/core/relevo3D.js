// ==========================================
// 🏔️ RELEVO DO TABULEIRO 3D — regras puras.
// O 3D mostra exatamente as alturas que o 2D usa nas regras (core/obstaculos.js): cada casa com obstáculo ganha a forma
// do que está desenhado ali (prédio, casa, árvore, rocha...), com o TOPO na altura da regra, na escala da cena (metros
// por casa). Escombros ficam rentes ao chão. Nada é inventado só para o 3D: se a altura muda no 2D (o Mestre pinta, um
// arremesso quebra), muda igual aqui.
// Coordenadas: a casa (x, y) ocupa [x, x+1] × [y, y+1] no chão do 3D (eixo X = x, eixo Z = y), centro em (x+0.5, y+0.5).
// ==========================================
import { obstaculosDaCena, ESCOMBROS } from './obstaculos';

export const ESCALA_PADRAO = 1.5; // metros por casa, o mesmo padrão do arremesso
export const ALTURA_ESCOMBROS = 0.15; // em casas: só um monte de pedras no chão
export const COR_ARREDORES = '#0b0c10';
export const COR_CHAO_SEM_IMAGEM = '#11131a';
export const COR_SEM_BRILHO = '#000000';
export const COR_PECA_PADRAO = '#6b5a48';

// Formas (three.js não lê classes CSS, então a paleta mora aqui). Cada forma tem partes empilhadas na casa:
//   geometria: caixa | cone | piramide | esfera | cilindro | prisma | octaedro | dodecaedro | icosaedro (todas de altura 1, centradas)
//   base/topo: fração da altura da casa onde a parte começa e termina (a peça mais alta sempre chega a 1 = altura da regra)
//   largura: fração da casa (1 = encosta na vizinha, para blocos iguais lado a lado virarem um só; 1.02 = faixa de fachada,
//            um tiquinho para fora da parede para aparecer, sem passar da altura)
//   deitado: cilindro deitado (tronco caído); brilho/emissao: luz neon própria da peça.
//   variacao: quanto o tom muda de uma casa para outra (0.1 = ±10%); coresPorVariante: a cor vem da variante do objeto (como no 2D).
//   janelas: fachada com janelas por andar (vidro, luz, fração acesa, janelas por casa, tamanho dentro da célula da janela).
const TRONCO = '#6e4c34'; // marrom mais claro: com a luz de cima, o tronco não vira um risco preto
export const MODELOS_PREDIO = 4; // as mesmas 4 variantes que o 2D desenha
export const FORMAS_RELEVO = {
    // Prédios: os 4 modelos do 2D (mesmas cores), cada um com sua fachada. Nada passa do topo (sem antena nem recuo):
    // a altura de todas as casas do prédio continua a da regra. As janelas são desenhadas na fachada, andar por andar
    // (3 m na escala da cena), com parte delas acesa.
    predio_0: [ // escritório de vidro: janelas largas, muitas acesas em ciano
        { geometria: 'caixa', base: 0, topo: 0.99, largura: 1, cor: '#5e6678', brilho: '#00ccff', emissao: 0.04, variacao: 0.06,
            janelas: { vidro: '#132a3a', luz: '#7fe8ff', acesas: 0.45, forca: 1.1, porCasa: 3, largura: 0.78, altura: 0.6 } },
        { geometria: 'caixa', base: 0.99, topo: 1, largura: 0.8, cor: '#0a1a24', brilho: '#00ffcc', emissao: 0.08 },
    ],
    predio_1: [ // tijolo: janelas pequenas, luz âmbar
        { geometria: 'caixa', base: 0, topo: 0.99, largura: 1, cor: '#7a665c', brilho: '#ff8844', emissao: 0.03, variacao: 0.07,
            janelas: { vidro: '#2a1e16', luz: '#ffc46a', acesas: 0.35, forca: 1.0, porCasa: 3, largura: 0.5, altura: 0.5 } },
        { geometria: 'caixa', base: 0.99, topo: 1, largura: 0.85, cor: '#4a3a30', brilho: '#ff8844', emissao: 0.08 },
    ],
    predio_2: [ // torre escura: poucas luzes frias e letreiros magenta no alto
        { geometria: 'caixa', base: 0, topo: 0.99, largura: 1, cor: '#4a5462', brilho: '#0088ff', emissao: 0.04, variacao: 0.05,
            janelas: { vidro: '#0e1420', luz: '#b0c8ff', acesas: 0.2, forca: 0.9, porCasa: 4, largura: 0.6, altura: 0.55 } },
        { geometria: 'caixa', base: 0.82, topo: 0.86, largura: 1.02, cor: '#2a0a24', brilho: '#ff00aa', emissao: 0.9 },
        { geometria: 'caixa', base: 0.91, topo: 0.94, largura: 1.02, cor: '#2a0a24', brilho: '#ff00aa', emissao: 0.9 },
        { geometria: 'caixa', base: 0.99, topo: 1, largura: 0.8, cor: '#0a1a24', brilho: '#ff00aa', emissao: 0.1 },
    ],
    predio_3: [ // concreto claro: janelas escuras, quase nenhuma acesa
        { geometria: 'caixa', base: 0, topo: 0.99, largura: 1, cor: '#8a8c92', brilho: '#ffffff', emissao: 0.02, variacao: 0.06,
            janelas: { vidro: '#2a2e36', luz: '#fff2cc', acesas: 0.08, forca: 0.8, porCasa: 3, largura: 0.6, altura: 0.45 } },
        { geometria: 'caixa', base: 0.99, topo: 1, largura: 0.85, cor: '#6a6c72', brilho: '#00ccff', emissao: 0.1 },
    ],
    casa: [
        { geometria: 'caixa', base: 0, topo: 0.62, largura: 1, cor: '#cdbb9a', brilho: '#ffcc88', emissao: 0.03, variacao: 0.08 },
        // telhados com as 3 cores do 2D (vermelho, azul, marrom), pela variante da casa
        { geometria: 'piramide', base: 0.62, topo: 1, largura: 1, cor: '#8a3b2c', coresPorVariante: ['#963e30', '#4e688e', '#765a3c'], variacao: 0.06 },
        // alicerce de pedra: faixa um tiquinho para fora da parede, no pé da casa (no fim: as outras partes mantêm a ordem)
        { geometria: 'caixa', base: 0, topo: 0.08, largura: 1.02, cor: '#6f6a62', variacao: 0.06 },
    ],
    // Árvore: copa em duas camadas (a de baixo larga e escura, a de cima menor e mais clara), como a luz bate de cima.
    arvore: [
        { geometria: 'cilindro', base: 0, topo: 0.34, largura: 0.16, cor: TRONCO, variacao: 0.1 },
        { geometria: 'icosaedro', base: 0.2, topo: 0.8, largura: 1, cor: '#2a6331', brilho: '#00ff88', emissao: 0.03, variacao: 0.16 },
        { geometria: 'icosaedro', base: 0.55, topo: 1, largura: 0.72, cor: '#3f8a44', brilho: '#00ff88', emissao: 0.03, variacao: 0.14 },
    ],
    // Pinheiro: três andares de cone, cada um mais estreito e mais claro.
    pinheiro: [
        { geometria: 'cilindro', base: 0, topo: 0.2, largura: 0.14, cor: TRONCO },
        { geometria: 'cone', base: 0.12, topo: 0.58, largura: 0.95, cor: '#1c4727', brilho: '#00ff88', emissao: 0.03, variacao: 0.14 },
        { geometria: 'cone', base: 0.38, topo: 0.8, largura: 0.72, cor: '#235633', brilho: '#00ff88', emissao: 0.03, variacao: 0.12 },
        { geometria: 'cone', base: 0.6, topo: 1, largura: 0.48, cor: '#2c693c', brilho: '#00ff88', emissao: 0.03, variacao: 0.1 },
    ],
    // Pinheiro com neve: verde-escuro embaixo, salpicado no meio e a ponta branca.
    pinheiro_neve: [
        { geometria: 'cilindro', base: 0, topo: 0.2, largura: 0.14, cor: TRONCO },
        { geometria: 'cone', base: 0.12, topo: 0.58, largura: 0.95, cor: '#2a4a3a', brilho: '#00ccff', emissao: 0.03, variacao: 0.1 },
        { geometria: 'cone', base: 0.38, topo: 0.8, largura: 0.72, cor: '#9fb4bc', brilho: '#00ccff', emissao: 0.04, variacao: 0.06 },
        { geometria: 'cone', base: 0.6, topo: 1, largura: 0.48, cor: '#eef4f8', brilho: '#ffffff', emissao: 0.05, variacao: 0.03 },
    ],
    // Cacto: corpo e topo arredondado.
    cacto: [
        { geometria: 'cilindro', base: 0, topo: 0.9, largura: 0.32, cor: '#3d7a3a', brilho: '#00ff88', emissao: 0.03, variacao: 0.12 },
        { geometria: 'esfera', base: 0.8, topo: 1, largura: 0.32, cor: '#468a42', brilho: '#00ff88', emissao: 0.03, variacao: 0.12 },
    ],
    tronco: [{ geometria: 'cilindro', base: 0, topo: 1, largura: 0.9, deitado: true, cor: TRONCO }],
    carro: [
        // a lataria nas 5 cores de carro do 2D (pela variante), a cabine de vidro e as rodas (faixa escura embaixo, no fim)
        { geometria: 'caixa', base: 0, topo: 0.55, largura: 0.8, cor: '#2a2f3a', coresPorVariante: ['#bc302c', '#345caa', '#e2e2e6', '#28282e', '#e2b834'], brilho: '#ff00aa', emissao: 0.06 },
        { geometria: 'caixa', base: 0.55, topo: 1, largura: 0.52, cor: '#1a1e26', brilho: '#00ccff', emissao: 0.2 },
        { geometria: 'caixa', base: 0, topo: 0.2, largura: 0.84, cor: '#141416' },
    ],
    // Poço: a boca de pedra, um poste e o telhadinho.
    poco: [
        { geometria: 'cilindro', base: 0, topo: 0.5, largura: 0.8, cor: '#7c7a74', variacao: 0.06 },
        { geometria: 'cilindro', base: 0.48, topo: 0.8, largura: 0.08, cor: TRONCO },
        { geometria: 'piramide', base: 0.76, topo: 1, largura: 0.9, cor: '#765a3c', variacao: 0.06 },
    ],
    pedra: [{ geometria: 'dodecaedro', base: 0, topo: 1, largura: 0.95, cor: '#6f6c66', variacao: 0.14 }],
    // Estalagmite: base larga e a ponta mais clara.
    estalagmite: [
        { geometria: 'cone', base: 0, topo: 0.7, largura: 0.75, cor: '#5f5146', variacao: 0.12 },
        { geometria: 'cone', base: 0.45, topo: 1, largura: 0.4, cor: '#857464', variacao: 0.1 },
    ],
    cristal: [{ geometria: 'octaedro', base: 0, topo: 1, largura: 0.6, cor: '#3a2a5c', brilho: '#ff00ff', emissao: 0.9 }],
    // Montanhas: colunas de rocha em prisma (como basalto), cada uma num tom.
    pico: [{ geometria: 'prisma', base: 0, topo: 1, largura: 1, cor: '#7d7264', variacao: 0.12 }],
    pico_neve: [
        { geometria: 'prisma', base: 0, topo: 0.85, largura: 1, cor: '#76726e', variacao: 0.1 },
        { geometria: 'prisma', base: 0.85, topo: 1, largura: 1, cor: '#eef3f7', brilho: '#ffffff', emissao: 0.05, variacao: 0.03 },
    ],
    // Marcas do Mestre (sem objeto desenhado): bloco pela classe.
    manual_leve: [{ geometria: 'caixa', base: 0, topo: 1, largura: 0.6, cor: '#3f6a45', brilho: '#00ff88', emissao: 0.06 }],
    manual_medio: [{ geometria: 'caixa', base: 0, topo: 1, largura: 0.92, cor: '#6b5a48', brilho: '#00ccff', emissao: 0.06 }],
    manual_duro: [{ geometria: 'caixa', base: 0, topo: 1, largura: 1, cor: '#4a4f5c', brilho: '#0088ff', emissao: 0.06 }],
    escombros: [{ geometria: 'dodecaedro', base: 0, topo: 1, largura: 0.8, cor: '#5a4c40', brilho: '#ff00aa', emissao: 0.04, variacao: 0.15 }],
};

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

// 'montanha' (indestrutível) ou a classe: o que vale para as regras.
function tipoDoObstaculo(o) {
    if (o.indestrutivel) return 'montanha';
    return ['leve', 'medio', 'duro'].includes(o.classe) ? o.classe : 'medio';
}

// A forma desenhada: pelo objeto do cenário; sem objeto (marca do Mestre), pela classe.
export function formaDoObstaculo(o) {
    if (!o) return 'manual_medio';
    const objeto = o.indestrutivel && !o.objeto ? 'pico' : o.objeto;
    if (objeto === 'predio') {
        const v = Number.isInteger(o.variante) && o.variante >= 0 ? o.variante % MODELOS_PREDIO : 0;
        return `predio_${v}`;
    }
    if (objeto) {
        const comNeve = o.neve ? `${objeto}_neve` : null;
        if (comNeve && FORMAS_RELEVO[comNeve]) return comNeve;
        if (FORMAS_RELEVO[objeto]) return objeto;
    }
    const manual = `manual_${o.classe}`;
    return FORMAS_RELEVO[manual] ? manual : 'manual_medio';
}

// Colunas do relevo da cena: [{ x, y, altura (casas), metros, tipo, forma, nome }]. Mesma fonte das regras de arremesso.
export function relevoDaCena(cena, mapSize) {
    if (!cena || !(mapSize > 0)) return [];
    const escala = metrosPorCasa(cena);
    const blocos = [];
    obstaculosDaCena(cena).forEach((o, chave) => {
        const casa = lerChave(chave);
        if (!casa || !dentroDoMapa(casa.x, casa.y, mapSize)) return;
        const altura = metrosEmCasas(o.altura, escala);
        if (altura <= 0) return;
        blocos.push({ ...casa, altura, metros: o.altura, tipo: tipoDoObstaculo(o), forma: formaDoObstaculo(o), variante: Number.isInteger(o.variante) && o.variante > 0 ? o.variante : 0, nome: o.nome });
    });
    Object.entries(cena.obstaculos || {}).forEach(([chave, m]) => {
        if (m?.t !== ESCOMBROS) return;
        const casa = lerChave(chave);
        if (!casa || !dentroDoMapa(casa.x, casa.y, mapSize)) return;
        blocos.push({ ...casa, altura: ALTURA_ESCOMBROS, metros: 0, tipo: 'escombros', forma: 'escombros', variante: 0, nome: 'Escombros' });
    });
    return blocos;
}

// { predio_0: [...], arvore: [...], ... } — só as formas que existem, para desenhar cada uma de uma vez.
export function agruparPorForma(blocos) {
    const grupos = {};
    (blocos || []).forEach((b) => {
        if (!FORMAS_RELEVO[b?.forma]) return;
        (grupos[b.forma] = grupos[b.forma] || []).push(b);
    });
    return grupos;
}

// Onde e com que tamanho uma parte da forma fica na casa do bloco: { posicao: [x,y,z], escala: [sx,sy,sz], deitado }.
// Para o cilindro deitado, o comprimento (eixo Y da peça) atravessa a casa e o diâmetro é a altura.
export function encaixeDaParte(bloco, parte) {
    const fatia = Math.max(0, (parte.topo - parte.base) * bloco.altura);
    const meio = (parte.base * bloco.altura) + fatia / 2;
    const posicao = [bloco.x + 0.5, meio, bloco.y + 0.5];
    if (parte.deitado) return { posicao, escala: [fatia, parte.largura, fatia], deitado: true };
    return { posicao, escala: [parte.largura, fatia, parte.largura], deitado: false };
}

// Cores do material de uma parte, com os padrões (sem brilho) para quem não define.
export function materialDaParte(parte) {
    return { cor: parte?.cor || COR_PECA_PADRAO, brilho: parte?.brilho || COR_SEM_BRILHO, emissao: Number(parte?.emissao) > 0 ? Number(parte.emissao) : 0 };
}

export const METROS_POR_ANDAR = 3;
// Altura de um andar em casas (unidade do 3D): as janelas ficam do tamanho certo em qualquer escala.
export function alturaDoAndar(escala) {
    return metrosEmCasas(METROS_POR_ANDAR, escala);
}

// Número de 0 a 1 fixo para cada casa (e canal `k`): a mesma árvore tem sempre o mesmo tom, para todos os jogadores.
export function ruidoDaCasa(x, y, k = 0) {
    let h = (Math.imul(Math.trunc(x) | 0, 374761393) + Math.imul(Math.trunc(y) | 0, 668265263) + Math.imul(k | 0, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

const doisDigitos = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
function hexParaRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// A cor desta peça neste bloco ('#rrggbb'): a cor da variante (se houver) ou a da peça, com o tom variando por casa.
export function corDaInstancia(parte, bloco) {
    const lista = Array.isArray(parte?.coresPorVariante) && parte.coresPorVariante.length ? parte.coresPorVariante : null;
    const v = Number.isInteger(bloco?.variante) && bloco.variante >= 0 ? bloco.variante : 0;
    const base = hexParaRgb(lista ? lista[v % lista.length] : parte?.cor) || hexParaRgb(COR_PECA_PADRAO);
    const amplitude = Math.min(0.5, Math.max(0, Number(parte?.variacao) || 0));
    const fator = 1 + (ruidoDaCasa(bloco?.x, bloco?.y, 7) * 2 - 1) * amplitude;
    return `#${doisDigitos(base[0] * fator)}${doisDigitos(base[1] * fator)}${doisDigitos(base[2] * fator)}`;
}

// Ponto do chão (eixos X e Z do 3D) -> casa { x, y }, ou null fora do tabuleiro.
export function casaDoPonto(px, pz, mapSize) {
    const x = Math.floor(Number(px));
    const y = Math.floor(Number(pz));
    if (!Number.isFinite(x) || !Number.isFinite(y) || !dentroDoMapa(x, y, mapSize)) return null;
    return { x, y };
}
