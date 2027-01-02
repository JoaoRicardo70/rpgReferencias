// ==========================================
// 📝 Motor da transcrição da mesa (regras puras em core/transcricaoMesa.js). Uma gravação só de áudio para CADA voz da chamada,
// cortada em pedaços; um medidor de volume marca se houve fala; pedaços com fala entram numa fila e vão um de cada vez ao
// Gemini (cota gratuita) enquanto a sessão acontece. No fim, finalizar() espera a fila e devolve as falas de todo mundo.
// ==========================================
import { chamarGemini } from './sextaFeiraIA';
import {
    SEGMENTO_TRANSCRICAO_MS, LIMIAR_FALA, MIN_FALA_MS, AMOSTRA_FALA_MS, TENTATIVAS_TRANSCRICAO,
    INSTRUCAO_TRANSCRICAO, montarPromptTranscricao, lerLinhasDaTranscricao,
} from '../core/transcricaoMesa';

function formatoDeAudio() {
    const ok = (t) => typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(t);
    if (ok('audio/webm;codecs=opus')) return 'audio/webm;codecs=opus';
    if (ok('audio/ogg;codecs=opus')) return 'audio/ogg;codecs=opus';
    if (ok('audio/mp4')) return 'audio/mp4';
    return '';
}

export function blobParaBase64(blob) {
    return new Promise((resolver, rejeitar) => {
        const leitor = new FileReader();
        leitor.onload = () => resolver(String(leitor.result).split(',')[1] || '');
        leitor.onerror = () => rejeitar(leitor.error);
        leitor.readAsDataURL(blob);
    });
}

const esperar = (ms) => new Promise(r => setTimeout(r, ms));

// obterConfig() → { chaveGemini, modelo } | null. aoMudar(estado) recebe { linhas, naFila, transcritos, pendentes, falhas }.
// aoTranscrever(linhasNovas, todas) serve para guardar o progresso (services/gravacaoSegura.js).
export function criarTranscritorDaMesa({ obterConfig, aoMudar = () => {}, aoTranscrever = () => {}, chamar = chamarGemini, segmentoMs = SEGMENTO_TRANSCRICAO_MS, esperaErroMs = 15000, pausaLimiteMs = 2 * 60 * 1000 } = {}) {
    const vozes = new Map();
    const fila = [];
    const linhas = [];
    const pendentes = [];
    const participantes = new Set();
    let transcritos = 0;
    let processando = null;
    let ctxAudio = null;
    const mime = formatoDeAudio();

    const avisar = () => { try { aoMudar({ linhas: linhas.length, naFila: fila.length + (processando ? 1 : 0), transcritos, pendentes: pendentes.length }); } catch (e) { /* só a tela */ } };

    const contexto = () => {
        if (!ctxAudio) {
            const AC = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
            ctxAudio = AC ? new AC() : null;
        }
        return ctxAudio;
    };

    // Chave recusada (401/403): não adianta insistir, os próximos trechos vão direto para os pendentes.
    // Limite de pedidos (429/cota): pausa de alguns minutos e continua; três pausas seguidas sem sucesso = cota do dia acabou.
    let iaBloqueada = false;
    let pausaAte = 0;
    let pausasSeguidas = 0;
    const statusDoErro = (e) => Number(e && (e.status || e.codigo)) || (/\b(401|403|429)\b/.exec(String((e && e.message) || e)) || [])[1] * 1 || 0;
    const ehChaveRecusada = (e) => [401, 403].includes(statusDoErro(e)) || /API key not valid|chave inv[aá]lida|PERMISSION_DENIED/i.test(String((e && e.message) || e));
    const ehLimite = (e) => statusDoErro(e) === 429 || /quota|cota|RESOURCE_EXHAUSTED|rate limit/i.test(String((e && e.message) || e));

    async function transcreverItem(item) {
        const config = typeof obterConfig === 'function' ? obterConfig() : null;
        if (!config || !config.chaveGemini) return { ok: false, motivo: 'sem-chave' };
        if (iaBloqueada) return { ok: false, motivo: 'chave recusada ou cota do dia esgotada (trecho não enviado)' };
        if (Date.now() < pausaAte) await esperar(pausaAte - Date.now());
        let dados;
        try { dados = await blobParaBase64(item.blob); } catch (e) { return { ok: false, motivo: 'áudio ilegível' }; }
        for (let tentativa = 1; tentativa <= TENTATIVAS_TRANSCRICAO; tentativa++) {
            try {
                const texto = await chamar({
                    chave: config.chaveGemini, modelo: config.modelo, systemInstruction: INSTRUCAO_TRANSCRICAO,
                    // ⏳ Tarefa de fundo: começa por um modelo lite (cota separada), deixando a cota do modelo do chat para a Sexta.
                    preferirLeve: true,
                    usoPara: 'transcricao',
                    contents: [{ role: 'user', parts: [{ inlineData: { mimeType: item.tipo, data: dados } }, { text: montarPromptTranscricao(item.nome) }] }],
                    configuracaoGeracao: { responseMimeType: 'application/json', temperature: 0 },
                });
                pausasSeguidas = 0;
                return { ok: true, linhas: lerLinhasDaTranscricao(texto, { inicioMs: item.inicio, nome: item.nome }) };
            } catch (e) {
                const motivo = String((e && e.message) || e);
                if (ehChaveRecusada(e)) { iaBloqueada = true; return { ok: false, motivo }; }
                if (ehLimite(e)) {
                    pausasSeguidas += 1;
                    if (pausasSeguidas >= 3) { iaBloqueada = true; return { ok: false, motivo }; }
                    pausaAte = Date.now() + pausaLimiteMs;
                    await esperar(pausaLimiteMs);
                    continue;
                }
                if (tentativa === TENTATIVAS_TRANSCRICAO) return { ok: false, motivo };
                await esperar(esperaErroMs * tentativa);
            }
        }
        return { ok: false, motivo: 'falha' };
    }

    function processarFila() {
        if (processando) return processando;
        if (!fila.length) return Promise.resolve();
        // Registra a promessa ANTES de ela poder terminar, e só a solta se ainda for ela (senão a fila trava para sempre).
        const p = (async () => {
            while (fila.length) {
                const item = fila.shift();
                avisar();
                const r = await transcreverItem(item);
                if (r.ok) {
                    linhas.push(...r.linhas);
                    transcritos += 1;
                    try { aoTranscrever(r.linhas, linhas.slice()); } catch (e) { /* guardar é bônus */ }
                } else {
                    pendentes.push({ ...item, motivo: r.motivo });
                }
                avisar();
            }
        })().finally(() => { if (processando === p) processando = null; avisar(); });
        processando = p;
        return p;
    }

    // Fecha o pedaço atual da voz: com fala, vai para a fila.
    function fecharPedaco(voz) {
        const rec = voz.recorder;
        voz.recorder = null;
        if (voz.timer) { clearTimeout(voz.timer); voz.timer = null; }
        if (!rec) return Promise.resolve();
        const falaMs = voz.falaMs;
        const inicio = voz.inicioPedaco;
        return new Promise((resolver) => {
            rec.onstop = () => {
                if (falaMs >= MIN_FALA_MS && voz.partes.length) {
                    fila.push({ nome: voz.nome, inicio, blob: new Blob(voz.partes, { type: (mime || 'audio/webm').split(';')[0] }), tipo: (mime || 'audio/webm').split(';')[0] });
                    processarFila();
                }
                voz.partes = [];
                avisar();
                resolver();
            };
            try { if (rec.state !== 'inactive') rec.stop(); else rec.onstop(); } catch (e) { resolver(); }
        });
    }

    function abrirPedaco(voz) {
        if (!voz.ativa) return;
        let rec;
        try {
            rec = new MediaRecorder(new MediaStream(voz.stream.getAudioTracks()), { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24000 });
        } catch (e) { voz.ativa = false; return; }
        voz.partes = [];
        // Sem medidor de volume não dá para saber se houve fala: todo pedaço vai (gasta mais cota, mas não perde nada).
        voz.falaMs = voz.semMedidor ? MIN_FALA_MS : 0;
        voz.inicioPedaco = Date.now();
        rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) voz.partes.push(e.data); };
        try { rec.start(1000); } catch (e) { voz.ativa = false; return; }
        voz.recorder = rec;
        // Corta em pedaços: cada um vira um arquivo inteiro, que a IA entende sozinho.
        voz.timer = setTimeout(() => {
            voz.fechando = fecharPedaco(voz).then(() => { voz.fechando = null; abrirPedaco(voz); });
        }, segmentoMs);
    }

    function ligarMedidor(voz) {
        const ctx = contexto();
        if (!ctx) { voz.semMedidor = true; return; }
        try {
            // Contexto suspenso lê só zeros (e todo pedaço pareceria silêncio): tenta acordar; se não acordar, manda tudo.
            if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume().catch(() => {});
            const fonte = ctx.createMediaStreamSource(voz.stream);
            const analisador = ctx.createAnalyser();
            analisador.fftSize = 1024;
            fonte.connect(analisador);
            const amostras = new Float32Array(analisador.fftSize);
            let ultima = Date.now();
            voz.medidor = setInterval(() => {
                const agora = Date.now();
                // Aba em segundo plano roda o relógio mais devagar: conta o tempo que passou de verdade (com teto).
                const passou = Math.min(agora - ultima, 2000);
                ultima = agora;
                if (ctx.state !== 'running') { voz.falaMs = Math.max(voz.falaMs, MIN_FALA_MS); return; }
                analisador.getFloatTimeDomainData(amostras);
                let soma = 0;
                for (let i = 0; i < amostras.length; i++) soma += amostras[i] * amostras[i];
                if (Math.sqrt(soma / amostras.length) >= LIMIAR_FALA) voz.falaMs += passou;
            }, AMOSTRA_FALA_MS);
            voz.fonte = fonte;
        } catch (e) {
            // Sem medidor: manda todo pedaço (gasta mais cota, mas não perde fala).
            voz.semMedidor = true;
        }
    }

    function adicionar({ chave, nome, stream }) {
        if (vozes.has(chave) || !stream || !stream.getAudioTracks || stream.getAudioTracks().length === 0) return;
        const voz = { chave, nome, stream, ativa: true, partes: [], falaMs: 0, recorder: null, timer: null, medidor: null, fonte: null };
        vozes.set(chave, voz);
        participantes.add(nome);
        ligarMedidor(voz);
        abrirPedaco(voz);
    }

    function remover(chave) {
        const voz = vozes.get(chave);
        if (!voz) return Promise.resolve();
        voz.ativa = false;
        vozes.delete(chave);
        if (voz.medidor) clearInterval(voz.medidor);
        try { if (voz.fonte) voz.fonte.disconnect(); } catch (e) { /* já desligada */ }
        return fecharPedaco(voz);
    }

    return {
        suportado: !!mime || typeof MediaRecorder !== 'undefined',
        // lista: [{ chave, nome, stream }] — quem entra começa a ser transcrito; quem sai fecha o pedaço dele.
        sincronizar(lista = []) {
            const desejadas = new Map(lista.filter(v => v && v.chave).map(v => [v.chave, v]));
            [...vozes.keys()].forEach(chave => { if (!desejadas.has(chave)) remover(chave); });
            desejadas.forEach(v => adicionar(v));
        },
        estado() { return { linhas: linhas.slice(), naFila: fila.length + (processando ? 1 : 0), transcritos, pendentes: pendentes.length, participantes: [...participantes] }; },
        // Para tudo, manda os últimos pedaços e espera a fila. Devolve { linhas, pendentes, participantes }.
        async finalizar() {
            // Pedaços que ainda estavam sendo fechados na troca de pedaço também entram.
            await Promise.all([...vozes.values()].map(v => v.fechando).filter(Boolean));
            await Promise.all([...vozes.keys()].map(remover));
            await processarFila();
            if (ctxAudio && ctxAudio.state !== 'closed') { try { await ctxAudio.close(); } catch (e) { /* ok */ } }
            ctxAudio = null;
            return { linhas: linhas.slice(), pendentes: pendentes.slice(), participantes: [...participantes] };
        },
        // Tenta de novo os pedaços que falharam (ex.: a cota voltou ou a chave foi posta).
        async tentarPendentes() {
            iaBloqueada = false;
            pausasSeguidas = 0;
            pausaAte = 0;
            fila.push(...pendentes.splice(0));
            await processarFila();
            return { linhas: linhas.slice(), pendentes: pendentes.slice() };
        },
    };
}
