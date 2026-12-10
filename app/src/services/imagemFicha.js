// ==========================================
// 🖼️ Imagem enviada pelo jogador para a própria ficha (avatar, Poder, Habilidade, Forma). O Firebase Storage está
// fechado por cobrança, então a imagem é reduzida no navegador e gravada como data URL dentro da ficha.
// O teto existe porque a mesa inteira baixa as fichas de todos.
// ==========================================
import { reduzirImagem } from './midia-sync';

export const LIMITE_IMAGEM_FICHA = 300000; // caracteres do data URL (~220 KB de imagem)
export const LIMITE_GIF_BYTES = 220000; // GIF não é reduzido (perderia a animação), então já precisa chegar pequeno

const lerComoDataUrl = (arquivo) => new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result || ''));
    leitor.onerror = () => reject(new Error('Não foi possível ler o arquivo.'));
    leitor.readAsDataURL(arquivo);
});

// Devolve o data URL pronto para gravar. Lança Error com uma mensagem que pode ser mostrada ao jogador.
export async function imagemParaFicha(arquivo) {
    if (!arquivo || !/^image\/(png|jpe?g|gif|webp)$/i.test(arquivo.type || '')) throw new Error('Escolha uma imagem PNG, JPG, GIF ou WEBP.');
    if (/gif$/i.test(arquivo.type)) {
        const grande = new Error('GIF muito grande: o máximo é 220 KB.');
        if (arquivo.size > LIMITE_GIF_BYTES) throw grande;
        const gif = await lerComoDataUrl(arquivo);
        // Acima do teto o backup e o Dar/Ensinar descartariam a imagem sem avisar.
        if (gif.length > LIMITE_IMAGEM_FICHA) throw grande;
        return gif;
    }
    for (const opcoes of [{ ladoMax: 640, qualidade: 0.82 }, { ladoMax: 480, qualidade: 0.7 }, { ladoMax: 320, qualidade: 0.6 }]) {
        const url = await lerComoDataUrl(await reduzirImagem(arquivo, opcoes));
        if (url.length <= LIMITE_IMAGEM_FICHA) return url;
    }
    throw new Error('Essa imagem é pesada demais. Tente uma menor.');
}
