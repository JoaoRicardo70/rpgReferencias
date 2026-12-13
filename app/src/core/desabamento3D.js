// 🏚️ Destruição visual no 3D: quando um arremesso quebra estruturas (cenario.efeitoArremesso.quebradas), o que estava em pé
// desaba em pedaços (na cor da estrutura), sobe poeira, a câmera treme conforme o tamanho do que caiu e, se alguém foi jogado
// contra o chão, fica uma cratera por alguns segundos. Só visual: as regras (escombros, dano) não mudam. Funções puras.
import { acaso } from './arremesso3D';
import { FORMAS_RELEVO, corDaInstancia } from './relevo3D';

export const DURACAO_DO_DESABAMENTO = 6; // segundos (o 2D anima 2,5 s; o 3D deixa a poeira assentar)
export const ALTURA_POR_PEDACO = 0.8; // casas: uma estrutura alta vira vários pedaços empilhados
export const PEDACOS_MAXIMOS_POR_CASA = 12;
export const GRAVIDADE_DOS_PEDACOS = 14; // casas/s²
export const ALTURA_PADRAO_QUEBRADA = 2; // casas: se não se sabe a altura do que quebrou
export const COR_DOS_ESCOMBROS = '#6b5a48';
export const COR_DA_POEIRA = '#9a8f80';
export const COR_DA_CRATERA = '#1a1510';
export const POEIRA_POR_CASA = 5;
export const ACHATAMENTO_DA_POEIRA = 0.6; // as nuvens são mais largas que altas (não parecem bolas)
export const OPACIDADE_DA_POEIRA = 0.32;
export const TREMOR_MAXIMO = 0.35; // casas
export const DURACAO_DO_TREMOR = 0.8; // segundos

const numero = (v, padrao = 0) => (Number.isFinite(Number(v)) ? Number(v) : padrao);
const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
const casaValida = (c) => (Array.isArray(c) && Number.isFinite(Number(c[0])) && Number.isFinite(Number(c[1])) ? [Number(c[0]), Number(c[1])] : null);

// A cor principal da estrutura que estava em pé ('#rrggbb'), pela forma do relevo e a variante; sem forma, cor de escombro.
export function corDaEstrutura(bloco) {
    const parte = bloco && FORMAS_RELEVO[bloco.forma] ? FORMAS_RELEVO[bloco.forma][0] : null;
    return parte ? corDaInstancia(parte, bloco) : COR_DOS_ESCOMBROS;
}

// Os pedaços que caem: para cada casa quebrada, a estrutura (altura em casas, de `estruturaDe(x, y)`) é cortada em fatias
// empilhadas que saem com um empurrão para fora e giram. Os de cima demoram um tiquinho mais (o prédio cede de baixo para cima).
export function pedacosDoDesabamento(quebradas, estruturaDe) {
    const lista = [];
    (Array.isArray(quebradas) ? quebradas : []).forEach((c) => {
        const casa = casaValida(c);
        if (!casa) return;
        const [x, y] = casa;
        const bloco = typeof estruturaDe === 'function' ? estruturaDe(x, y) : null;
        const altura = numero(bloco?.altura) > 0 ? numero(bloco.altura) : ALTURA_PADRAO_QUEBRADA;
        const n = limitar(Math.ceil(altura / ALTURA_POR_PEDACO), 1, PEDACOS_MAXIMOS_POR_CASA);
        const fatia = altura / n;
        const cor = corDaEstrutura(bloco);
        for (let i = 0; i < n; i++) {
            const r = (canal) => acaso(x, y, i, canal + 20);
            const angulo = r(1) * Math.PI * 2;
            const empurrao = 0.6 + r(2) * 1.6 + (i / n) * 1.2; // os de cima voam mais longe
            lista.push({
                x: x + 0.5 + (r(3) - 0.5) * 0.3,
                y: fatia * (i + 0.5),
                z: y + 0.5 + (r(4) - 0.5) * 0.3,
                largura: 0.45 + r(5) * 0.45, altura: Math.max(0.15, fatia * (0.7 + r(6) * 0.3)), profundidade: 0.45 + r(7) * 0.45,
                vx: Math.cos(angulo) * empurrao, vy: 0.5 + r(8) * 2, vz: Math.sin(angulo) * empurrao,
                giro: (r(9) - 0.5) * 6, atraso: (i / n) * 0.25,
                cor,
            });
        }
    });
    return lista;
}

// Onde está um pedaço no instante t: parado até o atraso, depois cai com gravidade e para no chão (apoiado pela metade da
// altura dele), sem atravessar.
export function posicaoDoPedaco(p, t) {
    const tt = Math.max(0, numero(t) - numero(p?.atraso));
    const chao = numero(p?.altura) / 2;
    const c = numero(p?.y) - chao;
    const pouso = (numero(p?.vy) + Math.sqrt(numero(p?.vy) ** 2 + 2 * GRAVIDADE_DOS_PEDACOS * Math.max(0, c))) / GRAVIDADE_DOS_PEDACOS;
    const voo = Math.min(tt, pouso);
    const y = tt >= pouso ? chao : numero(p?.y) + numero(p?.vy) * voo - (GRAVIDADE_DOS_PEDACOS * voo * voo) / 2;
    return { x: numero(p?.x) + numero(p?.vx) * voo, y: Math.max(chao, y), z: numero(p?.z) + numero(p?.vz) * voo, angulo: numero(p?.giro) * voo };
}

// Nuvens de poeira na base de cada casa quebrada: crescem, sobem devagar e somem.
export function nuvensDePoeira(quebradas, estruturaDe) {
    const lista = [];
    (Array.isArray(quebradas) ? quebradas : []).forEach((c) => {
        const casa = casaValida(c);
        if (!casa) return;
        const [x, y] = casa;
        const bloco = typeof estruturaDe === 'function' ? estruturaDe(x, y) : null;
        const altura = numero(bloco?.altura) > 0 ? numero(bloco.altura) : ALTURA_PADRAO_QUEBRADA;
        for (let i = 0; i < POEIRA_POR_CASA; i++) {
            const r = (canal) => acaso(x, y, i, canal + 40);
            lista.push({
                x: x + 0.5 + (r(1) - 0.5) * 1.6, z: y + 0.5 + (r(2) - 0.5) * 1.6,
                raio: 0.35 + r(3) * 0.3 + Math.min(0.7, altura * 0.07), subida: 0.25 + r(4) * 0.45, atraso: r(5) * 0.5,
            });
        }
    });
    return lista;
}

// A nuvem no instante t: { raio, y, opacidade }. Cresce rápido, sobe, e some no fim do desabamento.
export function estadoDaPoeira(n, t, duracao = DURACAO_DO_DESABAMENTO) {
    const tt = Math.max(0, numero(t) - numero(n?.atraso));
    const u = limitar(tt / Math.max(0.01, duracao - numero(n?.atraso)), 0, 1);
    const cresce = 1 - (1 - Math.min(1, tt / 1.2)) ** 2;
    return {
        raio: numero(n?.raio) * (0.3 + 0.9 * cresce),
        y: 0.3 + numero(n?.subida) * tt,
        opacidade: tt <= 0 ? 0 : OPACIDADE_DA_POEIRA * (1 - u) * Math.min(1, tt / 0.2),
    };
}

// Quanto a câmera treme (0..TREMOR_MAXIMO): pela soma das alturas que caíram (um prédio inteiro treme bem mais que um muro).
export function forcaDoTremor(quebradas, estruturaDe) {
    let total = 0;
    (Array.isArray(quebradas) ? quebradas : []).forEach((c) => {
        const casa = casaValida(c);
        if (!casa) return;
        const bloco = typeof estruturaDe === 'function' ? estruturaDe(casa[0], casa[1]) : null;
        total += numero(bloco?.altura) > 0 ? numero(bloco.altura) : ALTURA_PADRAO_QUEBRADA;
    });
    return limitar(total * 0.02, 0, TREMOR_MAXIMO);
}

// O deslocamento da câmera no instante t ([dx, dy, dz] em casas): um chacoalhão que some em DURACAO_DO_TREMOR.
export function tremorNoInstante(forca, t) {
    const tt = numero(t);
    if (!(forca > 0) || tt < 0 || tt >= DURACAO_DO_TREMOR) return [0, 0, 0];
    const amortece = (1 - tt / DURACAO_DO_TREMOR) ** 2;
    const f = forca * amortece;
    return [Math.sin(tt * 47) * f, Math.sin(tt * 61 + 1.3) * f * 0.6, Math.sin(tt * 53 + 2.1) * f];
}

// Cratera: quando ele foi jogado contra o chão (bateu na casa onde parou, a 0 m). { x, z, raio } ou null.
export function crateraDoArremesso(efeito) {
    const impacto = casaValida(efeito?.impacto);
    const destino = Array.isArray(efeito?.destino) ? efeito.destino : null;
    if (!impacto || !destino) return null;
    if (numero(destino[0]) !== impacto[0] || numero(destino[1]) !== impacto[1] || numero(destino[2]) > 0) return null;
    return { x: impacto[0] + 0.5, z: impacto[1] + 0.5, raio: 0.9 };
}

// A cratera aparece de uma vez e some só no último terço do desabamento.
export function opacidadeDaCratera(t, duracao = DURACAO_DO_DESABAMENTO) {
    const u = numero(t) / duracao;
    if (u < 0) return 0;
    if (u <= 2 / 3) return 0.85;
    return limitar((1 - u) * 3, 0, 1) * 0.85;
}
