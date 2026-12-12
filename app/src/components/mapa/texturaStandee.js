import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
    PX_LARGURA_PLACA, PX_ALTURA_PLACA, PX_RETRATO, PX_BORDA, PX_CANTO,
    COR_FUNDO_PLACA, COR_LETRA, recorteCobrir,
} from '../../core/standee3D';

// 🪧 Desenha as texturas do standee num canvas: a placa (retângulo de cantos redondos com borda na cor do jogador) e o
// retrato redondo que fica em cima da base. Sem imagem, ou se ela não carregar (link quebrado, site que não libera a
// imagem para o WebGL), a placa mostra a inicial sobre a cor do jogador.

function novoCanvas(largura, altura) {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = largura;
    canvas.height = altura;
    let ctx = null;
    try { ctx = canvas.getContext ? canvas.getContext('2d') : null; } catch { ctx = null; }
    return ctx ? { canvas, ctx } : null;
}

function retanguloArredondado(ctx, x, y, largura, altura, raio) {
    const r = Math.max(0, Math.min(raio, largura / 2, altura / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + largura - r, y);
    ctx.quadraticCurveTo(x + largura, y, x + largura, y + r);
    ctx.lineTo(x + largura, y + altura - r);
    ctx.quadraticCurveTo(x + largura, y + altura, x + largura - r, y + altura);
    ctx.lineTo(x + r, y + altura);
    ctx.quadraticCurveTo(x, y + altura, x, y + altura - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

// Preenche a área já recortada (clip) com a imagem cortada para cobrir, ou com a cor e a letra.
function preencher(ctx, imagem, cor, letra, largura, altura) {
    if (imagem) {
        ctx.fillStyle = COR_FUNDO_PLACA;
        ctx.fillRect(0, 0, largura, altura);
        const corte = recorteCobrir(imagem.naturalWidth || imagem.width, imagem.naturalHeight || imagem.height, largura, altura);
        if (corte) ctx.drawImage(imagem, corte.sx, corte.sy, corte.sw, corte.sh, 0, 0, largura, altura);
        return;
    }
    ctx.fillStyle = cor;
    ctx.fillRect(0, 0, largura, altura);
    ctx.fillStyle = COR_FUNDO_PLACA;
    ctx.globalAlpha = 0.35; // escurece um pouco para a letra branca aparecer em qualquer cor de jogador
    ctx.fillRect(0, 0, largura, altura);
    ctx.globalAlpha = 1;
    ctx.fillStyle = COR_LETRA;
    ctx.font = `bold ${Math.round(Math.min(largura, altura) * 0.55)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letra, largura / 2, altura / 2);
}

export function desenharPlaca(ctx, imagem, cor, letra) {
    const L = PX_LARGURA_PLACA;
    const A = PX_ALTURA_PLACA;
    ctx.clearRect(0, 0, L, A);
    ctx.save();
    retanguloArredondado(ctx, 0, 0, L, A, PX_CANTO);
    ctx.clip();
    preencher(ctx, imagem, cor, letra, L, A);
    ctx.restore();
    ctx.lineWidth = PX_BORDA;
    ctx.strokeStyle = cor;
    retanguloArredondado(ctx, PX_BORDA / 2, PX_BORDA / 2, L - PX_BORDA, A - PX_BORDA, PX_CANTO - PX_BORDA / 2);
    ctx.stroke();
}

export function desenharRetrato(ctx, imagem, cor, letra) {
    const T = PX_RETRATO;
    ctx.clearRect(0, 0, T, T);
    ctx.save();
    ctx.beginPath();
    ctx.arc(T / 2, T / 2, T / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    preencher(ctx, imagem, cor, letra, T, T);
    ctx.restore();
    ctx.lineWidth = PX_BORDA * 0.6;
    ctx.strokeStyle = cor;
    ctx.beginPath();
    ctx.arc(T / 2, T / 2, T / 2 - PX_BORDA * 0.3, 0, Math.PI * 2);
    ctx.stroke();
}

function texturaDo(canvas) {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
}

function descartar(texturas) {
    if (!texturas) return;
    texturas.placa?.dispose?.();
    texturas.retrato?.dispose?.();
}

// Desenha as duas texturas; se a imagem der erro ao desenhar, cai para a letra. null quando não há canvas (testes, SSR).
export function criarTexturasDoStandee(imagem, cor, letra) {
    const placa = novoCanvas(PX_LARGURA_PLACA, PX_ALTURA_PLACA);
    const retrato = novoCanvas(PX_RETRATO, PX_RETRATO);
    if (!placa || !retrato) return null;
    try {
        desenharPlaca(placa.ctx, imagem, cor, letra);
        desenharRetrato(retrato.ctx, imagem, cor, letra);
    } catch {
        if (!imagem) return null;
        return criarTexturasDoStandee(null, cor, letra);
    }
    return { placa: texturaDo(placa.canvas), retrato: texturaDo(retrato.canvas) };
}

// Texturas do standee de um token. Mostra a letra na hora e troca pela imagem quando ela carrega.
// A imagem é pedida com crossOrigin: um site que não libera a imagem para o WebGL dá erro e a placa fica com a letra.
// A imagem já carregada fica guardada: mudar só a cor ou o nome redesenha na hora, sem piscar a letra.
// As texturas antigas só são descartadas depois que as novas já estão na tela (senão o three reenviaria uma textura
// descartada que ainda estava em uso por um quadro).
export function useTexturasDoStandee(img, cor, letra) {
    const [texturas, setTexturas] = useState(null);
    const carregada = useRef({ url: '', imagem: null });
    const criadas = useRef(new Set()); // todo par criado por este token: o que sobrar é descartado ao desmontar

    useEffect(() => {
        let cancelado = false;
        const trocar = (novas) => {
            if (cancelado) { descartar(novas); return; }
            if (novas) criadas.current.add(novas);
            setTexturas(novas);
        };
        if (img && carregada.current.url === img && carregada.current.imagem) {
            trocar(criarTexturasDoStandee(carregada.current.imagem, cor, letra));
            return () => { cancelado = true; };
        }
        trocar(criarTexturasDoStandee(null, cor, letra));
        let imagem = null;
        if (img && typeof Image !== 'undefined') {
            imagem = new Image();
            if (!img.startsWith('data:')) imagem.crossOrigin = 'anonymous';
            imagem.decoding = 'async';
            imagem.onload = () => {
                if (cancelado) return;
                carregada.current = { url: img, imagem };
                trocar(criarTexturasDoStandee(imagem, cor, letra));
            };
            imagem.onerror = () => {}; // fica a letra
            imagem.src = img;
        }
        return () => {
            cancelado = true;
            if (imagem) { imagem.onload = null; imagem.onerror = null; }
        };
    }, [img, cor, letra]);

    // Descarta cada par de texturas quando ele sai da tela (trocado por outro, ou o token desmontou).
    useEffect(() => () => { descartar(texturas); criadas.current.delete(texturas); }, [texturas]);
    // Ao desmontar, também os pares que nunca chegaram à tela (no modo estrito do React o efeito roda duas vezes).
    useEffect(() => {
        const pares = criadas.current;
        return () => { pares.forEach(descartar); pares.clear(); };
    }, []);

    return texturas;
}
