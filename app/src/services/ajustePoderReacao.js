// ==========================================
// ⚡ AJUSTAR PODER (aplicação) — o lado de QUEM ATACA: o Dano num alvo que está ajustando o Poder fica em espera
// (core/ajustePoderReacao.js). Sem limite de tempo; o Mestre pode liberar (isso cancela o ajuste do alvo).
// ==========================================
import { motivoEsperaAjuste } from '../core/ajustePoderReacao';
import { ehAlvoPersonagem, resolverAlvoCombate } from '../core/alvoCombate';
import { salvarCamposPersonagem } from './firebase-sync';

// → true se o Dano pode ser aplicado neste alvo (alvo montado por core/alvoCombate.js). Jogador: avisa e para.
// Mestre: pergunta se quer liberar mesmo assim (cancela o ajuste do alvo e segue).
export function podeAplicarDanoNoAlvo(alvo, { souMestre = false } = {}) {
    if (!alvo || !alvo.isPersonagem) return true;
    const motivo = motivoEsperaAjuste(alvo.ficha, alvo.nome);
    if (!motivo) return true;
    if (!souMestre) {
        alert(`⚡ ${motivo}\nPeça para ele confirmar (ou cancelar) o ajuste e role o Dano de novo.`);
        return false;
    }
    if (!window.confirm(`⚡ ${motivo}\n\nComo Mestre, liberar mesmo assim? (o ajuste dele é cancelado e o Dano é aplicado com o Poder de agora)`)) return false;
    // A ficha do alvo só ganha a gravação: a cópia local não é alterada de propósito.
    salvarCamposPersonagem(alvo.nome, { 'combate/ajustePoderReacao': null });
    return true;
}

// Golpe em área: confere cada alvo-personagem ATINGIDO (item do feed com alvoId). → true se todos estão liberados.
export function podeAplicarDanoEmArea(alvosArea, { personagens, meuNome, divisorPoderMesa, souMestre = false } = {}) {
    for (const h of (Array.isArray(alvosArea) ? alvosArea : [])) {
        if (!h || !h.acertou || !ehAlvoPersonagem(h.alvoId)) continue;
        const alvo = resolverAlvoCombate(h.alvoId, { personagens, meuNome, divisorPoderMesa });
        if (!podeAplicarDanoNoAlvo(alvo, { souMestre })) return false;
    }
    return true;
}
