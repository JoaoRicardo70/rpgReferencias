// Id de um alvo-personagem ('pj:<nome>'). Módulo sem dependências, para quem core/alvoCombate.js usa não precisar importá-lo de volta.
export const PREFIXO_ALVO_PERSONAGEM = 'pj:';

export function idAlvoPersonagem(nome) {
    return `${PREFIXO_ALVO_PERSONAGEM}${nome}`;
}

export function ehAlvoPersonagem(id) {
    return typeof id === 'string' && id.startsWith(PREFIXO_ALVO_PERSONAGEM) && id.length > PREFIXO_ALVO_PERSONAGEM.length;
}

export function nomeAlvoPersonagem(id) {
    return ehAlvoPersonagem(id) ? id.slice(PREFIXO_ALVO_PERSONAGEM.length) : null;
}
