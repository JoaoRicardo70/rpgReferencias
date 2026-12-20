// ==========================================
// 🗣️ FALA EM PARTES — lógica pura.
//
// Para a Sexta-Feira soar como alguém numa call (e não como quem lê um texto inteiro no fim), ela começa a falar
// a primeira frase assim que ela chega pelo streaming, e vai falando frase a frase. Frases curtas também deixam a
// voz do navegador mais ágil (falas longas demoram a começar e o Chrome corta as de mais de ~15 s).
// ==========================================
import { markdownParaTextoFalado } from './markdownSexta.js';

// Velocidade padrão da voz (1 = a do navegador, que soa arrastada em português).
export const VELOCIDADE_PADRAO = 1.2;
const MAX_FRASE = 220; // caracteres: frase maior é quebrada numa vírgula/espaço

// Divide um texto JÁ PRONTO para falar em frases (pontuação final, ou quebra de linha).
export function dividirEmFrases(texto) {
    const limpo = String(texto || '').replace(/\s+/g, ' ').trim();
    if (!limpo) return [];
    const frases = limpo.split(/(?<=[.!?…])\s+/).map(f => f.trim()).filter(Boolean);
    const saida = [];
    frases.forEach((f) => {
        let resto = f;
        while (resto.length > MAX_FRASE) {
            let corte = resto.lastIndexOf(', ', MAX_FRASE);
            if (corte < MAX_FRASE / 3) corte = resto.lastIndexOf(' ', MAX_FRASE);
            if (corte < MAX_FRASE / 3) {
                // Sem vírgula nem espaço (ex.: um link enorme): corta seco, sem perder nenhum caractere.
                saida.push(resto.slice(0, MAX_FRASE));
                resto = resto.slice(MAX_FRASE).trim();
                continue;
            }
            saida.push(resto.slice(0, corte + (resto[corte] === ',' ? 1 : 0)).trim());
            resto = resto.slice(corte + 1).trim();
        }
        if (resto) saida.push(resto);
    });
    return saida;
}

// Fim da última frase completa no texto em markdown (posição logo depois da pontuação/quebra), ou 0.
// Um bloco de código aberto (```) para tudo: o que vem depois dele só é falado quando a resposta termina.
function fimDaUltimaFraseCompleta(texto) {
    const cerca = texto.indexOf('```');
    const ate = cerca >= 0 ? cerca : texto.length;
    let fim = 0;
    const re = /[.!?…]+["')\]*_]*(?=\s)|\n/g;
    let m;
    while ((m = re.exec(texto)) && m.index < ate) {
        const depois = m.index + m[0].length;
        if (depois <= ate) fim = depois;
    }
    return fim;
}

// Recebe o texto parcial do streaming e quanto dele já foi falado; devolve as frases novas para falar e o novo
// "consumido". Se o parcial recomeçou (nova rodada de ferramentas), recomeça do zero.
// O texto é comparado sem espaços no começo: o final do Gemini vem com trim() e o streaming às vezes começa com "\n".
export function frasesNovas(parcial, consumido = 0, falado = '') {
    const texto = String(parcial || '').trimStart();
    const recomecou = !!falado && !texto.startsWith(falado);
    const inicio = recomecou ? 0 : consumido;
    const fim = fimDaUltimaFraseCompleta(texto);
    if (fim <= inicio) return { frases: [], consumido: inicio, falado: texto.slice(0, inicio) };
    const trecho = texto.slice(inicio, fim);
    return { frases: dividirEmFrases(markdownParaTextoFalado(trecho)), consumido: fim, falado: texto.slice(0, fim) };
}

// O que falta falar quando a resposta final chega.
export function restoParaFalar(final, consumido = 0, falado = '') {
    const texto = String(final || '').trimStart();
    const inicio = falado && texto.startsWith(falado) ? consumido : 0;
    return dividirEmFrases(markdownParaTextoFalado(texto.slice(inicio)));
}
