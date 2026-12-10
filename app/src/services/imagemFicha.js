// ==========================================
// 🖼️ Imagens enviadas para a ficha (avatar, Poder, Habilidade, Forma) e para o fundo das cenas do Mapa. O Firebase Storage
// está fechado por cobrança, então a imagem é reduzida no navegador e gravada como data URL no banco.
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

// Erro cuja mensagem pode ser mostrada ao jogador (`paraJogador`).
const recusa = (mensagem) => Object.assign(new Error(mensagem), { paraJogador: true });

async function reduzirAte(arquivo, { limite, limiteGif, tentativas }) {
    if (!arquivo || !/^image\/(png|jpe?g|gif|webp)$/i.test(arquivo.type || '')) throw recusa('Escolha uma imagem PNG, JPG, GIF ou WEBP.');
    if (/gif$/i.test(arquivo.type)) {
        const grande = recusa(`GIF muito grande: o máximo é ${Math.round(limiteGif / 1000)} KB.`);
        if (arquivo.size > limiteGif) throw grande;
        const gif = await lerComoDataUrl(arquivo);
        if (gif.length > limite) throw grande;
        return gif;
    }
    for (const opcoes of tentativas) {
        const url = await lerComoDataUrl(await reduzirImagem(arquivo, opcoes));
        if (url.length <= limite) return url;
    }
    throw recusa('Essa imagem é pesada demais. Tente uma menor.');
}

// Devolve o data URL pronto para gravar na ficha. Acima do teto o backup e o Dar/Ensinar descartariam a imagem sem avisar.
export function imagemParaFicha(arquivo) {
    return reduzirAte(arquivo, {
        limite: LIMITE_IMAGEM_FICHA, limiteGif: LIMITE_GIF_BYTES,
        tentativas: [{ ladoMax: 640, qualidade: 0.82 }, { ladoMax: 480, qualidade: 0.7 }, { ladoMax: 320, qualidade: 0.6 }]
    });
}

// 🗺️ Imagem de fundo de uma cena do Mapa: pode ser maior (é vista em tela cheia e com zoom), mas continua com teto, porque
// fica dentro do cenário que a mesa inteira baixa.
export const LIMITE_IMAGEM_CENARIO = 700000; // caracteres do data URL (~520 KB de imagem)
export function imagemParaCenario(arquivo) {
    return reduzirAte(arquivo, {
        limite: LIMITE_IMAGEM_CENARIO, limiteGif: 500000,
        tentativas: [{ ladoMax: 1600, qualidade: 0.82 }, { ladoMax: 1600, qualidade: 0.65 }, { ladoMax: 1200, qualidade: 0.65 }, { ladoMax: 900, qualidade: 0.6 }]
    });
}
