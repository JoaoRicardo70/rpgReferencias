// 🧪 Ajuda dos testes: a Ficha navega pelo Sumário (as páginas) e pelas abas de capítulos (Classificação e
// Relicário), em qualquer estilo. Não é arquivo de teste: só funções usadas por eles.
import { fireEvent } from '@testing-library/react';

const itensDoSumario = () => Array.from(document.querySelectorAll('.grim-sumario-ficha-item'));

// Número (1..8) da página aberta, pelo item do Sumário marcado com aria-current.
export function paginaAtualDaFicha() {
    const i = itensDoSumario().findIndex(b => b.getAttribute('aria-current') === 'page');
    return i + 1;
}

export function irParaPagina(numero) {
    const item = itensDoSumario()[numero - 1];
    if (!item) throw new Error(`Sumário sem a página ${numero}`);
    fireEvent.click(item);
}

// Avança uma página (como o antigo "Próxima"); na última fica nela.
export function proximaPagina() {
    const total = itensDoSumario().length;
    irParaPagina(Math.min(total, paginaAtualDaFicha() + 1));
}

export function paginaAnterior() {
    irParaPagina(Math.max(1, paginaAtualDaFicha() - 1));
}

// Abre o capítulo (id de CAPITULOS / capitulos) pela aba dele.
// No Relicário, um capítulo de outra parte (Arma Espiritual, Fantasma Nobre, Arsenal & Suprimentos) abre a parte antes.
export function irParaCapitulo(id, raiz = document) {
    let aba = raiz.querySelector(`[data-capitulo="${id}"]`);
    if (!aba) {
        const parte = raiz.querySelector(`[data-parte-capitulos~="${id}"]`);
        if (parte) {
            fireEvent.click(parte);
            aba = raiz.querySelector(`[data-capitulo="${id}"]`);
            if (!aba) return; // parte de um capítulo só (Fantasma Nobre): abrir a parte já basta
        }
    }
    if (!aba) throw new Error(`Sem a aba do capítulo "${id}"`);
    fireEvent.click(aba);
}

// Partes visíveis do Relicário (ids).
export function partesVisiveis(raiz = document) {
    return Array.from(raiz.querySelectorAll('[data-parte]')).map(b => b.dataset.parte);
}

// Rótulos das abas de capítulos visíveis (no lugar das <option> do antigo seletor).
export function capitulosVisiveis(raiz = document) {
    return Array.from(raiz.querySelectorAll('[data-capitulo]')).map(b => b.textContent.trim());
}


// Marcadores & Adaptação só existe para quem tem o Acumulativo (ou algo dele em uso): dá à ficha de teste um Poder (selado) com essa
// Vertente, que o Mestre vê. Muta e devolve a MESMA ficha (os testes comparam pelo objeto).
export function comCapituloAcumulativo(ficha) {
    if (!ficha || typeof ficha !== 'object') return ficha;
    if (!ficha.hierarquia || typeof ficha.hierarquia !== 'object') ficha.hierarquia = {};
    if (!ficha.hierarquia.poderVertente) ficha.hierarquia.poderVertente = 'Acumulativo';
    return ficha;
}
