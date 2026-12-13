// ==========================================
// 🌄 Pinta a paisagem em volta do tabuleiro 3D (canvas). As cores vêm de core/arredores3D.js.
//   • cenário gerado: o terreno do bioma continua para fora, escurecendo com a distância;
//   • imagem enviada pelo Mestre: a própria imagem esticada e borrada, para as cores continuarem sem desenhar nada novo.
// O meio (onde fica o tabuleiro) é coberto pelo tabuleiro, então não importa o que tem lá.
// ==========================================
import { chaveDoFundo, descreverCenario } from '../../core/cenariosGerados';
import { casasDoObjeto } from '../../core/obstaculos';
import { desenharCenarioDescrito } from './cenarioCanvas';
import { corDoArredor, MARGEM_ARREDORES, PX_POR_CASA_ARREDORES } from '../../core/arredores3D';

const cache = new Map();
const LIMITE_CACHE = 4;

function guardar(chave, valor) {
    if (cache.size >= LIMITE_CACHE) cache.delete(cache.keys().next().value);
    cache.set(chave, valor);
}

// A borda de fora some na cor do horizonte (a mesma da névoa e do chão distante): sem linha reta onde a paisagem acaba.
function dissolverBorda(ctx, lado, corHorizonte) {
    if (!corHorizonte || typeof ctx.createRadialGradient !== 'function') return;
    const meio = lado / 2;
    const g = ctx.createRadialGradient(meio, meio, lado * 0.3, meio, meio, lado * 0.5);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, corHorizonte);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, lado, lado);
}

// 🟫 O chão das casas no 3D, para cenário gerado: o mesmo desenho do 2D (terreno, ruas, rios, flores, tufos...) MENOS os
// objetos que já existem em 3D (prédios, árvores, carros, rochas...: os que viram obstáculo), e sem escurecer as bordas.
// Assim o chão não fica com uma "foto" dos objetos por baixo deles. null se não dá para desenhar.
export function canvasDoChao3D(fundo) {
    const chave = chaveDoFundo(fundo);
    if (!chave || typeof document === 'undefined') return null;
    const id = `chao|${chave}`;
    if (cache.has(id)) return cache.get(id);
    const d = descreverCenario(fundo);
    if (!d) return null;
    const canvas = document.createElement('canvas');
    let desenhou = false;
    try {
        desenhou = desenharCenarioDescrito(canvas, { ...d, objetos: d.objetos.filter(o => !casasDoObjeto(o)) }, { semVinheta: true });
    } catch { desenhou = false; }
    if (!desenhou) return null;
    guardar(id, canvas);
    return canvas;
}

// ✨ Granulado: um ruído pequeno que se repete, usado como relevo fino (bumpMap) no chão do 3D, para ele não parecer uma
// foto lisa quando a câmera chega perto (primeira pessoa). Sempre o mesmo (sorteio fixo). null sem canvas.
export const LADO_DO_GRANULADO = 128;
let granulado = null;
export function canvasDeGranulado() {
    if (granulado) return granulado;
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = LADO_DO_GRANULADO; canvas.height = LADO_DO_GRANULADO;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx || typeof ctx.createImageData !== 'function') return null;
    const img = ctx.createImageData(LADO_DO_GRANULADO, LADO_DO_GRANULADO);
    let s = 1234567;
    for (let i = 0; i < img.data.length; i += 4) {
        s = (Math.imul(s, 1103515245) + 12345) >>> 0;
        const v = 96 + ((s >>> 16) % 64); // cinza médio com variação: só relevo, sem cor
        img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    granulado = canvas;
    return canvas;
}

// Canvas da paisagem do cenário gerado (lado = mapSize * (1 + 2 * margem) casas), ou null.
export function canvasDosArredoresGerados(fundo, mapSize, corHorizonte) {
    const chave = chaveDoFundo(fundo);
    if (!chave || typeof document === 'undefined') return null;
    const id = `g|${chave}|${mapSize}|${corHorizonte || ''}`;
    if (cache.has(id)) return cache.get(id);
    const margem = mapSize * MARGEM_ARREDORES;
    const casas = mapSize + margem * 2;
    const lado = casas * PX_POR_CASA_ARREDORES;
    const canvas = document.createElement('canvas');
    canvas.width = lado; canvas.height = lado;
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx || typeof ctx.createImageData !== 'function') return null;
    const img = ctx.createImageData(lado, lado);
    for (let py = 0; py < lado; py++) {
        const y = py / PX_POR_CASA_ARREDORES - margem;
        for (let px = 0; px < lado; px++) {
            const x = px / PX_POR_CASA_ARREDORES - margem;
            const dentro = x >= 0 && y >= 0 && x < mapSize && y < mapSize;
            const cor = dentro ? [0, 0, 0] : (corDoArredor(fundo, x, y, mapSize) || [0, 0, 0]);
            const i = (py * lado + px) * 4;
            img.data[i] = cor[0]; img.data[i + 1] = cor[1]; img.data[i + 2] = cor[2]; img.data[i + 3] = 255;
        }
    }
    ctx.putImageData(img, 0, 0);
    dissolverBorda(ctx, lado, corHorizonte);
    guardar(id, canvas);
    return canvas;
}

// Canvas da paisagem a partir de uma imagem já carregada (a do Mestre): esticada, borrada e escurecida. null se não der.
// O borrão vem de reduzir a imagem a poucos pixels e ampliar de novo (funciona em qualquer navegador, sem ctx.filter).
const LADO_BORRAO = 24;
export function canvasDosArredoresDaImagem(imagem, mapSize, corHorizonte) {
    if (!imagem || typeof document === 'undefined') return null;
    try {
        const pequeno = document.createElement('canvas');
        pequeno.width = LADO_BORRAO; pequeno.height = LADO_BORRAO;
        const cp = pequeno.getContext && pequeno.getContext('2d');
        const lado = 512;
        const canvas = document.createElement('canvas');
        canvas.width = lado; canvas.height = lado;
        const ctx = canvas.getContext && canvas.getContext('2d');
        if (!cp || !ctx) return null;
        cp.drawImage(imagem, 0, 0, LADO_BORRAO, LADO_BORRAO);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(pequeno, -lado * 0.1, -lado * 0.1, lado * 1.2, lado * 1.2);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(0, 0, lado, lado);
        dissolverBorda(ctx, lado, corHorizonte);
        return canvas;
    } catch (e) {
        return null;
    }
}

export const ladoDosArredores = (mapSize) => mapSize * (1 + 2 * MARGEM_ARREDORES);
