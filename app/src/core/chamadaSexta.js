// ==========================================
// 📞 CHAMADA COM A SEXTA-FEIRA — lógica pura.
//
// A chamada é do app inteiro (services/chamadaSexta.js), não do chat que está na tela: continua quando a Sexta-Feira
// troca de aba, quando a gaveta abre/fecha ou quando a conversa passa da aba Oráculo para a gaveta.
// Aqui: o que derruba a chamada (só microfone bloqueado ou muito tempo sem ninguém falar), quantas falhas passageiras
// ela aguenta antes de desistir, o texto de status e o detector de "falou por cima" (interromper sem clicar).
// ==========================================

export const SILENCIO_PARA_DESLIGAR_MS = 3 * 60 * 1000; // ninguém falou por 3 min: a chamada cai sozinha
export const MAX_FALHAS_SEGUIDAS = 3;                    // falhas passageiras (rede, cota) seguidas antes de desligar
export const ESPERA_RECONEXAO_MS = 2500;                 // pausa antes de tentar ouvir de novo depois de uma falha
export const ESPERA_REABRIR_MS = 250;                    // respiro entre ela terminar de falar e o microfone abrir

// Erros do microfone que não adianta tentar de novo: sem permissão ou sem microfone.
const ERROS_DEFINITIVOS = new Set(['not-allowed', 'service-not-allowed', 'audio-capture', 'sem-microfone', 'sem-chave']);

export function erroDerrubaChamada(codigo) {
    return ERROS_DEFINITIVOS.has(String(codigo || ''));
}

// Nome do erro de getUserMedia → código do reconhecimento de voz (mesmas mensagens em core/vozSexta.js).
export function codigoDoErroDeMicrofone(nome) {
    if (nome === 'NotAllowedError' || nome === 'SecurityError') return 'not-allowed';
    if (nome === 'NotFoundError' || nome === 'OverconstrainedError') return 'audio-capture';
    return 'falha';
}

// Já ficou tempo demais sem ninguém falar? `ultimaVoz`: quando alguém (você ou ela) falou pela última vez.
export function silencioDemais(agora, ultimaVoz, limite = SILENCIO_PARA_DESLIGAR_MS) {
    return Number.isFinite(ultimaVoz) && agora - ultimaVoz >= limite;
}

// Texto curto do que está acontecendo na chamada (o mesmo no chat e no indicador flutuante).
export function statusDaChamada(e) {
    if (!e || !e.emChamada) return '';
    if (e.reconectando) return '📞 Reconectando...';
    if (e.transcrevendo) return '✍️ Entendendo o que você falou...';
    if (e.ouvindo) return e.parcial ? `🎤 ${e.parcial}` : '🎤 Pode falar...';
    if (e.falando) return '🗣️ A Sexta-Feira está falando — fale ou toque 🔇 para interromper';
    if (e.enviando) return '🧠 Ela está pensando...';
    return '📞 Em chamada';
}

// 🗣️ Interromper falando por cima: o nível do microfone (RMS 0–1) precisa ficar acima do limiar por um tempo seguido
// (um "hum" curto ou um barulho não cortam a fala dela). Mesmo formato de core/ditadoVoz.js (avancarDetector).
export const NIVEL_PARA_INTERROMPER = 0.06;
export const TEMPO_PARA_INTERROMPER_MS = 350;

export function avancarInterrupcao(estado, nivel, ms, cfg = {}) {
    const limiar = cfg.nivel ?? NIVEL_PARA_INTERROMPER;
    const tempo = cfg.tempo ?? TEMPO_PARA_INTERROMPER_MS;
    const e = { desde: null, interromper: false, ...(estado || {}) };
    if (e.interromper) return e;
    if (nivel >= limiar) {
        if (e.desde === null) e.desde = ms;
        if (ms - e.desde >= tempo) e.interromper = true;
    } else {
        e.desde = null;
    }
    return e;
}
