// ==========================================
// ✏️ MUDAR O VALOR DE UM EFEITO JÁ REGISTRADO — lógica pura.
//   Corrigir um número não pede apagar e criar o buff de novo: nome, atributo, propriedade, condição, escopo, escalas e marcas
//   continuam como estavam; só o valor muda (components/shared/ValorDoEfeito.jsx).
// ==========================================
import { ATRIBUTO_DANO_DADOS, normalizarValorDanoDados } from './danoDados.js';

const minusculo = (v) => String(v ?? '').trim().toLowerCase();

// "2,5" digitado à brasileira vira "2.5" (parseFloat leria só o 2). Qualquer outro texto volta como veio.
export const comPontoDecimal = (v) => (typeof v === 'string' && /^\s*[+-]?\d*,\d+\s*$/.test(v) ? v.trim().replace(',', '.') : v);

// Por que este número não serve para o efeito ('' = serve). As mesmas travas de quando ele é criado.
function motivoDoValorInvalido(efeito, n) {
    const temEscala = !!(efeito.escalaContador || efeito.escalaAliados || efeito.escalaMovimento);
    switch (minusculo(efeito.atributo)) {
        case 'elemento_no_corpo': return n >= 1 ? '' : 'Elemento no corpo: use 1 (elemento normal) ou 2 (versão Verdadeira).';
        case 'dominio_elemental': return n >= 1 || temEscala ? '' : 'Domínio elemental: use de 1 a 10.';
        case 'reducao_dano_fixa': return n > 0 ? '' : 'Redução fixa: use um valor maior que 0.';
        default: return efeito.valeParaInimigos === true && !(n < 0) ? 'Penalidade para inimigos precisa de um valor negativo.' : '';
    }
}

// { efeito } com o valor novo (cópia; o original não muda) ou { erro }. O tipo do valor guardado (texto ou número) é mantido.
export function editarValorDoEfeito(efeito, digitado) {
    if (!efeito || typeof efeito !== 'object') return { erro: 'Efeito inválido.' };
    const texto = String(digitado ?? '').trim();
    if (minusculo(efeito.atributo) === ATRIBUTO_DANO_DADOS) {
        const dado = normalizarValorDanoDados(texto);
        return dado ? { efeito: { ...efeito, valor: dado } } : { erro: 'Dado de dano inválido: escreva no formato NdM, por exemplo 20d6.' };
    }
    const limpo = String(comPontoDecimal(texto));
    const n = limpo === '' ? NaN : Number(limpo);
    if (!Number.isFinite(n)) return { erro: 'Escreva um número, por exemplo 10 ou 2,5.' };
    const motivo = motivoDoValorInvalido(efeito, n);
    if (motivo) return { erro: motivo };
    return { efeito: { ...efeito, valor: typeof efeito.valor === 'number' ? n : String(n) } };
}

// A lista com o efeito da posição trocado (nova lista).
export const trocarEfeito = (lista, indice, efeito) => (Array.isArray(lista) ? lista : []).map((e, i) => (i === indice ? efeito : e));
