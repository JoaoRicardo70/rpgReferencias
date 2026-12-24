// ==========================================
// Chamada ao Gemini direto do navegador (a Sexta-Feira não tem mais Cloud Function: o projeto
// está no plano gratuito do Firebase). A chave é a que o Mestre cadastra na mesa
// (mesas/{mesaId}/sextaFeira/config/chaveGemini) — uma chave gratuita do Google AI Studio.
// Vai no cabeçalho, nunca na URL.
//
// 🛠️ Com `ferramentas` ({ declaracoes, executar }), roda o ciclo de function calling: o Gemini
// pede uma ou mais ferramentas (core/sextaFeiraFerramentas.js), o navegador executa e devolve o
// resultado, até ele responder em texto (no máximo MAX_RODADAS_FERRAMENTAS pedidos).
//
// 👁️ Uma ferramenta pode devolver fotos em `__imagens` ([{ mimeType, data }], ex.: olhar_a_tela): elas vão dentro da
// resposta da ferramenta (functionResponse.parts, Gemini 3+). Se o modelo recusar (400), vão como partes soltas no
// mesmo turno; se recusar de novo, saem e ela é avisada de que não conseguiu ver.
// ==========================================
import { MODELO_GEMINI_PADRAO } from '../core/sextaFeira';
import { escolherModeloSubstituto } from '../core/modelosGemini';
import { parteDeImagem } from '../core/visaoSexta';
import { pensamentoLongo, TEMPO_LIMITE_PROFUNDO_MS, erroDePensamento } from '../core/raciocinioSexta';

export const CHAVE_IMAGENS_FERRAMENTA = '__imagens';
const MAX_IMAGENS_POR_FERRAMENTA = 3;

// Tira as fotos do resultado de uma ferramenta: { resto (o que vai como JSON), imagens }.
export function separarImagens(resultado) {
    if (!resultado || typeof resultado !== 'object' || !Array.isArray(resultado[CHAVE_IMAGENS_FERRAMENTA])) return { resto: resultado, imagens: [] };
    const { [CHAVE_IMAGENS_FERRAMENTA]: imagens, ...resto } = resultado;
    return { resto, imagens: imagens.filter(i => i && typeof i.data === 'string' && i.data && typeof i.mimeType === 'string').slice(0, MAX_IMAGENS_POR_FERRAMENTA) };
}

// Partes do turno de respostas das ferramentas, conforme o jeito de mandar as fotos: 'dentro' | 'solta' | 'sem'.
export function partesDasRespostas(respostas, modo = 'dentro') {
    const partes = [];
    const soltas = [];
    (respostas || []).forEach(({ fr, imagens = [] }) => {
        const functionResponse = { ...fr };
        if (imagens.length && modo === 'dentro') functionResponse.parts = imagens.map(parteDeImagem).filter(Boolean);
        if (imagens.length && modo === 'solta') soltas.push(...imagens.map(parteDeImagem).filter(Boolean));
        if (imagens.length && modo === 'sem') {
            const anterior = fr.response?.resultado;
            const base = anterior && typeof anterior === 'object' ? anterior : { resultado: anterior ?? null };
            functionResponse.response = { resultado: { ...base, aviso: 'A imagem não chegou (este modelo não aceitou fotos): diga que não conseguiu ver a tela.' } };
        }
        partes.push({ functionResponse });
    });
    return [...partes, ...soltas];
}

const URL_BASE_GEMINI = 'https://generativelanguage.googleapis.com/v1beta/models';
const TEMPO_LIMITE_MS = 60000;
export const MAX_RODADAS_FERRAMENTAS = 5;
// 🔁 Falha passageira do Gemini (5xx, "instável"): a mesma rodada é pedida de novo algumas vezes antes de virar erro na conversa.
// Só a rodada que falhou é refeita (as ferramentas que já rodaram, como abrir_na_tela, não rodam de novo).
export const MAX_TENTATIVAS_INSTAVEL = 2;
export const ESPERA_INSTAVEL_MS = 800;

// Mensagem amigável pra cada falha conhecida da API.
export function traduzirErroGemini(status, mensagemApi = '') {
    const msg = String(mensagemApi || '').toLowerCase();
    if (status === 429) return 'A cota gratuita do Gemini acabou por agora. Tente de novo em alguns minutos.';
    if (status === 400 && msg.includes('api key')) return 'A chave do Gemini em uso é inválida (confira 🔑 Sua chave em ⚙️ Config, ou avise o Mestre se for a da mesa).';
    if (status === 400) return 'O Gemini recusou o pedido (mensagem ou anexo grande demais, ou modelo incompatível).';
    if (status === 403) return 'A chave do Gemini recusou este pedido (chave sem permissão ou restrita a outro site).';
    if (status === 404) return 'O modelo de IA configurado saiu do ar e não achei outro para esta chave. Toque em 🔍 Testar minha chave em ⚙️ Config e escolha um modelo da lista.';
    if (status >= 500) return 'O Gemini está instável agora. Tente de novo em instantes.';
    return 'Não consegui falar com o Gemini. Verifique a conexão e tente de novo.';
}

// fetch com tempo limite + JSON + erros traduzidos.
// sinalExterno: AbortSignal de quem chamou (botão Cancelar); aborta o pedido e vira um erro { cancelado: true }.
function erroCancelado() { const e = new Error('Leitura cancelada.'); e.cancelado = true; return e; }
// Erro da API com o status junto (o ciclo de ferramentas decide se tenta de novo sem as fotos).
function erroDaApi(status, mensagemApi) { const e = new Error(traduzirErroGemini(status, mensagemApi)); e.status = status; e.mensagemApi = String(mensagemApi || ''); return e; }
async function requisitar(fetchImpl, url, init, sinalExterno = null, tempoLimite = TEMPO_LIMITE_MS) {
    if (sinalExterno?.aborted) throw erroCancelado();
    const controle = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const aoCancelar = () => { if (controle) controle.abort(); };
    if (sinalExterno && controle) sinalExterno.addEventListener('abort', aoCancelar, { once: true });
    const timer = controle ? setTimeout(() => controle.abort(), tempoLimite) : null;
    // Cancelar e tempo limite valem também enquanto o corpo da resposta é lido.
    try {
        let resposta;
        try {
            resposta = await fetchImpl(url, { ...init, signal: controle?.signal });
        } catch (err) {
            if (sinalExterno?.aborted) throw erroCancelado();
            if (err?.name === 'AbortError') throw new Error('O Gemini demorou demais para responder. Tente de novo.');
            throw new Error('Não consegui falar com o Gemini. Verifique a conexão e tente de novo.');
        }
        let dados = null;
        try { dados = await resposta.json(); } catch (e) {
            if (sinalExterno?.aborted) throw erroCancelado();
            if (controle?.signal.aborted) throw new Error('O Gemini demorou demais para responder. Tente de novo.');
            dados = null;
        }
        if (!resposta.ok) throw erroDaApi(resposta.status, dados?.error?.message);
        return dados;
    } finally {
        if (timer) clearTimeout(timer);
        if (sinalExterno) sinalExterno.removeEventListener('abort', aoCancelar);
    }
}

function textoDaResposta(dados) {
    return (dados?.candidates?.[0]?.content?.parts || [])
        .filter(p => p && !p.thought)
        .map(p => (typeof p?.text === 'string' ? p.text : ''))
        .join('')
        .trim();
}

function erroSemTexto(dados) {
    const motivo = dados?.candidates?.[0]?.finishReason;
    if (dados?.promptFeedback?.blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION'].includes(motivo)) {
        return new Error('O Gemini se recusou a responder essa mensagem (filtro de segurança).');
    }
    return new Error('O Gemini respondeu vazio. Tente reformular a mensagem.');
}

// 📡 STREAMING (streamGenerateContent?alt=sse): cada pedaço chega como uma linha "data: {...}"
// com o mesmo formato da resposta normal. Junta as partes numa resposta completa (pra o ciclo de
// ferramentas funcionar igual) e avisa `aoPedaco` a cada pedaço. O tempo limite recomeça a cada
// pedaço recebido (conta tempo parado, não o total).
async function requisitarStream(fetchImpl, url, init, aoPedaco, tempoLimite = TEMPO_LIMITE_MS) {
    const controle = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer = null;
    const armar = () => { if (!controle) return; if (timer) clearTimeout(timer); timer = setTimeout(() => controle.abort(), tempoLimite); };
    armar();
    try {
        let resposta;
        try {
            resposta = await fetchImpl(url, { ...init, signal: controle?.signal });
        } catch (err) {
            if (err?.name === 'AbortError') throw new Error('O Gemini demorou demais para responder. Tente de novo.');
            throw new Error('Não consegui falar com o Gemini. Verifique a conexão e tente de novo.');
        }
        if (!resposta.ok) {
            let dados = null;
            try { dados = await resposta.json(); } catch (e) { dados = null; }
            throw erroDaApi(resposta.status, dados?.error?.message);
        }
        const processarLinha = (linha) => {
            const l = linha.trim();
            if (!l.startsWith('data:')) return;
            const json = l.slice(5).trim();
            if (!json || json === '[DONE]') return;
            let pedaco = null;
            try { pedaco = JSON.parse(json); } catch (e) { return; }
            if (pedaco?.error) throw erroDaApi(Number(pedaco.error.code) || 500, pedaco.error.message);
            aoPedaco(pedaco);
        };
        const leitor = resposta.body && typeof resposta.body.getReader === 'function' ? resposta.body.getReader() : null;
        try {
            if (!leitor) {
                String(await resposta.text()).split('\n').forEach(processarLinha);
                return;
            }
            const decodificador = new TextDecoder();
            let buffer = '';
            for (;;) {
                const { done, value } = await leitor.read();
                if (done) break;
                armar();
                buffer += decodificador.decode(value, { stream: true });
                let idx;
                while ((idx = buffer.indexOf('\n')) >= 0) {
                    processarLinha(buffer.slice(0, idx));
                    buffer = buffer.slice(idx + 1);
                }
            }
            buffer += decodificador.decode();
            if (buffer) processarLinha(buffer);
        } catch (err) {
            if (leitor) { try { leitor.cancel().catch(() => {}); } catch (e) { /* já fechado */ } }
            if (err?.name === 'AbortError') throw new Error('O Gemini parou de responder no meio. Tente de novo.');
            throw err;
        }
    } finally {
        if (timer) clearTimeout(timer);
    }
}

// Com `aoReceberTexto(textoParcial)`, usa streaming e vai mostrando a resposta enquanto ela é
// escrita (a cada rodada de ferramentas o texto parcial recomeça).
// configuracaoGeracao: generationConfig da API (ex.: { responseMimeType: 'application/json' } pede a saída em JSON).
// sinal: AbortSignal para cancelar (só nas chamadas sem streaming).
// aoProgresso(evento): { tipo: 'rodada', rodada, max } a cada ida ao Gemini e { tipo: 'ferramenta', nome } antes de cada
// ferramenta (barra de progresso, core/progressoSexta.js). Um erro dentro dele nunca derruba a resposta.
// maxRodadas: quantas idas com ferramentas cabem nesta resposta (core/raciocinioSexta.js: mais num pedido profundo).
// Se o modelo recusar o thinkingConfig (400 que fala de "thinking"), a mesma rodada é refeita sem ele.
// 🔁 Modelo que saiu do ar (404): a Sexta pergunta à própria chave quais modelos existem, troca por um substituto
// (core/modelosGemini.js), tenta de novo uma vez e avisa quem escuta (hooks/useSextaFeiraMesa.js grava a troca na config).
// Na mesma sessão, o substituto já escolhido é usado direto, sem listar de novo.
const substitutosDeModelo = new Map();
const ouvintesTrocaModelo = new Set();
export function aoTrocarModeloGemini(fn) { ouvintesTrocaModelo.add(fn); return () => ouvintesTrocaModelo.delete(fn); }
export function esquecerSubstitutosDeModelo() { substitutosDeModelo.clear(); }

export async function chamarGemini(opcoes = {}) {
    const pedido = String(opcoes.modelo || MODELO_GEMINI_PADRAO).trim() || MODELO_GEMINI_PADRAO;
    const chaveCache = `${opcoes.chave || ''}|${pedido}`;
    const jaTrocado = substitutosDeModelo.get(chaveCache);
    const emUso = jaTrocado || pedido;
    try {
        return await chamarGeminiNoModelo({ ...opcoes, modelo: emUso });
    } catch (e) {
        if (!e || e.status !== 404 || !opcoes.chave || opcoes.semTrocarModelo) throw e;
        let ids;
        try { ids = (await listarModelosGemini({ chave: opcoes.chave, fetchImpl: opcoes.fetchImpl || fetch })).map(m => m.id); } catch (erroLista) { throw e; }
        // O modelo ainda aparece para esta chave: o 404 era outra coisa, então não troca nada.
        if (ids.includes(emUso)) throw e;
        const substituto = escolherModeloSubstituto(ids, emUso);
        if (!substituto) throw e;
        // Só guarda e avisa a troca depois que o substituto respondeu de verdade.
        const resultado = await chamarGeminiNoModelo({ ...opcoes, modelo: substituto });
        substitutosDeModelo.set(chaveCache, substituto);
        ouvintesTrocaModelo.forEach((fn) => { try { fn({ antigo: pedido, novo: substituto, chave: opcoes.chave }); } catch (x) { /* quem escuta não derruba a resposta */ } });
        return resultado;
    }
}

async function chamarGeminiNoModelo({ chave, modelo, systemInstruction, contents, ferramentas = null, aoReceberTexto = null, configuracaoGeracao = null, sinal = null, fetchImpl = fetch, esperaInstavelMs = ESPERA_INSTAVEL_MS, aoProgresso = null, maxRodadas = MAX_RODADAS_FERRAMENTAS }) {
    const limiteRodadas = Math.max(1, Math.min(12, Math.floor(Number(maxRodadas) || MAX_RODADAS_FERRAMENTAS)));
    let geracao = configuracaoGeracao && typeof configuracaoGeracao === 'object' ? { ...configuracaoGeracao } : null;
    if (!chave) throw new Error('A Sexta-Feira ainda não foi configurada para você: ponha a sua chave do Gemini em ⚙️ Config (🔑 Sua chave) ou peça ao Mestre para emprestar a da mesa.');
    const nomeModelo = String(modelo || MODELO_GEMINI_PADRAO).trim() || MODELO_GEMINI_PADRAO;
    const url = `${URL_BASE_GEMINI}/${encodeURIComponent(nomeModelo)}:generateContent`;
    const urlStream = `${URL_BASE_GEMINI}/${encodeURIComponent(nomeModelo)}:streamGenerateContent?alt=sse`;
    const usarFerramentas = !!(ferramentas && Array.isArray(ferramentas.declaracoes) && ferramentas.declaracoes.length && typeof ferramentas.executar === 'function');
    const conversa = [...(contents || [])];
    // 👁️ Turnos de respostas com fotos (para remontar se o modelo recusar o jeito de mandar).
    const turnosComImagem = [];
    let modoImagem = 'dentro';
    let tentativasInstavel = 0;
    const avisarProgresso = (evento) => { if (typeof aoProgresso === 'function') { try { aoProgresso(evento); } catch (e) { /* só a barra */ } } };

    for (let rodada = 0; rodada <= limiteRodadas; rodada++) {
        avisarProgresso({ tipo: 'rodada', rodada, max: limiteRodadas });
        const corpo = { systemInstruction: { parts: [{ text: systemInstruction || '' }] }, contents: conversa };
        if (geracao && Object.keys(geracao).length) corpo.generationConfig = geracao;
        // Na última rodada não oferece mais ferramentas: força a resposta em texto.
        if (usarFerramentas && rodada < limiteRodadas) corpo.tools = [{ functionDeclarations: ferramentas.declaracoes }];

        const init = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
            body: JSON.stringify(corpo),
        };
        // Pensando a fundo o modelo pode ficar calado mais tempo antes do primeiro pedaço.
        const tempoLimite = pensamentoLongo(geracao) ? TEMPO_LIMITE_PROFUNDO_MS : TEMPO_LIMITE_MS;
        let dados;
        // Algum texto desta rodada já apareceu na tela (aí não dá para refazer a rodada sem repetir o que foi mostrado/falado).
        let textoMostrado = false;
        try {
            if (typeof aoReceberTexto === 'function') {
                const partesJuntas = [];
                let textoRodada = '';
                let finishReason;
                let promptFeedback;
                aoReceberTexto('');
                await requisitarStream(fetchImpl, urlStream, init, (pedaco) => {
                    const cand = pedaco?.candidates?.[0];
                    if (pedaco?.promptFeedback) promptFeedback = pedaco.promptFeedback;
                    if (cand?.finishReason) finishReason = cand.finishReason;
                    (cand?.content?.parts || []).forEach((p) => {
                        if (!p) return;
                        partesJuntas.push(p);
                        if (typeof p.text === 'string' && !p.thought) { textoRodada += p.text; if (p.text) textoMostrado = true; aoReceberTexto(textoRodada); }
                    });
                }, tempoLimite);
                dados = { candidates: [{ content: { role: 'model', parts: partesJuntas }, ...(finishReason ? { finishReason } : {}) }], ...(promptFeedback ? { promptFeedback } : {}) };
            } else {
                dados = await requisitar(fetchImpl, url, init, sinal, tempoLimite);
            }
        } catch (err) {
            // 🧠 O modelo não aceita esse thinkingConfig: segue sem ele (o padrão do modelo), na mesma rodada.
            if (!textoMostrado && geracao?.thinkingConfig && erroDePensamento(err?.status, err?.mensagemApi || err?.message)) {
                const { thinkingConfig, ...resto } = geracao;
                geracao = resto;
                rodada--;
                continue;
            }
            // O modelo recusou as fotos da ferramenta: tenta o próximo jeito (soltas → sem) nesta mesma rodada.
            if (err?.status === 400 && turnosComImagem.length && modoImagem !== 'sem') {
                modoImagem = modoImagem === 'dentro' ? 'solta' : 'sem';
                turnosComImagem.forEach((t) => { conversa[t.idx] = { role: 'user', parts: partesDasRespostas(t.respostas, modoImagem) }; });
                rodada--;
                continue;
            }
            // Gemini instável (5xx): espera um pouco e pede a mesma rodada de novo.
            if (err?.status >= 500 && !textoMostrado && tentativasInstavel < MAX_TENTATIVAS_INSTAVEL && !sinal?.aborted) {
                tentativasInstavel++;
                if (esperaInstavelMs > 0) await new Promise(r => setTimeout(r, esperaInstavelMs * tentativasInstavel));
                if (sinal?.aborted) throw erroCancelado();
                rodada--;
                continue;
            }
            throw err;
        }
        tentativasInstavel = 0;

        const partes = dados?.candidates?.[0]?.content?.parts || [];
        // Na última rodada (sem ferramentas oferecidas) qualquer functionCall é ignorado e vale o texto.
        const podeUsarFerramentas = usarFerramentas && rodada < limiteRodadas;
        const chamadas = podeUsarFerramentas ? partes.filter(p => p && p.functionCall && p.functionCall.name) : [];
        if (chamadas.length === 0) {
            const texto = textoDaResposta(dados);
            if (!texto) throw erroSemTexto(dados);
            return texto;
        }

        // Devolve o turno do modelo intacto (inclui as thoughtSignature dos modelos novos) e as respostas.
        conversa.push({ role: 'model', parts: partes });
        const respostas = [];
        for (const parte of chamadas) {
            const { name, args, id } = parte.functionCall;
            avisarProgresso({ tipo: 'ferramenta', nome: name, quantidade: Array.isArray(args?.itens) ? args.itens.length : 1 });
            let resultado;
            try { resultado = await ferramentas.executar(name, args || {}); } catch (err) { resultado = { erro: err?.message || 'Falha na ferramenta.' }; }
            const { resto, imagens } = separarImagens(resultado);
            respostas.push({ fr: { ...(id ? { id } : {}), name, response: { resultado: resto ?? null } }, imagens });
        }
        conversa.push({ role: 'user', parts: partesDasRespostas(respostas, modoImagem) });
        if (respostas.some(r => r.imagens.length)) turnosComImagem.push({ idx: conversa.length - 1, respostas });
    }
    throw new Error('A Sexta-Feira se perdeu consultando os dados. Tente perguntar de outro jeito.');
}

// Modelos de texto que esta chave pode usar (para o Mestre escolher na Config).
export async function listarModelosGemini({ chave, fetchImpl = fetch }) {
    if (!chave) throw new Error('Cole a chave do Gemini antes de testar.');
    const dados = await requisitar(fetchImpl, `${URL_BASE_GEMINI}?pageSize=200`, {
        method: 'GET',
        headers: { 'x-goog-api-key': chave },
    });
    const ignorar = /(image|tts|live|embedding|transcribe|audio|vision|aqa|imagen|veo)/i;
    return (Array.isArray(dados?.models) ? dados.models : [])
        .filter(m => m && typeof m.name === 'string' && (m.supportedGenerationMethods || []).includes('generateContent'))
        .map(m => ({ id: m.name.replace(/^models\//, ''), nome: m.displayName || m.name.replace(/^models\//, '') }))
        .filter(m => m.id.startsWith('gemini') && !ignorar.test(m.id))
        .sort((x, y) => y.id.localeCompare(x.id, 'en', { numeric: true }));
}
