// ==========================================
// 🎤 DITADO PELO GEMINI — lógica pura.
//
// O reconhecimento de voz do navegador (SpeechRecognition) usa um serviço do Google que só existe no Chrome/Edge:
// no app desktop (Electron) ele sempre falha com "network". Nesse caso a Sexta-Feira grava a fala ela mesma
// (services/ditadoGemini.js), monta um WAV curto aqui e pede a transcrição ao Gemini com a chave da mesa.
// Aqui ficam: escolha do modo, o WAV (PCM 16 bits mono), a reamostragem e o detector de "parou de falar".
// ==========================================

export const TAXA_DITADO = 16000; // Hz: bom para fala e deixa o áudio pequeno (≈32 KB/s)
export const MAX_SEGUNDOS_DITADO = 30;
export const SILENCIO_PARA_PARAR = 1000; // ms de silêncio depois de falar → envia
export const ESPERA_SEM_FALA = 8000; // ms sem ouvir nada → desiste ("não ouvi nada")
export const NIVEL_DE_FALA = 0.02; // RMS (0–1) acima disto conta como voz
export const CHAVE_DITADO_GEMINI = 'rpgDitadoGemini'; // '1' = o reconhecimento do navegador já falhou aqui

export const INSTRUCAO_TRANSCRICAO = 'Transcreva exatamente o que foi falado neste áudio, em português do Brasil. Devolva só o texto falado, sem aspas, comentários ou explicações. Se não houver fala, devolva vazio.';

// App desktop (Electron): o reconhecimento do navegador não funciona lá.
export function ehAppDesktop(userAgent) {
    return /electron/i.test(String(userAgent || ''));
}

// 'navegador' (SpeechRecognition), 'gemini' (grava e transcreve) ou null (sem como ouvir).
// naChamadaDaMesa: a pessoa está na chamada de voz da mesa. O reconhecimento do navegador toma o microfone para si (no celular
// a chamada da mesa fica muda enquanto a Sexta escuta); a gravação pelo Gemini reaproveita o microfone da chamada sem tirá-lo.
export function modoDoDitado({ temReconhecimento, temGravacao, iaConfigurada, desktop, falhouAntes, naChamadaDaMesa = false }) {
    const podeGemini = !!(temGravacao && iaConfigurada);
    if (naChamadaDaMesa && podeGemini) return 'gemini';
    if (temReconhecimento && !desktop && !falhouAntes) return 'navegador';
    if (podeGemini) return 'gemini';
    return temReconhecimento ? 'navegador' : null;
}

export function ditadoGeminiLembrado() {
    try { return sessionStorage.getItem(CHAVE_DITADO_GEMINI) === '1'; } catch (e) { return false; }
}
export function lembrarDitadoGemini() {
    try { sessionStorage.setItem(CHAVE_DITADO_GEMINI, '1'); } catch (e) { /* sem sessionStorage */ }
}

// Volume (RMS, 0–1) de um trecho de áudio.
export function nivelDoTrecho(amostras) {
    const n = amostras ? amostras.length : 0;
    if (!n) return 0;
    let soma = 0;
    for (let i = 0; i < n; i++) soma += amostras[i] * amostras[i];
    return Math.sqrt(soma / n);
}

// Detector de "parou de falar": recebe o estado anterior, o nível do trecho e o tempo (ms desde o começo).
// Devolve o novo estado; `parar` diz por quê: 'silencio' (falou e calou), 'sem-fala' ou 'limite'.
export function avancarDetector(estado, nivel, ms, cfg = {}) {
    const silencioParaParar = cfg.silencioParaParar ?? SILENCIO_PARA_PARAR;
    const esperaSemFala = cfg.esperaSemFala ?? ESPERA_SEM_FALA;
    const limite = (cfg.maxSegundos ?? MAX_SEGUNDOS_DITADO) * 1000;
    const limiar = cfg.nivelDeFala ?? NIVEL_DE_FALA;
    const e = { falou: false, ultimaFala: 0, parar: null, ...(estado || {}) };
    if (e.parar) return e;
    if (nivel >= limiar) { e.falou = true; e.ultimaFala = ms; }
    if (ms >= limite) e.parar = 'limite';
    else if (e.falou && ms - e.ultimaFala >= silencioParaParar) e.parar = 'silencio';
    else if (!e.falou && ms >= esperaSemFala) e.parar = 'sem-fala';
    return e;
}

// Junta os trechos gravados num só Float32Array.
export function juntarTrechos(trechos) {
    const lista = Array.isArray(trechos) ? trechos : [];
    const total = lista.reduce((s, t) => s + (t ? t.length : 0), 0);
    const saida = new Float32Array(total);
    let pos = 0;
    lista.forEach((t) => { if (t) { saida.set(t, pos); pos += t.length; } });
    return saida;
}

// Reamostragem linear (ex.: 48000 → 16000 Hz). Suficiente para voz.
export function reamostrar(amostras, de, para = TAXA_DITADO) {
    if (!amostras || !amostras.length || !(de > 0) || !(para > 0) || de === para) return amostras || new Float32Array(0);
    const razao = de / para;
    const tamanho = Math.max(1, Math.floor(amostras.length / razao));
    const saida = new Float32Array(tamanho);
    for (let i = 0; i < tamanho; i++) {
        const pos = i * razao;
        const i0 = Math.floor(pos);
        const i1 = Math.min(amostras.length - 1, i0 + 1);
        const f = pos - i0;
        saida[i] = amostras[i0] * (1 - f) + amostras[i1] * f;
    }
    return saida;
}

// WAV PCM 16 bits mono.
export function wavDeAmostras(amostras, taxa = TAXA_DITADO) {
    const n = amostras ? amostras.length : 0;
    const buffer = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buffer);
    const texto = (pos, s) => { for (let i = 0; i < s.length; i++) v.setUint8(pos + i, s.charCodeAt(i)); };
    texto(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); texto(8, 'WAVE');
    texto(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, taxa, true); v.setUint32(28, taxa * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    texto(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) {
        const s = Math.max(-1, Math.min(1, amostras[i] || 0));
        v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Uint8Array(buffer);
}

export function base64DeBytes(bytes) {
    let bin = '';
    const passo = 0x8000;
    for (let i = 0; i < bytes.length; i += passo) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + passo));
    return btoa(bin);
}

// Texto devolvido pelo Gemini → fala limpa (sem aspas em volta, sem "vazio").
export function limparTranscricao(texto) {
    const t = String(texto || '').trim().replace(/^["“'«]+|["”'»]+$/g, '').trim();
    if (!t || /^\(?\s*(vazio|sem fala|nenhuma fala)\s*\)?\.?$/i.test(t)) return '';
    return t;
}
