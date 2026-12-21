// ==========================================
// 🎙️ VOZ NEURAL DA SEXTA-FEIRA — lógica pura.
//
// Em vez da voz robótica do navegador, a Sexta-Feira fala com a voz do Gemini (TTS da Interactions API), usando a
// mesma chave que o Mestre cadastrou. Cada frase (ou um grupo pequeno de frases) vira um pedido; o áudio volta em WAV
// (24 kHz, mono, 16 bits) e toca em ordem. Se der erro (sem chave, cota, rede), a fala cai na voz do navegador.
// O tocador mora em services/falaSexta.js; aqui só montar o pedido, ler a resposta e decodificar o áudio.
// ==========================================

export const URL_VOZ_NEURAL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
export const MODELO_VOZ_NEURAL = 'gemini-3.8-flash-tts';
export const VOZ_NEURAL_PADRAO = 'Leda';

// Vozes prontas do Gemini que combinam com ela (todas falam português).
export const VOZES_NEURAIS = [
    { id: 'Leda', rotulo: 'Leda — jovem' },
    { id: 'Aoede', rotulo: 'Aoede — leve' },
    { id: 'Zephyr', rotulo: 'Zephyr — viva' },
    { id: 'Kore', rotulo: 'Kore — firme' },
    { id: 'Despina', rotulo: 'Despina — suave' },
    { id: 'Achernar', rotulo: 'Achernar — macia' },
    { id: 'Sulafat', rotulo: 'Sulafat — calorosa' },
    { id: 'Vindemiatrix', rotulo: 'Vindemiatrix — gentil' },
];
export const IDS_VOZES_NEURAIS = VOZES_NEURAIS.map(v => v.id);

const MAX_TEXTO_PEDIDO = 420; // caracteres por pedido: frases juntas até aqui (menos pedidos, sem atrasar a primeira)
export const TAXA_PADRAO = 24000;

// Jeito de falar mandado como "estilo" (não é lido em voz alta). A velocidade das Configurações vira o ritmo.
export function estiloDaVoz(velocidade = 1.2) {
    const v = Number(velocidade) || 1;
    const ritmo = v < 0.95 ? 'ritmo calmo' : v < 1.15 ? 'ritmo natural de conversa' : v < 1.45 ? 'ritmo ágil, sem arrastar' : 'ritmo bem rápido';
    return `Português do Brasil. Voz feminina jovem, natural e fluida, como alguém numa call no Discord: confiante, um pouco sarcástica, nunca robótica. ${ritmo[0].toUpperCase()}${ritmo.slice(1)}.`;
}

// Corpo do pedido à Interactions API (uma fala, uma voz).
export function montarPedidoVoz({ texto, voz = VOZ_NEURAL_PADRAO, estilo = '', modelo = MODELO_VOZ_NEURAL } = {}) {
    const parte = { type: 'text', text: String(texto || '') };
    if (estilo) parte.annotations = [{ type: 'speech_metadata', style: String(estilo) }];
    return {
        model: modelo || MODELO_VOZ_NEURAL,
        input: [{ type: 'user_input', content: [parte] }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice: IDS_VOZES_NEURAIS.includes(voz) ? voz : VOZ_NEURAL_PADRAO }] },
    };
}

// O áudio (base64) da resposta: o último item de áudio do passo "model_output" (ou de qualquer passo, se vier sem tipo).
export function extrairAudio(resposta) {
    const passos = Array.isArray(resposta?.steps) ? resposta.steps : [];
    const ordem = [...passos.filter(p => p && p.type === 'model_output'), ...passos.filter(p => p && p.type !== 'model_output')];
    for (const passo of ordem) {
        const audios = (Array.isArray(passo?.content) ? passo.content : []).filter(c => c && c.type === 'audio' && typeof c.data === 'string' && c.data);
        if (audios.length) {
            const a = audios[audios.length - 1];
            return { data: a.data, mimeType: a.mime_type || a.mimeType || '' };
        }
    }
    return null;
}

// Junta frases curtas num pedido só (até MAX_TEXTO_PEDIDO), mantendo a ordem. A primeira vai sozinha: a fala começa logo.
export function agruparFrases(frases, { primeiraSozinha = true, max = MAX_TEXTO_PEDIDO } = {}) {
    const lista = (Array.isArray(frases) ? frases : []).map(f => String(f || '').trim()).filter(Boolean);
    const grupos = [];
    lista.forEach((f, i) => {
        const ultimo = grupos[grupos.length - 1];
        const podeJuntar = ultimo !== undefined && !(primeiraSozinha && i === 1) && (ultimo.length + 1 + f.length) <= max;
        if (podeJuntar) grupos[grupos.length - 1] = `${ultimo} ${f}`;
        else grupos.push(f);
    });
    return grupos;
}

// base64 → bytes (sem depender de Buffer: roda no navegador e no teste).
export function base64ParaBytes(b64) {
    const limpo = String(b64 || '').replace(/\s+/g, '');
    if (typeof atob === 'function') {
        const bin = atob(limpo);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes;
    }
    return new Uint8Array(0);
}

export const ehWav = (bytes) => !!bytes && bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 // "RIFF"
    && bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45; // "WAVE"

// Taxa de amostragem pedida no mimeType ("audio/l16;rate=24000"), senão a padrão.
export function taxaDoMime(mime) {
    const m = /rate=(\d+)/i.exec(String(mime || ''));
    const n = m ? Number(m[1]) : NaN;
    return Number.isFinite(n) && n >= 8000 && n <= 96000 ? n : TAXA_PADRAO;
}

// PCM 16 bits little-endian (mono) → amostras de -1 a 1. Ignora um byte sobrando no fim.
export function pcmParaAmostras(bytes) {
    const n = Math.floor((bytes?.length || 0) / 2);
    const saida = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        let v = bytes[2 * i] | (bytes[2 * i + 1] << 8);
        if (v >= 0x8000) v -= 0x10000;
        saida[i] = v / 0x8000;
    }
    return saida;
}

// Lê um WAV PCM 16 bits mono/estéreo (só o que o TTS devolve): { taxa, amostras } ou null se não der.
export function lerWav(bytes) {
    if (!ehWav(bytes)) return null;
    const ler16 = (o) => bytes[o] | (bytes[o + 1] << 8);
    const ler32 = (o) => (bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16) | (bytes[o + 3] << 24)) >>> 0;
    let pos = 12;
    let taxa = TAXA_PADRAO;
    let canais = 1;
    let bits = 16;
    while (pos + 8 <= bytes.length) {
        const id = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
        const tam = ler32(pos + 4);
        const corpo = pos + 8;
        if (id === 'fmt ' && corpo + 16 <= bytes.length) {
            canais = ler16(corpo + 2) || 1;
            taxa = ler32(corpo + 4) || TAXA_PADRAO;
            bits = ler16(corpo + 14) || 16;
        } else if (id === 'data') {
            if (bits !== 16) return null;
            // Alguns WAVs de streaming vêm com tamanho 0 ou "infinito" no cabeçalho: vale até o fim do arquivo.
            const fim = tam > 0 && corpo + tam <= bytes.length ? corpo + tam : bytes.length;
            const todas = pcmParaAmostras(bytes.subarray(corpo, fim));
            if (canais <= 1) return { taxa, amostras: todas };
            const mono = new Float32Array(Math.floor(todas.length / canais));
            for (let i = 0; i < mono.length; i++) mono[i] = todas[i * canais];
            return { taxa, amostras: mono };
        }
        pos = corpo + tam + (tam % 2);
    }
    return null;
}

// Bytes da resposta → { taxa, amostras }: WAV com cabeçalho, ou PCM cru (audio/l16).
export function decodificarAudio(bytes, mime = '') {
    if (!bytes || !bytes.length) return null;
    if (ehWav(bytes)) return lerWav(bytes);
    return { taxa: taxaDoMime(mime), amostras: pcmParaAmostras(bytes) };
}

// Erros em que vale desistir da voz neural por um tempo (e falar com a do navegador): chave/permissão, cota, modelo.
// A cota DIÁRIA do plano grátis (poucas falas por dia) só volta no dia seguinte: descansa 1 h em vez de insistir a cada minuto.
export function pausaDepoisDoErro(status, mensagem = '') {
    if (status === 429 && /per ?day|daily|PerDay|por dia/i.test(String(mensagem || ''))) return 60 * 60000;
    if (status === 429) return 60000;           // cota: tenta de novo em 1 min
    if (status === 401 || status === 403) return 10 * 60000; // chave sem acesso ao TTS
    if (status === 404 || status === 400) return 10 * 60000; // modelo ou pedido recusado
    return 15000;                                // rede/servidor: logo tenta de novo
}
