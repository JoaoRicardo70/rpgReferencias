// ==========================================
// 📞 CHAMADA COM A SEXTA-FEIRA — uma só para o app inteiro (a lógica pura mora em core/chamadaSexta.js).
//
// Antes, a chamada vivia dentro do botão 🎤 do chat: quando a Sexta-Feira trocava de aba (ou a conversa passava da
// aba Oráculo para a gaveta), aquele chat saía da tela e a chamada morria junto. Agora ela mora aqui:
// - o chat que estiver na tela se registra (registrarConversa) e é por ele que as falas são enviadas;
// - os botões só mostram o estado (lerChamada / assinarChamada) e mandam comandos;
// - o silêncio não desliga (o microfone volta a ouvir), falhas passageiras tentam de novo, e só microfone bloqueado
//   ou minutos sem ninguém falar encerram a chamada;
// - com "Interromper falando por cima" ligado, falar enquanto ela fala corta a fala dela (sem clicar).
// O 🎤 avulso (fora da chamada) também passa por aqui: ouve uma vez e envia.
// ==========================================
import { estaFalando, pararVoz as calarSexta, assinarFimDaFala } from './falaSexta';
import { podeGravarFala, gravarAteCalar, transcreverFala } from './ditadoGemini';
import { cotaVoltaEm, erroDeCota } from './cotaIA';
import { CHAVE_MIC, lerDispositivoPreferido, deviceIdPreferido } from '../core/dispositivosAudio';
import { modoDoDitado, ehAppDesktop, ditadoGeminiLembrado, lembrarDitadoGemini, nivelDoTrecho, PISO_SILENCIO_DIGITAL } from '../core/ditadoVoz';
import { juntarTextoFalado, mensagemErroMicrofone } from '../core/vozSexta';
import { lerConfig } from '../core/configuracoes';
import {
    erroDerrubaChamada, codigoDoErroDeMicrofone, silencioDemais, avancarInterrupcao,
    MAX_FALHAS_SEGUIDAS, ESPERA_RECONEXAO_MS, ESPERA_REABRIR_MS,
} from '../core/chamadaSexta';

const ESTADO_INICIAL = { emChamada: false, ouvindo: false, transcrevendo: false, parcial: '', falando: false, enviando: false, reconectando: false, semChat: true };
let estado = { ...ESTADO_INICIAL };
const ouvintes = new Set();

// Conversas na tela (a última registrada é a que envia). Fala ouvida sem nenhuma na tela espera a próxima.
const conversas = [];
let falaPendente = null;

let reconhecedor = null; // SpeechRecognition ativo
let gravacao = null;     // gravarAteCalar() ativo
let abortarTranscricao = null;
let descartar = false;   // desligou no meio: o que estava sendo ouvido não é enviado
let filaDuranteResposta = null; // falou por cima enquanto a resposta anterior ainda chegava: vai em seguida
let falhasSeguidas = 0;
// 🎙️ Sem som nenhum chegando: pela trilha da chamada da mesa → passa a escutar pelo próprio microfone (escolhido em Configurações);
// pelo próprio microfone → avisa uma vez por chamada para conferir o microfone.
let ignorarMicDaMesa = false;
let avisouSemSom = false;
let silenciosSeguidos = 0; // capturas seguidas (de pelo menos 3 s) sem som nenhum
const MS_MINIMO_PARA_JULGAR_SOM = 3000;
// No celular um segundo microfone pode emudecer a chamada da mesa: ali nunca troca a trilha da chamada.
const ehCelular = () => typeof navigator !== 'undefined' && /android|iphone|ipad|ipod|mobile/i.test(String(navigator.userAgent || ''));
const temMicEscolhido = () => { const m = lerDispositivoPreferido(CHAVE_MIC); return !!(m && m.deviceId); };
let ultimaVoz = 0;
let timerReabrir = null;
let monitor = null;      // escuta "falou por cima" enquanto ela fala
let micDaMesa = null;    // microfone da chamada de voz da mesa (hooks/useVoiceChat.js), quando a pessoa está nela
let falhasDeResposta = 0; // respostas da IA que falharam seguidas (rede, cota): a 2ª derruba a chamada

// 🎙️ A chamada de voz da mesa avisa aqui o microfone dela (ou null ao sair). Com ele a Sexta escuta pela MESMA trilha,
// sem abrir outro microfone (no celular, o segundo microfone ou o reconhecimento do navegador emudecem a chamada da mesa).
export function informarMicDaMesa(stream) {
    micDaMesa = stream && typeof stream.getAudioTracks === 'function' && stream.getAudioTracks().length ? stream : null;
    ignorarMicDaMesa = false; // microfone novo da chamada: tenta por ele de novo
    silenciosSeguidos = 0;
    if (micDaMesa) pararMonitor();
}

function mudar(parcial) {
    estado = { ...estado, ...parcial };
    ouvintes.forEach((fn) => { try { fn(estado); } catch (e) { /* ouvinte quebrado não derruba a chamada */ } });
}

export function lerChamada() { return estado; }
export function assinarChamada(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }

const conversaAtual = () => {
    const c = conversas[conversas.length - 1];
    try { return c ? c.obter() : null; } catch (e) { return null; }
};

// O chat na tela entrega aqui como lê o próprio estado (mensagem, carregando, enviarMensagem, dialogos...).
export function registrarConversa(obter) {
    const registro = { obter };
    conversas.push(registro);
    mudar({ semChat: false });
    // Uma fala ouvida enquanto nenhum chat estava na tela (troca de aba) vai agora.
    if (falaPendente !== null) {
        const t = falaPendente;
        falaPendente = null;
        setTimeout(() => entregarFala(t), 0);
    } else if (estado.emChamada) {
        reabrirSePronto();
    }
    return () => {
        const i = conversas.indexOf(registro);
        if (i >= 0) conversas.splice(i, 1);
        if (!conversas.length) mudar({ semChat: true });
        // O último chat saiu da tela fora de uma chamada (🎤 avulso): para de ouvir e não envia nada.
        // Na chamada, segue: o próximo chat que aparecer (a gaveta, a aba Oráculo) recebe o que for falado.
        if (!conversas.length && !estado.emChamada) {
            if (reconhecedor || gravacao) abortarCaptura();
            try { abortarTranscricao?.abort(); } catch (e) { /* nada no ar */ }
        }
    };
}

function avisar(texto, tipo = 'erro') {
    try { conversaAtual()?.dialogos?.avisar?.(texto, tipo); } catch (e) { /* sem chat na tela */ }
}

function modoDeOuvir() {
    const Reconhecimento = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
    const conv = conversaAtual();
    return modoDoDitado({
        temReconhecimento: !!Reconhecimento,
        temGravacao: podeGravarFala(),
        iaConfigurada: !!conv?.iaConfigurada,
        desktop: typeof navigator !== 'undefined' && ehAppDesktop(navigator.userAgent),
        falhouAntes: ditadoGeminiLembrado(),
        naChamadaDaMesa: !!micDaMesa,
        micEscolhido: temMicEscolhido(),
    });
}

// Dá para ouvir aqui? (o botão 🎤 só aparece se der)
export function podeOuvir(iaConfigurada) {
    const Reconhecimento = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
    return !!modoDoDitado({
        temReconhecimento: !!Reconhecimento,
        temGravacao: podeGravarFala(),
        iaConfigurada: !!iaConfigurada,
        desktop: typeof navigator !== 'undefined' && ehAppDesktop(navigator.userAgent),
        falhouAntes: ditadoGeminiLembrado(),
        micEscolhido: temMicEscolhido(),
    });
}

// ---------- encerrar ----------
export function desligarChamada(texto, tipo = 'ok') {
    const estava = estado.emChamada;
    filaDuranteResposta = null;
    falaPendente = null;
    falhasSeguidas = 0;
    clearTimeout(timerReabrir);
    pararMonitor();
    calarSexta();
    // Desligar não envia o que estava sendo ouvido.
    if (reconhecedor || gravacao || estado.transcrevendo) { descartar = true; pararDeOuvir(); }
    try { abortarTranscricao?.abort(); } catch (e) { /* nada no ar */ }
    mudar({ emChamada: false, reconectando: false });
    if (estava && texto) avisar(texto, tipo);
}

// Erro no meio da chamada: definitivo derruba; passageiro tenta de novo (até MAX_FALHAS_SEGUIDAS).
function falhou(codigo, mensagem) {
    if (!estado.emChamada) { avisar(mensagem || mensagemErroMicrofone(codigo)); return; }
    if (erroDerrubaChamada(codigo)) { desligarChamada(); avisar(mensagem || mensagemErroMicrofone(codigo)); return; }
    falhasSeguidas++;
    if (falhasSeguidas >= MAX_FALHAS_SEGUIDAS) {
        desligarChamada();
        avisar(`📞 Chamada encerrada: ${mensagem || 'não consegui ouvir de novo'}.`);
        return;
    }
    mudar({ reconectando: true });
    clearTimeout(timerReabrir);
    timerReabrir = setTimeout(() => { mudar({ reconectando: false }); reabrirSePronto(); }, ESPERA_RECONEXAO_MS);
}

// Não ouviu nada: na chamada, volta a ouvir (só cai depois de minutos de silêncio); fora dela, avisa.
function semFala() {
    if (!estado.emChamada) { avisar(mensagemErroMicrofone('no-speech')); return; }
    if (silencioDemais(Date.now(), ultimaVoz)) {
        desligarChamada('📞 Chamada com a Sexta-Feira encerrada (ninguém falou por uns minutos).');
        return;
    }
    reabrirSePronto();
}

// ---------- enviar ----------
async function enviar(texto) {
    const conv = conversaAtual();
    if (!conv) { if (estado.emChamada) falaPendente = texto; return; }
    conv.setMensagem?.('');
    mudar({ enviando: true });
    let ok = true;
    try {
        const r = await conv.enviarMensagem(texto, { porVoz: true });
        ok = r !== false;
    } catch (e) { ok = false; }
    mudar({ enviando: false, falando: estaFalando() });
    // A IA falhou (rede, cota...): na primeira, avisa e volta a ouvir (uma queda de rede no meio da mesa não derruba a
    // chamada); na segunda seguida, encerra. (enviarMensagem devolve false só quando a resposta falhou; os retornos
    // antecipados — texto vazio, resposta em andamento, sem chave — devolvem undefined e não contam.)
    if (!ok && estado.emChamada) {
        falhasDeResposta += 1;
        if (falhasDeResposta >= 2) { falhasDeResposta = 0; desligarChamada('⚠️ A Sexta-Feira falhou duas vezes seguidas (rede ou cota da IA): chamada encerrada. Tente de novo daqui a pouco.', 'erro'); return; }
        avisar('⚠️ A Sexta-Feira não conseguiu responder agora (rede ou cota da IA). Fala de novo que ela tenta outra vez.', 'alerta');
    } else if (ok) falhasDeResposta = 0;
    retomarChamada();
}

// O que estava sendo ouvido foi descartado (desligou no meio): se uma chamada nova já começou, volta a ouvir.
function consumirDescarte() {
    descartar = false;
    if (estado.emChamada) reabrirSePronto();
}

// O que foi falado vai para a conversa (igual na chamada e no 🎤 avulso).
function entregarFala(falado) {
    if (descartar) { consumirDescarte(); return; }
    const conv = conversaAtual();
    // Sem chat na tela: na chamada, a fala espera o próximo chat; fora dela (🎤 avulso), é descartada.
    if (!conv) { if (falado && estado.emChamada) falaPendente = falado; return; }
    if (!falado) { semFala(); return; }
    falhasSeguidas = 0;
    ultimaVoz = Date.now();
    const texto = juntarTextoFalado(conv.mensagem, falado);
    // ⚡ Sem chave, o que o próprio app sabe responder (core/sextaLocal.js) também vale por voz.
    const atende = conv.iaConfigurada || !!conv.respondeSemIA?.(texto);
    // Na chamada, falou enquanto a resposta anterior ainda chegava: vai em seguida.
    if (estado.emChamada && (estado.enviando || conv.carregando) && !conv.nomeArquivo && atende) {
        // Duas falas seguidas durante a mesma resposta vão juntas.
        filaDuranteResposta = filaDuranteResposta ? `${filaDuranteResposta} ${texto}` : texto;
        return;
    }
    // Sem enviar agora (anexo, resposta digitada em andamento ou IA sem chave): o texto fica no campo.
    if (conv.nomeArquivo || conv.carregando || !atende) {
        if (estado.emChamada) desligarChamada();
        conv.setMensagem?.(texto);
        // Sem chave: o envio direto não mexe no campo e só mostra o aviso de configuração.
        if (!atende) conv.enviarMensagem?.(texto);
        return;
    }
    enviar(texto);
}

// ---------- ouvir ----------
function pararDeOuvir() {
    if (gravacao) { gravacao.parar(); return; }
    try { reconhecedor?.stop(); } catch (e) { /* já parado */ }
}

// Para de ouvir sem esperar o resultado (saiu da tela).
function abortarCaptura() {
    if (gravacao) { descartar = true; gravacao.parar(); return; }
    const rec = reconhecedor;
    if (!rec) return;
    // Sem ouvir mais nada dele: nem o onend atrasado envia.
    rec.onresult = null; rec.onerror = null; rec.onend = null;
    try { rec.abort(); } catch (e) { /* já parado */ }
    reconhecedor = null;
    mudar({ ouvindo: false, parcial: '' });
}

// Termina de ouvir agora e envia o que ouviu (o 🎤 enquanto ouve).
export function pararEEnviar() { pararDeOuvir(); }

async function ouvirPeloGemini() {
    descartar = false;
    let g;
    // Escutando pelo próprio microfone com a chamada aberta: o mesmo aparelho que a chamada usa.
    let idDaChamada = '';
    if (ignorarMicDaMesa && micDaMesa) { try { idDaChamada = micDaMesa.getAudioTracks()[0]?.getSettings?.()?.deviceId || ''; } catch (e) { idDaChamada = ''; } }
    if (idDaChamada === 'default') idDaChamada = '';
    try { g = gravarAteCalar({ streamBase: ignorarMicDaMesa ? null : micDaMesa, deviceId: idDaChamada }); } catch (e) { falhou('falha'); return; }
    gravacao = g;
    mudar({ ouvindo: true, parcial: '' });
    let resultado;
    try {
        resultado = await g.resultado;
    } catch (err) {
        if (gravacao === g) gravacao = null;
        mudar({ ouvindo: false });
        if (descartar) { consumirDescarte(); return; }
        falhou(codigoDoErroDeMicrofone(err?.name));
        return;
    }
    if (gravacao === g) gravacao = null;
    mudar({ ouvindo: false });
    if (descartar) { consumirDescarte(); return; }
    if (resultado.motivo === 'sem-fala') {
        // Só julga "não chega som" com áudio bastante (parar cedo não conta) e em duas capturas seguidas.
        const semSom = (resultado.duracaoMs || 0) >= MS_MINIMO_PARA_JULGAR_SOM && (resultado.pico || 0) < PISO_SILENCIO_DIGITAL;
        silenciosSeguidos = semSom ? silenciosSeguidos + 1 : 0;
        if (silenciosSeguidos >= 2) {
            silenciosSeguidos = 0;
            if (resultado.daChamada && !ignorarMicDaMesa && !ehCelular()) {
                ignorarMicDaMesa = true;
                avisar('🎙️ Não chegou som pelo microfone da chamada: vou te escutar direto pelo seu microfone.', 'ok');
            } else if (!avisouSemSom) {
                avisouSemSom = true;
                avisar('🎙️ Não chega som do seu microfone. Confira em ⚙️ Configurações > 🎧 Microfone e fone se é o certo, e se ele não está mudo no Windows.', 'erro');
            }
        }
        semFala();
        return;
    }
    silenciosSeguidos = 0;
    mudar({ transcrevendo: true });
    const abortar = typeof AbortController === 'function' ? new AbortController() : null;
    abortarTranscricao = abortar;
    let falado = '';
    try {
        const conv = conversaAtual();
        falado = await transcreverFala({
            chave: conv?.sextaFeiraConfig?.chaveGemini,
            modelo: conv?.sextaFeiraConfig?.modelo,
            amostras: resultado.amostras,
            sinal: abortar ? abortar.signal : null,
        });
    } catch (err) {
        if (abortarTranscricao === abortar) abortarTranscricao = null;
        mudar({ transcrevendo: false });
        if (descartar || err?.cancelado || abortar?.signal?.aborted) { consumirDescarte(); return; }
        if (cotaVoltaEm(conversaAtual()?.sextaFeiraConfig?.chaveGemini)) { semCotaParaOuvir(err); return; } // sobrou modelo com cota? a próxima fala segue por ele
        falhou('transcricao', err?.message || mensagemErroMicrofone('falha'));
        return;
    }
    if (abortarTranscricao === abortar) abortarTranscricao = null;
    mudar({ transcrevendo: false });
    entregarFala(falado);
}

function ouvirPeloNavegador() {
    descartar = false;
    const Reconhecimento = window.SpeechRecognition || window.webkitSpeechRecognition;
    let rec;
    try { rec = new Reconhecimento(); } catch (e) { falhou('falha'); return; }
    rec.lang = 'pt-BR';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let final = '';
    let interino = '';
    let erro = null;
    let avisado = false;
    let trocarParaGemini = false;
    rec.onresult = (e) => {
        interino = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
            const trecho = e.results[i][0]?.transcript || '';
            if (e.results[i].isFinal) final += trecho; else interino += trecho;
        }
        mudar({ parcial: `${final} ${interino}`.replace(/\s+/g, ' ').trim() });
    };
    rec.onerror = (e) => {
        if (e.error === 'aborted') return;
        // "network" = o serviço de voz do navegador não existe/não responde aqui: passa a ouvir pelo Gemini.
        if (e.error === 'network' && podeGravarFala() && conversaAtual()?.iaConfigurada) {
            trocarParaGemini = true;
            lembrarDitadoGemini();
            return;
        }
        erro = e.error || 'falha';
        // Fora da chamada, o aviso sai na hora; na chamada, só o erro definitivo (microfone bloqueado) desliga aqui —
        // o resto (silêncio, falha passageira) é tratado no onend, quando o microfone já está livre para reabrir.
        if (!estado.emChamada) { avisar(mensagemErroMicrofone(erro)); avisado = true; }
        else if (erroDerrubaChamada(erro)) { desligarChamada(); avisar(mensagemErroMicrofone(erro)); avisado = true; }
    };
    rec.onend = () => {
        if (reconhecedor === rec) reconhecedor = null;
        mudar({ ouvindo: false, parcial: '' });
        if (descartar) { consumirDescarte(); return; }
        if (trocarParaGemini) { ouvirPeloGemini(); return; }
        if (avisado) return;
        if (erro === 'no-speech') { semFala(); return; }
        if (erro) { falhou(erro); return; }
        // Alguns navegadores encerram sem "fechar" a última frase: usa o que já tinha sido ouvido.
        entregarFala((final.trim() || interino).trim());
    };
    try {
        rec.start();
        reconhecedor = rec;
        mudar({ ouvindo: true, parcial: '' });
    } catch (e) { falhou('falha'); }
}

// A cota acabou: insistir só repetiria o erro. Encerra a chamada e diz quando volta (escrever continua valendo).
function semCotaParaOuvir(err) {
    const texto = `🎤 ${err?.message || 'A cota da IA acabou.'} Por escrito eu continuo respondendo o que é da mesa.`;
    if (estado.emChamada) desligarChamada(texto, 'erro'); else avisar(texto);
}

// Começa a ouvir (a Sexta-Feira se cala antes, senão o microfone ouve a voz dela).
export function comecarAOuvir() {
    if (reconhecedor || gravacao || estado.transcrevendo) return;
    clearTimeout(timerReabrir);
    pararMonitor();
    calarSexta();
    const modo = modoDeOuvir();
    if (!modo) return;
    if (modo !== 'gemini') { ouvirPeloNavegador(); return; }
    // ⏳ Este microfone é transcrito pela IA: sem cota, avisa já, em vez de gravar para nada.
    const ate = cotaVoltaEm(conversaAtual()?.sextaFeiraConfig?.chaveGemini);
    if (ate) { semCotaParaOuvir(erroDeCota(ate)); return; }
    ouvirPeloGemini();
}

// Ela fala → 🔇 corta a fala e já ouve (como interromper alguém na call).
export function interromperEOuvir() {
    calarSexta();
    comecarAOuvir();
}

// Uma resposta (digitada ou falada) terminou: na chamada, manda a fala que esperava na fila ou volta a ouvir.
export function retomarChamada() {
    if (!estado.emChamada || estado.enviando) return;
    const naFila = filaDuranteResposta;
    // Você já falou a próxima: ela para a frase antiga e responde a nova.
    if (naFila && !conversaAtual()?.carregando) { filaDuranteResposta = null; calarSexta(); enviar(naFila); return; }
    reabrirSePronto();
}

// Volta a ouvir quando a resposta acabou E ela terminou de falar (o que vier por último).
export function reabrirSePronto() {
    if (!estado.emChamada || estado.enviando || estado.reconectando) return;
    if (reconhecedor || gravacao || estado.transcrevendo) return;
    if (conversaAtual()?.carregando || estaFalando()) return;
    clearTimeout(timerReabrir);
    timerReabrir = setTimeout(() => {
        if (!estado.emChamada || estado.enviando || reconhecedor || gravacao || estado.transcrevendo) return;
        if (conversaAtual()?.carregando || estaFalando()) return;
        comecarAOuvir();
    }, ESPERA_REABRIR_MS);
}

export function ligarChamada() {
    if (estado.emChamada) return;
    falhasSeguidas = 0;
    falhasDeResposta = 0;
    ultimaVoz = Date.now();
    avisouSemSom = false;
    ignorarMicDaMesa = false;
    silenciosSeguidos = 0;
    mudar({ emChamada: true, reconectando: false });
    if (estado.ouvindo || estado.transcrevendo) return;
    if (estado.enviando || conversaAtual()?.carregando) return; // reabre quando a resposta terminar
    comecarAOuvir();
}

export function alternarChamada() {
    if (estado.emChamada) desligarChamada(); else ligarChamada();
}

// ---------- 🗣️ interromper falando por cima ----------
function pararMonitor() {
    const m = monitor;
    monitor = null;
    liberarMonitor(m);
}

function liberarMonitor(m) {
    if (!m) return;
    m.parado = true;
    clearInterval(m.timer);
    try { m.stream?.getTracks().forEach(t => t.stop()); } catch (e) { /* já parado */ }
    try { m.ctx?.close(); } catch (e) { /* já fechado */ }
}

async function iniciarMonitor() {
    if (monitor || !estado.emChamada || !lerConfig().interromperFalando) return;
    // Na chamada da mesa a voz dos outros sai pelo alto-falante e cortaria a fala dela; e um segundo microfone pode emudecer
    // a chamada. Ali, para cortar a Sexta, toque no botão dela.
    if (micDaMesa) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    const Classe = typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null;
    if (!Classe) return;
    const m = { parado: false, timer: null, stream: null, ctx: null };
    monitor = m;
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, ...deviceIdPreferido() } });
        if (m.parado) { stream.getTracks().forEach(t => t.stop()); return; }
        m.stream = stream;
        const ctx = new Classe();
        m.ctx = ctx;
        const analisador = ctx.createAnalyser();
        analisador.fftSize = 1024;
        ctx.createMediaStreamSource(stream).connect(analisador);
        const amostras = new Float32Array(analisador.fftSize);
        const inicio = Date.now();
        let det = null;
        m.timer = setInterval(() => {
            if (m.parado) return;
            analisador.getFloatTimeDomainData(amostras);
            det = avancarInterrupcao(det, nivelDoTrecho(amostras), Date.now() - inicio);
            if (det.interromper && estado.emChamada && estaFalando()) { pararMonitor(); interromperEOuvir(); }
        }, 50);
    } catch (e) {
        // Falhou no meio (AudioContext, fonte): solta o microfone e o contexto que já tinham sido abertos.
        if (monitor === m) monitor = null;
        liberarMonitor(m);
    }
}

// A fala dela começou/acabou: estado na tela, monitor de interrupção e reabrir o microfone.
assinarFimDaFala((motivo) => {
    mudar({ falando: estaFalando() });
    if (motivo === 'inicio') { if (estado.emChamada) iniciarMonitor(); return; }
    pararMonitor();
    if (motivo === 'fim' && estado.emChamada) { ultimaVoz = Date.now(); reabrirSePronto(); }
});

// Só para os testes: volta tudo ao começo (a chamada é do módulo, então sobreviveria de um teste para o outro).
export function reiniciarChamadaParaTeste() {
    desligarChamada();
    conversas.length = 0;
    falaPendente = null;
    descartar = false;
    reconhecedor = null;
    gravacao = null;
    estado = { ...ESTADO_INICIAL };
}
