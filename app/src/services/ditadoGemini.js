// ==========================================
// 🎤 DITADO PELO GEMINI — gravação do microfone e transcrição (a lógica pura mora em core/ditadoVoz.js).
//
// gravarAteCalar(): abre o microfone, guarda o áudio e para sozinho quando a pessoa termina de falar (ou ao
// chamar parar()). transcreverFala(): manda o WAV ao Gemini com a chave da mesa e devolve o texto.
// ==========================================
import { chamarGemini } from './sextaFeiraIA';
import { conferirCota } from './cotaIA';
import { avancarDetector, juntarTrechos, nivelDoTrecho, reamostrar, wavDeAmostras, base64DeBytes, limparTranscricao, normalizarVolume, INSTRUCAO_TRANSCRICAO, TAXA_DITADO, MAX_SEGUNDOS_DITADO } from '../core/ditadoVoz';
import { deviceIdPreferido } from '../core/dispositivosAudio';

export function podeGravarFala() {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
        && typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
}

// Devolve { parar(), resultado } — `resultado` resolve com { amostras (16 kHz), motivo } ou rejeita com o erro do
// microfone (err.name 'NotAllowedError', 'NotFoundError'…). `motivo`: 'silencio', 'clique', 'limite' ou 'sem-fala'
// (parou sem ter ouvido voz: não vale mandar ao Gemini). parar() funciona até antes do microfone abrir.
// `streamBase`: o microfone da chamada da mesa. Com ele, grava uma CÓPIA das trilhas (parar a cópia não corta a chamada) e não
// abre um segundo microfone (que no celular pode emudecer a chamada).
// `deviceId`: abrir este microfone (ideal) em vez do escolhido em Configurações (ex.: o mesmo da chamada).
export function gravarAteCalar({ streamBase = null, deviceId = '' } = {}) {
    let cancelado = false;
    let pararAgora = () => { cancelado = true; };
    const resultado = (async () => {
        const trilhasBase = streamBase && typeof streamBase.getAudioTracks === 'function' ? streamBase.getAudioTracks().filter(t => t.readyState !== 'ended') : [];
        const stream = trilhasBase.length && typeof MediaStream !== 'undefined'
            ? new MediaStream(trilhasBase.map((t) => {
                // O filtro de ruído da chamada desliga a trilha original no silêncio; a cópia precisa nascer ligada.
                const c = typeof t.clone === 'function' ? t.clone() : t;
                if (c !== t) c.enabled = true;
                return c;
            }))
            // 🎧 Sem a chamada da mesa: o microfone escolhido em Configurações (se não estiver ligado, o padrão).
            : await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1, ...(deviceId ? { deviceId: { ideal: deviceId } } : deviceIdPreferido()) } });
        const soltarMicrofone = () => stream.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* já parado */ } });
        if (cancelado) { soltarMicrofone(); return { amostras: new Float32Array(0), motivo: 'sem-fala' }; }
        let ctx = null;
        let fonte = null;
        let processador = null;
        try {
            const Contexto = window.AudioContext || window.webkitAudioContext;
            ctx = new Contexto();
            fonte = ctx.createMediaStreamSource(stream);
            processador = ctx.createScriptProcessor(4096, 1, 1);
        } catch (err) {
            soltarMicrofone();
            ctx?.close?.().catch(() => {});
            throw err;
        }
        const trechos = [];
        let estado = null;
        const inicio = performance.now();
        return await new Promise((resolver) => {
            let terminou = false;
            let reserva = null;
            const terminar = (motivo) => {
                if (terminou) return;
                terminou = true;
                clearTimeout(reserva);
                processador.onaudioprocess = null;
                try { fonte.disconnect(); processador.disconnect(); } catch (e) { /* já desligado */ }
                soltarMicrofone();
                const taxa = ctx.sampleRate;
                ctx.close?.().catch(() => {});
                const falou = !!(estado && estado.falou);
                // pico: o maior nível ouvido (0 = não chegou som nenhum — microfone errado, mudo no sistema ou trilha parada).
                // duracaoMs: quanto áudio chegou (parar cedo não serve para dizer que "não chega som").
                const juntas = reamostrar(juntarTrechos(trechos), taxa, TAXA_DITADO);
                resolver({ amostras: falou ? normalizarVolume(juntas) : juntas, motivo: falou ? motivo : 'sem-fala', pico: (estado && estado.pico) || 0, daChamada: trilhasBase.length > 0, duracaoMs: Math.round((juntas.length / TAXA_DITADO) * 1000) });
            };
            pararAgora = () => terminar('clique');
            // Se o áudio nunca chegar (contexto suspenso, microfone desligado), o limite vale do mesmo jeito.
            reserva = setTimeout(() => terminar('limite'), MAX_SEGUNDOS_DITADO * 1000 + 500);
            stream.getTracks().forEach(t => t.addEventListener?.('ended', () => terminar('limite')));
            processador.onaudioprocess = (ev) => {
                const dados = new Float32Array(ev.inputBuffer.getChannelData(0));
                trechos.push(dados);
                estado = avancarDetector(estado, nivelDoTrecho(dados), performance.now() - inicio);
                if (estado.parar) terminar(estado.parar);
            };
            fonte.connect(processador);
            processador.connect(ctx.destination); // o ScriptProcessor só roda ligado à saída (ele devolve silêncio)
            ctx.resume?.().catch(() => {});
        });
    })();
    return { parar: () => pararAgora(), resultado };
}

// Texto falado (pode ser '' se não houve fala).
export async function transcreverFala({ chave, modelo, amostras, sinal = null, fetchImpl }) {
    if (!amostras || amostras.length < TAXA_DITADO * 0.3) return '';
    conferirCota(chave); // sem cota, não gasta um pedido para descobrir de novo
    const dados = base64DeBytes(wavDeAmostras(amostras, TAXA_DITADO));
    let texto = '';
    try {
        texto = await chamarGemini({
            chave,
            modelo,
            systemInstruction: 'Você transcreve áudio para texto, fielmente.',
            contents: [{ role: 'user', parts: [{ text: INSTRUCAO_TRANSCRICAO }, { inlineData: { mimeType: 'audio/wav', data: dados } }] }],
            configuracaoGeracao: { temperature: 0 },
            usoPara: 'microfone',
            sinal,
            ...(fetchImpl ? { fetchImpl } : {}),
        });
    } catch (err) {
        // Resposta vazia do modelo = não havia fala; o resto (cota, chave) sobe com a mensagem amigável.
        if (/respondeu vazio/i.test(String(err?.message || ''))) return '';
        throw err;
    }
    return limparTranscricao(texto);
}
