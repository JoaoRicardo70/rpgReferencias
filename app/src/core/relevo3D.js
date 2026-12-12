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
//   geometria: caixa | cone | piramide | esfera | cilindro | octaedro | dodecaedro (todas de tamanho 1, centradas)
//   base/topo: fração da altura da casa onde a parte começa e termina (a peça mais alta sempre chega a 1 = altura da regra)
//   largura: fração da casa (1 = encosta na vizinha, para blocos iguais lado a lado virarem um só)
//   deitado: cilindro deitado (tronco caído); brilho/emissao: luz neon própria da peça.
const TRONCO = '#5a3e2b';
export const FORMAS_RELEVO = {
    predio: [
        { geometria: 'caixa', base: 0, topo: 0.99, largura: 1, cor: '#343b48', brilho: '#00ccff', emissao: 0.05 },
        { geometria: 'caixa', base: 0.99, topo: 1, largura: 0.8, cor: '#0a1a24', brilho: '#00ffcc', emissao: 0.22 },
    ],
    casa: [
        { geometria: 'caixa', base: 0, topo: 0.62, largura: 1, cor: '#cdbb9a', brilho: '#ffcc88', emissao: 0.03 },
        { geometria: 'piramide', base: 0.62, topo: 1, largura: 1, cor: '#8a3b2c', brilho: '#ff00aa', emissao: 0.04 },
    ],
    arvore: [
        { geometria: 'cilindro', base: 0, topo: 0.4, largura: 0.18, cor: TRONCO },
        { geometria: 'esfera', base: 0.3, topo: 1, largura: 0.95, cor: '#2f6b35', brilho: '#00ff88', emissao: 0.03 },
    ],
    pinheiro: [
        { geometria: 'cilindro', base: 0, topo: 0.22, largura: 0.16, cor: TRONCO },
        { geometria: 'cone', base: 0.15, topo: 1, largura: 0.85, cor: '#1f4d2b', brilho: '#00ff88', emissao: 0.03 },
    ],
    pinheiro_neve: [
        { geometria: 'cilindro', base: 0, topo: 0.22, largura: 0.16, cor: TRONCO },
        { geometria: 'cone', base: 0.15, topo: 1, largura: 0.85, cor: '#c9d6dc', brilho: '#00ccff', emissao: 0.04 },
    ],
    cacto: [{ geometria: 'cilindro', base: 0, topo: 1, largura: 0.32, cor: '#3d7a3a', brilho: '#00ff88', emissao: 0.03 }],
    tronco: [{ geometria: 'cilindro', base: 0, topo: 1, largura: 0.9, deitado: true, cor: TRONCO }],
    carro: [
        { geometria: 'caixa', base: 0, topo: 0.55, largura: 0.8, cor: '#2a2f3a', brilho: '#ff00aa', emissao: 0.25 },
        { geometria: 'caixa', base: 0.55, topo: 1, largura: 0.5, cor: '#1a1e26', brilho: '#00ccff', emissao: 0.2 },
    ],
    poco: [{ geometria: 'cilindro', base: 0, topo: 1, largura: 0.8, cor: '#7c7a74' }],
    pedra: [{ geometria: 'dodecaedro', base: 0, topo: 1, largura: 0.95, cor: '#6f6c66' }],
    estalagmite: [{ geometria: 'cone', base: 0, topo: 1, largura: 0.7, cor: '#6b5c50' }],
    cristal: [{ geometria: 'octaedro', base: 0, topo: 1, largura: 0.6, cor: '#3a2a5c', brilho: '#ff00ff', emissao: 0.9 }],
    pico: [{ geometria: 'caixa', base: 0, topo: 1, largura: 1, cor: '#6e665a', brilho: '#00ffcc', emissao: 0.03 }],
    pico_neve: [
        { geometria: 'caixa', base: 0, topo: 0.85, largura: 1, cor: '#7a7c80', brilho: '#00ccff', emissao: 0.03 },
        { geometria: 'caixa', base: 0.85, topo: 1, largura: 1, cor: '#eef3f7', brilho: '#ffffff', emissao: 0.05 },
    ],
    // Marcas do Mestre (sem objeto desenhado): bloco pela classe.
    manual_leve: [{ geometria: 'caixa', base: 0, topo: 1, largura: 0.6, cor: '#3f6a45', brilho: '#00ff88', emissao: 0.06 }],
    manual_medio: [{ geometria: 'caixa', base: 0, topo: 1, largura: 0.92, cor: '#6b5a48', brilho: '#00ccff', emissao: 0.06 }],
    manual_duro: [{ geometria: 'caixa', base: 0, topo: 1, largura: 1, cor: '#4a4f5c', brilho: '#0088ff', emissao: 0.06 }],
    escombros: [{ geometria: 'dodecaedro', base: 0, topo: 1, largura: 0.8, cor: '#5a4c40', brilho: '#ff00aa', emissao: 0.04 }],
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
        blocos.push({ ...casa, altura, metros: o.altura, tipo: tipoDoObstaculo(o), forma: formaDoObstaculo(o), nome: o.nome });
    });
    Object.entries(cena.obstaculos || {}).forEach(([chave, m]) => {
        if (m?.t !== ESCOMBROS) return;
        const casa = lerChave(chave);
        if (!casa || !dentroDoMapa(casa.x, casa.y, mapSize)) return;
        blocos.push({ ...casa, altura: ALTURA_ESCOMBROS, metros: 0, tipo: 'escombros', forma: 'escombros', nome: 'Escombros' });
    });
    return blocos;
}

// { predio: [...], arvore: [...], ... } — só as formas que existem, para desenhar cada uma de uma vez.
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

// Ponto do chão (eixos X e Z do 3D) -> casa { x, y }, ou null fora do tabuleiro.
export function casaDoPonto(px, pz, mapSize) {
    const x = Math.floor(Number(px));
    const y = Math.floor(Number(pz));
    if (!Number.isFinite(x) || !Number.isFinite(y) || !dentroDoMapa(x, y, mapSize)) return null;
    return { x, y };
}
