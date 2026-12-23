// ==========================================
// 🎭 PERSONAS DA IA — lógica pura. A mesa tem a Sexta-Feira (todo mundo) e a BB (só o Mestre pode escolher).
//
// O Mestre/Co-Mestre escolhe no painel do chat com qual das duas fala; a escolha fica no navegador dele
// (localStorage `rpgPersonaIA`). Jogadores — e o Mestre em Modo Jogador — sempre falam com a Sexta-Feira.
// A persona muda a personalidade do prompt (core/sextaFeira.js > montarInstrucaoSistema), o nome no chat e a voz
// (services/falaSexta.js). Ferramentas, Registros, memória e permissões são os mesmos para as duas.
// ==========================================

export const PERSONA_PADRAO = 'sexta';
export const CHAVE_PERSONA_LOCAL = 'rpgPersonaIA';

export const PERSONAS = {
    sexta: {
        id: 'sexta',
        nome: 'Sexta-Feira',
        rotulo: 'SEXTA-FEIRA',
        icone: '💠',
        // Sem voz própria: usa a voz escolhida nas Configurações.
    },
    bb: {
        id: 'bb',
        nome: 'BB',
        rotulo: 'BB',
        icone: '🌸',
        // Voz própria; se a voz escolhida para a Sexta já for esta, usa a reserva (para as duas nunca soarem iguais).
        vozAzure: 'pt-BR-BrendaNeural',
        vozAzureReserva: 'pt-BR-ThalitaMultilingualNeural',
        vozNeural: 'Zephyr',
        vozNeuralReserva: 'Aoede',
    },
};
export const IDS_PERSONAS = Object.keys(PERSONAS);

export const normalizarPersona = (id) => (IDS_PERSONAS.includes(id) ? id : PERSONA_PADRAO);

// A que vale agora: a escolhida só conta para o Mestre (papel efetivo: em Modo Jogador volta a ser a Sexta-Feira).
export const personaAtiva = ({ isMestre = false, escolhida = PERSONA_PADRAO } = {}) => (isMestre ? normalizarPersona(escolhida) : PERSONA_PADRAO);

export const dadosDaPersona = (id) => PERSONAS[normalizarPersona(id)];

export function lerPersonaEscolhida(armazenamento = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    try { return normalizarPersona(armazenamento && armazenamento.getItem(CHAVE_PERSONA_LOCAL)); } catch (e) { return PERSONA_PADRAO; }
}

export function gravarPersonaEscolhida(id, armazenamento = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    const p = normalizarPersona(id);
    try { if (armazenamento) armazenamento.setItem(CHAVE_PERSONA_LOCAL, p); } catch (e) { /* sem localStorage: vale só nesta aba */ }
    return p;
}

// A voz que a persona usa: { azure, neural }. Sem voz própria, as escolhidas nas Configurações.
export function vozesDaPersona(id, { vozAzure = '', vozNeural = '' } = {}) {
    const p = dadosDaPersona(id);
    if (!p.vozAzure && !p.vozNeural) return { azure: vozAzure, neural: vozNeural };
    return {
        azure: p.vozAzure ? (p.vozAzure === vozAzure ? p.vozAzureReserva : p.vozAzure) : vozAzure,
        neural: p.vozNeural ? (p.vozNeural === vozNeural ? p.vozNeuralReserva : p.vozNeural) : vozNeural,
    };
}
