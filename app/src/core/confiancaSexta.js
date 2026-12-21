// ==========================================
// 🔐 CONFIANÇA DA SEXTA-FEIRA — lógica pura.
//
// Dois níveis:
//   - 'total' (o Mestre e o criador, Natsu — personagem Natsu E logado na conta "natsu", para ninguém virar o criador
//     só dando esse nome a um personagem): ela age. O Mestre aplica qualquer criação; o Natsu aplica direto o que é
//     da PRÓPRIA ficha (sem fila de aprovação). Com o "⚡ Protocolo total" ligado, as criações que a pessoa pode aplicar
//     são aplicadas sozinhas assim que a resposta chega — sempre com ↩️ Desfazer no cartão.
//   - 'restrita' (os outros jogadores): tudo vira cartão para o Mestre aprovar, e ela debocha mais e entrega menos.
// ==========================================
import { ehCriador } from './personalidadeSexta.js';

const sanitizar = (n) => String(n || '').replace(/[.#$[\]/]/g, '_').trim();

// Tipos que vão para a ficha de um personagem (o resto — Tier List, NPC — é coisa do Mestre).
export const TIPOS_DA_FICHA = ['poder', 'magia', 'item', 'combo', 'followup'];

// O criador de verdade: o personagem é o Natsu e a conta logada é a dele (o nick antes do @ do login).
export function ehCriadorLogado({ meuNome, nickLogin } = {}) {
    return ehCriador(meuNome) && ehCriador(nickLogin);
}

export function nivelDeConfianca({ meuNome, isMestre, nickLogin } = {}) {
    return isMestre || ehCriadorLogado({ meuNome, nickLogin }) ? 'total' : 'restrita';
}

// Quem fala pode aplicar este cartão sem passar pela aprovação do Mestre?
export function podeAplicarDireto(proposta, { meuNome, isMestre, nickLogin } = {}) {
    if (!proposta || typeof proposta !== 'object') return false;
    if (isMestre) return true;
    if (!ehCriadorLogado({ meuNome, nickLogin })) return false;
    // O criador sem ser Mestre: só a própria ficha (fichas de outros e coisas da mesa continuam com o Mestre).
    return TIPOS_DA_FICHA.includes(proposta.tipo) && sanitizar(proposta.alvo || meuNome) === sanitizar(meuNome);
}

// Cartões de uma resposta que o "⚡ Protocolo total" aplica sozinho: todos os novos que quem fala poderia aplicar à mão
// (criações, edições, Tier List e NPC do Mestre). As confirmações que já existem (Raça sem acesso, NPC com nome
// repetido) continuam aparecendo, e todo cartão aplicado tem ↩️ Desfazer.
export function propostasParaAutoAplicar(propostas, { meuNome, isMestre, nickLogin, protocoloTotal } = {}) {
    if (!protocoloTotal || nivelDeConfianca({ meuNome, isMestre, nickLogin }) !== 'total') return [];
    return (Array.isArray(propostas) ? propostas : [])
        .filter(p => p && p.id && (p.estado || 'nova') === 'nova' && podeAplicarDireto(p, { meuNome, isMestre, nickLogin }))
        .map(p => p.id);
}
