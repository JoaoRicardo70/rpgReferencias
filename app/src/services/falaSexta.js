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
// 🎙️ Vozes naturais: Microsoft/Azure (core/vozAzure.js, as vozes "Natural" do Edge) e Gemini (core/vozNeural.js),
// com as chaves cadastradas pelo Mestre. Cada trecho vira áudio e toca em ordem (Web Audio). A voz escolhida nas
// Configurações vem primeiro; se um pedido falha (cota, chave, rede), o trecho tenta a outra voz natural e, por último,
// a do navegador, e a voz que falhou descansa um tempo. A ordem das frases nunca embaralha: tudo passa pela fila.
// ==========================================
import useStore from '../stores/useStore';
import { personaAtiva, vozesDaPersona } from '../core/personasIA';
import { configurarFalaSexta } from '../core/vozSexta';
import { fracaoVolumeSexta, fracaoVelocidadeSexta, lerConfig } from '../core/configuracoes';
import {
    URL_VOZ_NEURAL, montarPedidoVoz, estiloDaVoz, extrairAudio, agruparFrases, base64ParaBytes, decodificarAudio, pausaDepoisDoErro, ehWav,
} from '../core/vozNeural';
import {
    VOZ_AZURE_PADRAO, urlVozAzure, normalizarRegiaoAzure, montarSsmlAzure, cabecalhosAzure, pausaDepoisDoErroAzure, mensagemErroAzure,
} from '../core/vozAzure';
import { markdownParaTextoFalado } from '../core/markdownSexta';
import { dividirEmFrases, frasesNovas, restoParaFalar } from '../core/falaGradual';
import { registrarPedidoIA } from './cotaIA';

const ouvintes = new Set();
let pendentes = 0; // frases na fila do navegador
let geracao = 0; // muda a cada pararVoz(): frases de uma fala antiga não contam mais

const sintese = () => (typeof window !== 'undefined' && window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null);

// ---------- 🎙️ vozes naturais ----------
// Cada voz externa descansa sozinha depois de um erro (a outra continua valendo).
const descanso = { azure: 0, neural: 0 };
const ultimoErro = { azure: '', neural: '' }; // último erro de cada voz (a tela de Configurações explica a queda)
let vozAzureRecusada = ''; // timbre que a região recusou (400): passa a usar a Francisca
let contexto = null;     // AudioContext (criado na primeira fala)
let fonteAtual = null;   // trecho tocando agora (para o pararVoz cortar)
let controlador = null;  // cancela os pedidos ainda no ar quando a fala para
let fila = Promise.resolve();
let modoDaFala = null;   // 'neural' | 'navegador': decidido na primeira frase de cada fala
let primeiraDaFala = true;

const classeAudio = () => (typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext || null) : null);
const configDaMesa = () => { try { return useStore.getState().sextaFeiraConfig || {}; } catch (e) { return {}; } };
// 🎭 A voz da persona da fala (core/personasIA.js): a BB tem voz própria; a Sexta-Feira usa a das Configurações.
// Cada fala fixa a persona quando começa (falar / comecarFalaGradual): trocar no meio não muda a voz do resto.
let personaDaFala = null;
function personaDoMomento() {
    try { const st = useStore.getState(); return personaAtiva({ isMestre: st.isMestre, escolhida: st.personaIAEscolhida }); } catch (e) { return 'sexta'; }
}
function vozesAgora(c) {
    return vozesDaPersona(personaDaFala || personaDoMomento(), { vozAzure: c.vozAzureNome, vozNeural: c.vozNeuralNome });
}
const chaveGemini = () => String(configDaMesa().chaveGemini || '').trim();
const credenciaisAzure = () => {
    const c = configDaMesa();
    return { chave: String(c.chaveAzure || '').trim(), regiao: normalizarRegiaoAzure(c.regiaoAzure) };
};

function vozPronta(tipo) {
    if (!classeAudio() || typeof fetch !== 'function' || Date.now() < descanso[tipo]) return false;
    if (tipo === 'azure') { const c = credenciaisAzure(); return !!(c.chave && c.regiao); }
    return !!chaveGemini();
}

// Vozes naturais que podem falar agora, na ordem de tentativa: a escolhida nas Configurações primeiro.
export function ordemDasVozes(c = lerConfig()) {
    if (c.vozSexta === 'navegador') return [];
    const ordem = c.vozSexta === 'neural' ? ['neural', 'azure'] : ['azure', 'neural'];
    return ordem.filter(vozPronta);
}

// Alguma voz natural pode ser usada agora? (opção ligada, chave cadastrada, navegador com áudio, sem estar descansando)
export function podeVozNeural() { return ordemDasVozes().length > 0; }

// Erros das vozes naturais (para a tela de Configurações explicar por que caiu em outra voz).
export const erroVozNeural = () => [ultimoErro.azure, ultimoErro.neural].filter(Boolean).join(' ');

// O plano grátis do Azure aceita poucos pedidos ao mesmo tempo: no máximo 2 no ar, o resto espera a vez (na ordem).
// A espera tem prazo próprio (PRAZO_VEZ_AZURE_MS) e acaba se a fala for cortada: o trecho sai em outra voz em vez de esperar
// para sempre atrás de pedidos lentos. Devolve true = pegou a vez (precisa liberarAzure depois); false = desistiu.
const MAX_AZURE_NO_AR = 2;
export const PRAZO_VEZ_AZURE_MS = 15000;
let azureNoAr = 0;
const esperandoAzure = [];
function vezDoAzure(sinal) {
    if (azureNoAr < MAX_AZURE_NO_AR) { azureNoAr++; return Promise.resolve(true); }
    if (sinal && sinal.aborted) return Promise.resolve(false);
    return new Promise((resolver) => {
        let timer = null;
        const sair = (pegou) => {
            clearTimeout(timer);
            if (sinal) sinal.removeEventListener('abort', desistir);
            resolver(pegou);
        };
        const vez = () => sair(true);
        // Sai da fila antes de responder: liberarAzure nunca entrega a vez a quem já desistiu.
        function desistir() {
            const i = esperandoAzure.indexOf(vez);
            if (i >= 0) esperandoAzure.splice(i, 1);
            sair(false);
        }
        esperandoAzure.push(vez);
        timer = setTimeout(desistir, PRAZO_VEZ_AZURE_MS);
        if (sinal) sinal.addEventListener('abort', desistir, { once: true });
    });
}
function liberarAzure() {
    const proximo = esperandoAzure.shift();
    if (proximo) proximo(); else azureNoAr = Math.max(0, azureNoAr - 1);
}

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

// Pede o áudio de um trecho a UMA voz externa. Devolve { taxa, amostras } ou null.
// Tem prazo próprio: uma rede travada nunca prende a fila (nem o modo chamada do microfone, que espera o 'fim').
async function pedirAudioDe(tipo, texto, sinal, minha, vozForcada = '') {
    if (Date.now() < descanso[tipo]) return null;
    const c = lerConfig();
    const nomeVoz = tipo === 'azure' ? 'voz da Microsoft' : 'voz neural';
    const prazo = typeof AbortController === 'function' ? new AbortController() : null;
    const cancelarPorFora = () => prazo?.abort();
    if (sinal) { if (sinal.aborted) return null; sinal.addEventListener('abort', cancelarPorFora, { once: true }); }
    let timer = null; // o prazo só começa a contar quando o pedido sai (não durante a espera da vez)
    // Erro de uma fala que já foi cortada não conta (não pausa a voz de quem vem depois).
    const valeErro = () => minha === geracao && !(sinal && sinal.aborted);
    const falhou = (ms, texto) => { if (valeErro()) { descanso[tipo] = Date.now() + ms; ultimoErro[tipo] = texto; } return null; };
    let vozAzure = '';
    let naFila = false;
    try {
        let pedido;
        if (tipo === 'azure') {
            // Fila cheia demais (ou a fala foi cortada): este trecho vai para a próxima voz, sem pausar a da Microsoft.
            if (!(await vezDoAzure(sinal))) {
                if (valeErro()) ultimoErro.azure = 'A voz da Microsoft está ocupada: alguns trechos saíram em outra voz.';
                return null;
            }
            naFila = true;
            if (!valeErro()) return null;
        }
        if (prazo) timer = setTimeout(() => prazo.abort(), PRAZO_AUDIO_MS);
        if (tipo === 'azure') {
            const { chave, regiao } = credenciaisAzure();
            const vozDaVez = vozesAgora(c).azure;
            vozAzure = vozForcada || (vozDaVez === vozAzureRecusada ? VOZ_AZURE_PADRAO : vozDaVez);
            pedido = fetch(urlVozAzure(regiao), {
                method: 'POST', headers: cabecalhosAzure(chave),
                body: montarSsmlAzure({ texto, voz: vozAzure, velocidade: fracaoVelocidadeSexta(c) }),
                signal: prazo?.signal,
            });
        } else {
            registrarPedidoIA('voz');
            pedido = fetch(URL_VOZ_NEURAL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chaveGemini() },
                body: JSON.stringify(montarPedidoVoz({ texto, voz: vozesAgora(c).neural, estilo: estiloDaVoz(fracaoVelocidadeSexta(c)) })),
                signal: prazo?.signal,
            });
        }
        // O pedido original pode rejeitar depois da corrida: sem aviso de rejeição solta.
        if (prazo) pedido.catch(() => {});
        // Garante o prazo mesmo se o fetch ignorar o sinal de cancelamento (promessa que nunca resolve não prende a fila).
        const resp = prazo ? await Promise.race([pedido, new Promise((_, rejeitar) => {
            prazo.signal.addEventListener('abort', () => rejeitar(Object.assign(new Error('Pedido cancelado.'), { name: 'AbortError' })), { once: true });
        })]) : await pedido;
        if (!resp.ok) {
            if (tipo === 'azure') {
                // Timbre que a região não tem: tenta de novo na Francisca (e lembra para as próximas falas).
                if (resp.status === 400 && vozAzure !== VOZ_AZURE_PADRAO && !vozForcada && valeErro()) {
                    if (timer) clearTimeout(timer);
                    try { resp.body?.cancel?.(); } catch (e) { /* sem corpo */ }
                    liberarAzure();
                    naFila = false;
                    const deNovo = await pedirAudioDe(tipo, texto, sinal, minha, VOZ_AZURE_PADRAO);
                    // Só marca o timbre como recusado se a Francisca deu certo (senão o problema era outro).
                    if (deNovo) vozAzureRecusada = vozAzure;
                    return deNovo;
                }
                try { resp.body?.cancel?.(); } catch (e) { /* sem corpo */ }
                return falhou(pausaDepoisDoErroAzure(resp.status), `Voz da Microsoft indisponível (${resp.status}: ${mensagemErroAzure(resp.status)}). Usando outra voz por enquanto.`);
            }
            let msg = '';
            try { msg = (await resp.json())?.error?.message || ''; } catch (e) { /* corpo sem JSON */ }
            return falhou(pausaDepoisDoErro(resp.status, msg), `Voz neural indisponível (${resp.status}${msg ? `: ${msg}` : ''}). Usando outra voz por enquanto.`);
        }
        let decodificado = null;
        if (tipo === 'azure') {
            const bytes = new Uint8Array(await resp.arrayBuffer());
            // Só WAV de verdade: outra coisa tocaria como chiado.
            decodificado = ehWav(bytes) ? decodificarAudio(bytes, 'audio/wav') : null;
        } else {
            const audio = extrairAudio(await resp.json());
            decodificado = audio ? decodificarAudio(base64ParaBytes(audio.data), audio.mimeType) : null;
        }
        if (!decodificado || !decodificado.amostras.length) {
            return falhou(tipo === 'azure' ? pausaDepoisDoErroAzure(0) : pausaDepoisDoErro(0), `A ${nomeVoz} respondeu sem áudio. Usando outra voz por enquanto.`);
        }
        ultimoErro[tipo] = '';
        return decodificado;
    } catch (err) {
        // Abortado aqui sem ninguém ter parado a fala = estourou o prazo.
        return falhou(tipo === 'azure' ? pausaDepoisDoErroAzure(0) : pausaDepoisDoErro(0), err?.name === 'AbortError'
            ? `A ${nomeVoz} demorou demais. Usando outra voz por enquanto.`
            : `Sem conexão com a ${nomeVoz}. Usando outra voz por enquanto.`);
    } finally {
        if (timer) clearTimeout(timer);
        if (sinal) sinal.removeEventListener('abort', cancelarPorFora);
        if (naFila) liberarAzure();
    }
}

// Pede o áudio de um trecho: a voz preferida e, se ela falhar, a outra. null = o trecho sai na voz do navegador.
async function pedirAudio(texto, sinal, minha) {
    for (const tipo of ordemDasVozes()) {
        if (minha !== geracao || (sinal && sinal.aborted)) return null;
        const audio = await pedirAudioDe(tipo, texto, sinal, minha);
        if (audio) return audio;
    }
    return null;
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

// 🔍 Teste da voz da Microsoft com a chave e a região digitadas (antes de salvar): fala uma frase e devolve
// { ok: true } ou { ok: false, erro } com o motivo em português.
export async function testarVozAzure({ chave, regiao, voz = VOZ_AZURE_PADRAO } = {}) {
    const url = urlVozAzure(regiao);
    if (!String(chave || '').trim()) return { ok: false, erro: 'Cole a chave do recurso de Fala.' };
    if (!url) return { ok: false, erro: 'Região inválida. Use o nome que aparece em "Local/Região", ex.: brazilsouth ou eastus.' };
    if (!classeAudio() || typeof fetch !== 'function') return { ok: false, erro: 'Este navegador não consegue tocar áudio.' };
    pararVoz();
    const minha = geracao;
    const prazo = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = prazo ? setTimeout(() => prazo.abort(), PRAZO_AUDIO_MS) : null;
    try {
        const resp = await fetch(url, {
            method: 'POST', headers: cabecalhosAzure(chave), signal: prazo?.signal,
            body: montarSsmlAzure({ texto: 'Chefe, voz natural conectada. Agora eu falo assim o tempo todo.', voz, velocidade: fracaoVelocidadeSexta() }),
        });
        if (!resp.ok) return { ok: false, erro: `O Azure recusou: ${mensagemErroAzure(resp.status)}.` };
        const bytes = new Uint8Array(await resp.arrayBuffer());
        const audio = ehWav(bytes) ? decodificarAudio(bytes, 'audio/wav') : null;
        if (!audio || !audio.amostras.length) return { ok: false, erro: 'O Azure respondeu sem áudio.' };
        // Chave nova funcionando: a voz da Microsoft não precisa mais descansar.
        descanso.azure = 0;
        ultimoErro.azure = '';
        vozAzureRecusada = '';
        const tocou = await tocar(audio, minha);
        return tocou ? { ok: true } : { ok: false, erro: 'A chave funciona, mas o navegador não deixou tocar o som. Clique na página e tente de novo.' };
    } catch (err) {
        return { ok: false, erro: err?.name === 'AbortError' ? 'O Azure demorou demais para responder.' : 'Sem conexão com o Azure (confira a região).' };
    } finally {
        if (timer) clearTimeout(timer);
    }
}

// Fala um texto (markdown) do começo, calando o que estava sendo falado.
// `opcoes.persona`: de quem é a fala (ex.: reouvir uma resposta antiga da Sexta-Feira com a BB escolhida). Sem ela, a do momento.
export function falar(texto, opcoes = {}) {
    pararVoz();
    personaDaFala = (opcoes && opcoes.persona) || personaDoMomento();
    const frases = dividirEmFrases(markdownParaTextoFalado(texto));
    if (!temVoz() || !frases.length) { avisar('fim'); return false; }
    enfileirar(frases);
    return true;
}

// Fala enquanto a resposta chega. `acrescentar(parcial)` a cada pedaço do streaming; `terminar(final)` no fim.
export function comecarFalaGradual(opcoes = {}) {
    pararVoz();
    personaDaFala = (opcoes && opcoes.persona) || personaDoMomento();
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
