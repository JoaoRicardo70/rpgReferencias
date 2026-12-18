// ==========================================
// ✨ A Sexta-Feira (Gemini) olha a imagem da cena e sugere os obstáculos. Regras puras em core/obstaculos.js.
// ==========================================
import { lerImagensComIA } from './lerImagemIA';
import { separarDataUrl, LIMITE_BYTES_ENVIO, bytesDoBase64 } from '../core/imagemIA';
import { PROMPT_DETECTAR_OBSTACULOS, marcasDaRespostaIA } from '../core/obstaculos';

const LADO = 1024;

// A imagem da cena vira um quadrado (é assim que ela aparece na grade, então as posições batem com as casas).
export function imagemDaCenaParaIA(url) {
    return new Promise((resolve, reject) => {
        const erro = () => reject(new Error('Não consegui abrir a imagem desta cena. Se ela é um link de outro site, envie o arquivo em "Editar Cenário".'));
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                canvas.width = LADO;
                canvas.height = LADO;
                canvas.getContext('2d').drawImage(img, 0, 0, LADO, LADO);
                for (const qualidade of [0.85, 0.7, 0.55]) {
                    const partes = separarDataUrl(canvas.toDataURL('image/jpeg', qualidade));
                    if (partes && bytesDoBase64(partes.data) <= LIMITE_BYTES_ENVIO) { resolve({ nome: 'mapa', ...partes }); return; }
                }
                erro();
            } catch (e) { erro(); }
        };
        img.onerror = erro;
        img.src = url;
    });
}

export async function sugerirObstaculos({ url, chave, modelo, prepararImagem = imagemDaCenaParaIA, lado }) {
    const imagem = await prepararImagem(url);
    const texto = await lerImagensComIA({ chave, modelo, prompt: PROMPT_DETECTAR_OBSTACULOS, imagens: [imagem] });
    return marcasDaRespostaIA(texto, lado);
}
