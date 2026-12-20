// ==========================================
// 📸 FOTO DA TELA PARA A SEXTA-FEIRA (core/visaoSexta.js)
//
// - A página: html-to-image (carregado só na primeira foto) desenha o app como está, sem a gaveta da Sexta-Feira, em JPEG
//   de até 1280 px de largura. Fontes externas e imagens que o navegador não deixar copiar ficam de fora (não travam a foto).
// - O Mapa 3D: o canvas WebGL sai em branco numa foto da página, então o Tabuleiro3D registra um "capturador" que
//   desenha a cena de novo e devolve a imagem do próprio canvas.
// ==========================================
import { ficaForaDaFoto, escalaDaFoto, separarDataUrl } from '../core/visaoSexta';

const capturadores3D = new Set();

// O Tabuleiro3D se registra enquanto está montado: `fn()` devolve um dataURL da cena (ou null).
export function registrarCapturador3D(fn) {
    if (typeof fn !== 'function') return () => {};
    capturadores3D.add(fn);
    return () => capturadores3D.delete(fn);
}

// GIF transparente de 1 px no lugar de imagens que não dá para copiar (outro site sem CORS).
const IMAGEM_VAZIA = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const PRAZO_FOTO = 12000;

function comPrazo(promessa, ms) {
    return Promise.race([promessa, new Promise((_, rej) => setTimeout(() => rej(new Error('A foto da tela demorou demais.')), ms))]);
}

async function fotoDaPagina() {
    if (typeof document === 'undefined' || !document.body) return null;
    const { toJpeg } = await import('html-to-image');
    const largura = window.innerWidth || document.documentElement.clientWidth || 1280;
    const altura = window.innerHeight || document.documentElement.clientHeight || 720;
    const fundo = (typeof getComputedStyle === 'function' && getComputedStyle(document.body).backgroundColor) || '#05060a';
    const dataUrl = await comPrazo(toJpeg(document.body, {
        quality: 0.72,
        width: largura,
        height: altura,
        canvasWidth: Math.round(largura * escalaDaFoto(largura)),
        canvasHeight: Math.round(altura * escalaDaFoto(largura)),
        pixelRatio: 1,
        backgroundColor: fundo === 'rgba(0, 0, 0, 0)' ? '#05060a' : fundo,
        skipFonts: true,
        imagePlaceholder: IMAGEM_VAZIA,
        // Só o que está na tela (a página não costuma rolar: cada aba rola por dentro).
        style: { transform: `translate(${-(window.scrollX || 0)}px, ${-(window.scrollY || 0)}px)` },
        filter: (no) => !ficaForaDaFoto(no),
    }), PRAZO_FOTO);
    return separarDataUrl(dataUrl);
}

function fotosDo3D() {
    const fotos = [];
    capturadores3D.forEach((fn) => {
        try {
            const img = separarDataUrl(fn());
            if (img) fotos.push({ ...img, rotulo: 'cena do Mapa 3D' });
        } catch (e) { /* cena ainda montando */ }
    });
    return fotos.slice(0, 1);
}

// Tira as fotos. Devolve { imagens: [{ mimeType, data, rotulo }], erro? } — nunca lança.
export async function capturarTela() {
    const imagens = [];
    let erro = '';
    try {
        const pagina = await fotoDaPagina();
        if (pagina) imagens.push({ ...pagina, rotulo: 'tela do app' });
    } catch (e) {
        erro = e?.message || 'Não consegui tirar a foto da tela.';
    }
    imagens.push(...fotosDo3D());
    if (!imagens.length && !erro) erro = 'Não há nada na tela para fotografar.';
    return imagens.length ? { imagens } : { imagens: [], erro };
}
