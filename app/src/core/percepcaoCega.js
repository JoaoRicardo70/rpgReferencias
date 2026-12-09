// ==========================================
// 🕶️ O MAPA DO PERSONAGEM CEGO — regras puras. Quem está Cego (ou Cego/Surdo) vê o Mapa escuro. O que ainda percebe:
//   0 = nada (só sabe onde ele mesmo está) · 1 = vultos (onde há alguém, sem saber quem) · 2 = distingue quem é quem.
// Vem do efeito `perceber_sem_visao` (valor 1 = vultos, 2 ou mais = distingue) de Poderes, Formas, Passivas, Itens e buffs
// ATIVOS, ou do ajuste do Mestre (`cenario.percepcaoCegos[nome]`), que vale por cima. O Mestre nunca é afetado.
// ==========================================
import { estadosEfetivos } from './condicoes.js';
import { valoresDeEfeitos, montarContextoDeCombate } from './efeitosCondicionais.js';

export const ATRIBUTO_PERCEBER_SEM_VISAO = 'perceber_sem_visao';
export const PERCEPCAO_NADA = 0;
export const PERCEPCAO_VULTOS = 1;
export const PERCEPCAO_DISTINGUE = 2;
// Ajustes que o Mestre pode escolher ('' = automático, pelos efeitos).
export const AJUSTES_PERCEPCAO = [
    { id: '', rotulo: 'Automática (pelos efeitos)' },
    { id: 'nada', rotulo: 'Não percebe nada' },
    { id: 'vultos', rotulo: 'Só vultos' },
    { id: 'distingue', rotulo: 'Distingue quem é' }
];
const NIVEL_DO_AJUSTE = { nada: PERCEPCAO_NADA, vultos: PERCEPCAO_VULTOS, distingue: PERCEPCAO_DISTINGUE };

export const estaCego = (ficha) => !!ficha && estadosEfetivos(ficha).cego;

// Nível que os efeitos ativos da ficha dão (sem olhar o ajuste do Mestre).
export function percepcaoPelosEfeitos(ficha, nome = '') {
    if (!ficha) return PERCEPCAO_NADA;
    const valores = valoresDeEfeitos(ficha, ATRIBUTO_PERCEBER_SEM_VISAO, { contexto: montarContextoDeCombate(ficha, null, nome) });
    const maior = valores.reduce((m, v) => Math.max(m, v), 0);
    if (maior >= PERCEPCAO_DISTINGUE) return PERCEPCAO_DISTINGUE;
    return maior > 0 ? PERCEPCAO_VULTOS : PERCEPCAO_NADA;
}

// null = enxerga normalmente; 0, 1 ou 2 = está cego e percebe até esse nível.
export function percepcaoDoCego(ficha, nome = '', ajusteMestre = '') {
    if (!estaCego(ficha)) return null;
    if (Object.prototype.hasOwnProperty.call(NIVEL_DO_AJUSTE, ajusteMestre)) return NIVEL_DO_AJUSTE[ajusteMestre];
    return percepcaoPelosEfeitos(ficha, nome);
}

// Sem distinguir quem é quem, os nomes dos outros viram "vulto" nos textos que aparecem na tela do cego.
export function ocultarNomes(texto, nomes, meuNome = '', rotulo = 'vulto') {
    let saida = String(texto ?? '');
    const outros = [...(nomes || [])].filter(n => n && n !== meuNome).sort((a, b) => b.length - a.length);
    outros.forEach((n) => {
        const seguro = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        saida = saida.replace(new RegExp(`(?<![\\p{L}\\p{N}])${seguro}(?![\\p{L}\\p{N}])`, 'giu'), rotulo);
    });
    return saida;
}

export function textoDaPercepcao(nivel) {
    if (nivel === PERCEPCAO_NADA) return '🕶️ Você está Cego: não enxerga nada à sua volta.';
    if (nivel === PERCEPCAO_VULTOS) return '🕶️ Você está Cego: percebe vultos, sem saber quem são.';
    if (nivel === PERCEPCAO_DISTINGUE) return '🕶️ Você está Cego: não enxerga, mas percebe quem está onde.';
    return '';
}
