// ==========================================
// 🗣️ VOZ DA SEXTA-FEIRA — um só "alto-falante" para o app inteiro (Web Speech API do navegador, sem custo).
//
// - falar(texto): fala a resposta inteira, frase a frase.
// - comecarFalaGradual(): fala enquanto a resposta chega pelo streaming (acrescentar(parcial) → terminar(final)).
// - pararVoz(): cala na hora. estaFalando(): ainda tem frase na fila?
// - assinarFimDaFala(fn): avisa quando ela começa a falar ('inicio'), termina tudo ('fim') ou é interrompida ('parada') — o modo conversa do
//   microfone usa isso para voltar a ouvir. Sem voz no navegador, avisa 'fim' logo (a conversa não trava).
// A lógica de frases mora em core/falaGradual.js; a escolha da voz em core/vozSexta.js.
//
// 🎙️ Voz neural (core/vozNeural.js): com a opção ligada nas Configurações e a chave do Gemini cadastrada, cada frase
// vira áudio do Gemini e toca em ordem (Web Audio). Se um pedido falha (cota, chave, rede), aquela frase sai na voz do
// navegador e a voz neural descansa um tempo. A ordem das frases nunca embaralha: tudo da mesma fala passa pela fila.
// ==========================================
import useStore from '../stores/useStore';
import { configurarFalaSexta } from '../core/vozSexta';
import { fracaoVolumeSexta, fracaoVelocidadeSexta, lerConfig } from '../core/configuracoes';
import {
    URL_VOZ_NEURAL, montarPedidoVoz, estiloDaVoz, extrairAudio, agruparFrases, base64ParaBytes, decodificarAudio, pausaDepoisDoErro,
} from '../core/vozNeural';
import { markdownParaTextoFalado } from '../core/markdownSexta';
import { dividirEmFrases, frasesNovas, restoParaFalar } from '../core/falaGradual';

const ouvintes = new Set();
let pendentes = 0; // frases na fila do navegador
let geracao = 0; // muda a cada pararVoz(): frases de uma fala antiga não contam mais

const sintese = () => (typeof window !== 'undefined' && window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null);

// ---------- 🎙️ voz neural ----------
let pausadaAte = 0;      // depois de um erro, a voz neural descansa até aqui
let ultimoErroNeural = '';
let contexto = null;     // AudioContext (criado na primeira fala)
let fonteAtual = null;   // trecho tocando agora (para o pararVoz cortar)
let controlador = null;  // cancela os pedidos ainda no ar quando a fala para
let fila = Promise.resolve();
let modoDaFala = null;   // 'neural' | 'navegador': decidido na primeira frase de cada fala
let primeiraDaFala = true;

const classeAudio = () => (typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext || null) : null);
const chaveGemini = () => { try { return String(useStore.getState().sextaFeiraConfig?.chaveGemini || '').trim(); } catch (e) { return ''; } };

// A voz neural pode ser usada agora? (opção ligada, chave cadastrada, navegador com áudio, sem estar descansando)
export function podeVozNeural() {
    const c = lerConfig();
    return c.vozSexta === 'neural' && !!chaveGemini() && !!classeAudio() && typeof fetch === 'function' && Date.now() >= pausadaAte;
}

// Último erro da voz neural (para a tela de Configurações explicar por que caiu na voz do navegador).
export const erroVozNeural = () => ultimoErroNeural;

export const temVoz = () => !!sintese() || podeVozNeural();

function avisar(motivo) {
    ouvintes.forEach((fn) => { try { fn(motivo); } catch (e) { /* ouvinte quebrado não derruba a voz */ } });
}

export function assinarFimDaFala(fn) {
    ouvintes.add(fn);
    return () => ouvintes.delete(fn);
}

export function estaFalando() { return pendentes > 0; }

export function pararVoz() {
    const s = sintese();
    const falava = pendentes > 0;
    geracao++;
    pendentes = 0;
    modoDaFala = null;
    primeiraDaFala = true;
    try { s?.cancel(); } catch (e) { /* sem voz */ }
    try { controlador?.abort(); } catch (e) { /* nada no ar */ }
    controlador = null;
    try { fonteAtual?.stop(); } catch (e) { /* nada tocando */ }
    fonteAtual = null;
    fila = Promise.resolve();
    if (falava) avisar('parada');
}

const PRAZO_AUDIO_MS = 15000;  // pedido de voz parado mais que isso: o trecho sai na voz do navegador
const PRAZO_RETOMAR_MS = 2000; // o navegador não liberou o som nesse tempo: voz do navegador

// Pede o áudio de um trecho. Devolve { taxa, amostras } ou null (aí o trecho sai na voz do navegador).
// Tem prazo próprio: uma rede travada nunca prende a fila (nem o modo chamada do microfone, que espera o 'fim').
async function pedirAudio(texto, sinal, minha) {
    if (Date.now() < pausadaAte) return null;
    const c = lerConfig();
    const prazo = typeof AbortController === 'function' ? new AbortController() : null;
    const cancelarPorFora = () => prazo?.abort();
    if (sinal) { if (sinal.aborted) return null; sinal.addEventListener('abort', cancelarPorFora, { once: true }); }
    const timer = prazo ? setTimeout(() => prazo.abort(), PRAZO_AUDIO_MS) : null;
    // Erro de uma fala que já foi cortada não conta (não pausa a voz neural de quem vem depois).
    const valeErro = () => minha === geracao && !(sinal && sinal.aborted);
    try {
        const pedido = fetch(URL_VOZ_NEURAL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chaveGemini() },
            body: JSON.stringify(montarPedidoVoz({ texto, voz: c.vozNeuralNome, estilo: estiloDaVoz(fracaoVelocidadeSexta(c)) })),
            signal: prazo?.signal,
        });
        // O pedido original pode rejeitar depois da corrida: sem aviso de rejeição solta.
        if (prazo) pedido.catch(() => {});
        // Garante o prazo mesmo se o fetch ignorar o sinal de cancelamento (promessa que nunca resolve não prende a fila).
        const resp = prazo ? await Promise.race([pedido, new Promise((_, rejeitar) => {
            prazo.signal.addEventListener('abort', () => rejeitar(Object.assign(new Error('Pedido cancelado.'), { name: 'AbortError' })), { once: true });
        })]) : await pedido;
        if (!resp.ok) {
            let msg = '';
            try { msg = (await resp.json())?.error?.message || ''; } catch (e) { /* corpo sem JSON */ }
            if (valeErro()) {
                pausadaAte = Date.now() + pausaDepoisDoErro(resp.status);
                ultimoErroNeural = `Voz neural indisponível (${resp.status}${msg ? `: ${msg}` : ''}). Usando a voz do navegador por enquanto.`;
            }
            return null;
        }
        const audio = extrairAudio(await resp.json());
        const decodificado = audio ? decodificarAudio(base64ParaBytes(audio.data), audio.mimeType) : null;
        if (!decodificado || !decodificado.amostras.length) {
            if (valeErro()) {
                pausadaAte = Date.now() + pausaDepoisDoErro(0);
                ultimoErroNeural = 'A voz neural respondeu sem áudio. Usando a voz do navegador por enquanto.';
            }
            return null;
        }
        ultimoErroNeural = '';
        return decodificado;
    } catch (err) {
        if (valeErro()) {
            // Abortado aqui sem ninguém ter parado a fala = estourou o prazo.
            pausadaAte = Date.now() + pausaDepoisDoErro(0);
            ultimoErroNeural = err?.name === 'AbortError'
                ? 'A voz neural demorou demais. Usando a voz do navegador por enquanto.'
                : 'Sem conexão com a voz neural. Usando a voz do navegador por enquanto.';
        }
        return null;
    } finally {
        if (timer) clearTimeout(timer);
        if (sinal) sinal.removeEventListener('abort', cancelarPorFora);
    }
}

function obterContexto() {
    const Classe = classeAudio();
    if (!Classe) return null;
    if (!contexto || contexto.state === 'closed') { try { contexto = new Classe(); } catch (e) { contexto = null; } }
    return contexto;
}

// Toca um trecho já decodificado. Resolve true quando acaba; false se o navegador não deixou tocar (aí vai a voz dele).
async function tocar({ taxa, amostras }, minha) {
    const ctx = obterContexto();
    if (!ctx) return false;
    try {
        if (ctx.state === 'suspended') {
            let t = null;
            await Promise.race([ctx.resume(), new Promise((r) => { t = setTimeout(r, PRAZO_RETOMAR_MS); })]);
            clearTimeout(t);
        }
    } catch (e) { /* sem permissão para tocar */ }
    if (ctx.state !== 'running' || minha !== geracao) return minha !== geracao;
    return new Promise((resolver) => {
        try {
            const buffer = ctx.createBuffer(1, amostras.length, taxa);
            buffer.getChannelData(0).set(amostras);
            const fonte = ctx.createBufferSource();
            fonte.buffer = buffer;
            const ganho = ctx.createGain();
            ganho.gain.value = Math.min(1, Math.max(0, fracaoVolumeSexta()));
            fonte.connect(ganho);
            ganho.connect(ctx.destination);
            // Rede de segurança: se o "ended" nunca vier, segue a fila depois da duração do trecho.
            const limite = setTimeout(() => resolver(true), Math.ceil((amostras.length / taxa) * 1000) + 1500);
            fonte.onended = () => { clearTimeout(limite); if (fonteAtual === fonte) fonteAtual = null; resolver(true); };
            fonteAtual = fonte;
            fonte.start();
        } catch (e) { resolver(false); }
    });
}

// Um trecho na voz do navegador, esperando acabar (para a fila neural não atropelar).
function falarNoNavegador(texto, minha) {
    const s = sintese();
    if (!s || minha !== geracao) return Promise.resolve();
    return new Promise((resolver) => {
        const fala = new window.SpeechSynthesisUtterance(texto);
        configurarFalaSexta(fala, s.getVoices?.() || [], fracaoVolumeSexta(), fracaoVelocidadeSexta());
        fala.onend = () => resolver();
        fala.onerror = () => resolver();
        try { s.speak(fala); } catch (e) { resolver(); }
    });
}

function enfileirarNeural(frases) {
    const minha = geracao;
    const grupos = agruparFrases(frases, { primeiraSozinha: primeiraDaFala });
    if (!grupos.length) return;
    primeiraDaFala = false;
    if (!controlador && typeof AbortController === 'function') controlador = new AbortController();
    const sinal = controlador?.signal;
    const comecou = pendentes === 0;
    grupos.forEach((texto) => {
        pendentes++;
        // O pedido sai na hora (em paralelo); a fila só garante que toquem na ordem.
        const audio = pedirAudio(texto, sinal, minha);
        fila = fila.then(async () => {
            if (minha !== geracao) return;
            const decodificado = await audio;
            if (minha !== geracao) return;
            const tocou = decodificado ? await tocar(decodificado, minha) : false;
            if (!tocou && minha === geracao) await falarNoNavegador(texto, minha);
        }).catch(() => { /* um trecho ruim não trava a fila */ }).then(() => {
            if (minha !== geracao) return;
            pendentes = Math.max(0, pendentes - 1);
            if (pendentes === 0) avisar('fim');
        });
    });
    if (comecou && pendentes > 0) avisar('inicio');
}

function enfileirar(frases) {
    if (!frases.length) return;
    // A fala inteira usa um caminho só: se começou neural, os trechos seguintes passam pela mesma fila (na ordem).
    if (modoDaFala === null) modoDaFala = podeVozNeural() ? 'neural' : 'navegador';
    if (modoDaFala === 'neural') { enfileirarNeural(frases); return; }
    const s = sintese();
    if (!s) return;
    const minha = geracao;
    const comecou = pendentes === 0;
    const vozes = s.getVoices?.() || [];
    frases.forEach((frase) => {
        const fala = new window.SpeechSynthesisUtterance(frase);
        configurarFalaSexta(fala, vozes, fracaoVolumeSexta(), fracaoVelocidadeSexta());
        const acabou = () => {
            if (minha !== geracao) return;
            pendentes = Math.max(0, pendentes - 1);
            if (pendentes === 0) avisar('fim');
        };
        fala.onend = acabou;
        fala.onerror = acabou;
        pendentes++;
        try { s.speak(fala); } catch (e) { acabou(); }
    });
    if (comecou && pendentes > 0 && minha === geracao) avisar('inicio');
}

// Fala um texto (markdown) do começo, calando o que estava sendo falado.
export function falar(texto) {
    pararVoz();
    const frases = dividirEmFrases(markdownParaTextoFalado(texto));
    if (!temVoz() || !frases.length) { avisar('fim'); return false; }
    enfileirar(frases);
    return true;
}

// Fala enquanto a resposta chega. `acrescentar(parcial)` a cada pedaço do streaming; `terminar(final)` no fim.
export function comecarFalaGradual() {
    pararVoz();
    const minha = geracao;
    let consumido = 0;
    let falado = '';
    let terminou = false;
    return {
        acrescentar(parcial) {
            if (terminou || minha !== geracao) return;
            const r = frasesNovas(parcial, consumido, falado);
            consumido = r.consumido;
            falado = r.falado;
            enfileirar(r.frases);
        },
        terminar(final) {
            if (terminou) return;
            terminou = true;
            if (minha !== geracao) return;
            enfileirar(restoParaFalar(final, consumido, falado));
            if (pendentes === 0) avisar('fim');
        },
    };
}

// Pede a lista de vozes cedo: o Chrome só a carrega depois do primeiro getVoices().
try { sintese()?.getVoices?.(); } catch (e) { /* sem voz */ }
