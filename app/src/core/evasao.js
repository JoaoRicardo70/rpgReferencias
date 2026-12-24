// ==========================================
// 🌀 EVASÃO — lógica pura. Efeito `evasao` (propriedade BASE; o valor é a % do dano que some, 1 a 100): num golpe em ÁREA, quem
// escolheu Esquiva e mesmo assim foi atingido sofre só o resto do dano (50 = metade). Quem consegue esquivar já não sofria nada.
// Não vale com Bloqueio, em golpe que acerta automaticamente (não há do que esquivar) nem para quem está imobilizado/incapacitado.
// A % é decidida ao resolver o Acerto (services/escolhaDefesa.js) e viaja no item do alvo no Feed: `alvosArea[i].evasao`.
// ==========================================
import { valoresDeEfeitos, montarContextoDeCombate } from './efeitosCondicionais.js';
import { modificadoresDeEstados } from './condicoes.js';

const limitar = (v) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(100, n) : 0; };

// Imobilizado ou incapacitado: a Evasiva está zerada, então não há como se esquivar (nem jogar o golpe em outro, core/redirecionar.js).
export const semComoEsquivar = (ficha) => modificadoresDeEstados(ficha).evasivaMult === 0;

// A maior % entre os efeitos em vigor (não somam). 0 = sem Evasão.
export function evasaoDaFicha(ficha) {
    if (!ficha || typeof ficha !== 'object' || semComoEsquivar(ficha)) return 0;
    return Math.max(0, ...valoresDeEfeitos(ficha, 'evasao', { contexto: montarContextoDeCombate(ficha) }).map(limitar));
}

export function danoComEvasao(dano, evasao) {
    const n = Math.max(0, Number(dano) || 0);
    const pct = limitar(evasao);
    return pct > 0 ? Math.floor(n * (1 - pct / 100)) : n;
}

export const textoDaEvasao = (nome, evasao) => `Evasão: ${nome} escapou de ${limitar(evasao)}% do dano`;

// A frase de quem escapou de parte do dano (`item` do alvo no Feed): por Evasão ou por ter bloqueado (core/bloqueioParcial.js).
export const textoDaParte = (nome, item) => (item && item.bloqueado ? `Bloqueio: ${nome} segurou ${limitar(item.evasao)}% do golpe` : textoDaEvasao(nome, item && item.evasao));

// O item do alvo no Acerto que deu este Dano (null = não achado). O Dano no Feed aponta o Acerto dele (golpeAcertoTs).
export function itemDoAlvoNoFeed(feed, golpe, nome) {
    if (!golpe || !golpe.golpeAcertoTs || !nome) return null;
    const chave = (n) => String(n || '').trim().toLowerCase();
    const acerto = (Array.isArray(feed) ? feed : []).find(f => f && f.tipo === 'acerto' && f.ts === golpe.golpeAcertoTs && f.nome === golpe.nome);
    return (acerto && Array.isArray(acerto.alvosArea) && acerto.alvosArea.find(a => a && a.acertou && chave(a.nome) === chave(nome))) || null;
}

// Quem recebe pela aba Defesa: a % que o Acerto deste golpe deu a `nome` (0 = nenhuma).
export function evasaoNoFeed(feed, golpe, nome) {
    const item = itemDoAlvoNoFeed(feed, golpe, nome);
    return item ? limitar(item.evasao) : 0;
}
