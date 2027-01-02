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
import { escolherModeloSubstituto, classificarLimite, esgotadoAte, ordenarAlternativas, fimDoDiaPacifico } from '../core/modelosGemini';
import { parteDeImagem } from '../core/visaoSexta';
import { pensamentoLongo, TEMPO_LIMITE_PROFUNDO_MS, erroDePensamento } from '../core/raciocinioSexta';

import { marcarSemCota, liberarCota, registrarPedidoIA } from './cotaIA';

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
// 🔁 Falha passageira do Gemini (5xx, "instável"): a mesma rodada é pedida de novo algumas vezes antes de virar erro na conversa,
// com espera crescente (0,8 s, 1,6 s, 3,2 s). Só a rodada que falhou é refeita (as ferramentas que já rodaram, como
// abrir_na_tela, não rodam de novo). Se o modelo continuar sobrecarregado, chamarGemini passa a pergunta para outro modelo
// da chave (como na cota esgotada) e deixa o instável de lado por alguns minutos.
export const MAX_TENTATIVAS_INSTAVEL = 3;
export const ESPERA_INSTAVEL_MS = 800;
// Espera usada quando quem chama não diz outra (testes de quem usa chamarGemini por baixo zeram para não esperar de verdade).
let esperaPadraoInstavel = ESPERA_INSTAVEL_MS;
export function definirEsperaPadraoInstavel(ms = ESPERA_INSTAVEL_MS) { esperaPadraoInstavel = Math.max(0, Number(ms) || 0); }
// 📶 Queda de rede (o pedido nem chegou ao Google, comum no celular): espera a internet voltar e tenta de novo.
export const MAX_TENTATIVAS_REDE = 2;
export const ESPERA_ONLINE_MAX_MS = 20000;
// ✂️ Resposta cortada no meio (a conexão caiu com parte do texto já na tela): pede para ela continuar de onde parou, sem
// repetir o que já apareceu (e foi falado). No máximo estas vezes por resposta.
export const MAX_CONTINUACOES = 2;
export const INSTRUCAO_CONTINUAR = '[A conexão caiu no meio da sua resposta.] Continue EXATAMENTE de onde parou, sem repetir nada do que já escreveu, sem recomeçar a frase e sem comentar a queda.';
const TEMPO_MODELO_INSTAVEL_MS = 3 * 60 * 1000;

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
// Falhas sem resposta da API: `rede` (o pedido não saiu ou a conexão caiu), `tempo` (passou do tempo limite sem nada chegar)
// e `cortado` (o stream parou no meio). Rede e corte são tentados de novo; tempo limite não (já se esperou demais).
function erroDeRede(msg = 'Não consegui falar com o Gemini. Verifique a conexão e tente de novo.') { const e = new Error(msg); e.rede = true; return e; }
function erroDeTempo(msg = 'O Gemini demorou demais para responder. Tente de novo.') { const e = new Error(msg); e.tempo = true; return e; }
function erroCortado() { const e = new Error('O Gemini parou de responder no meio. Tente de novo.'); e.cortado = true; return e; }

const semRede = () => typeof navigator !== 'undefined' && navigator.onLine === false;
// Sem internet (navigator.onLine falso): espera o evento "online" (no máximo `maxMs`) antes de tentar de novo.
export function esperarOnline(maxMs = ESPERA_ONLINE_MAX_MS, sinal = null) {
    if (typeof navigator === 'undefined' || navigator.onLine !== false || typeof window === 'undefined' || typeof window.addEventListener !== 'function') return Promise.resolve();
    return new Promise((resolver) => {
        let timer = null;
        const fim = () => {
            window.removeEventListener('online', fim);
            if (sinal && typeof sinal.removeEventListener === 'function') sinal.removeEventListener('abort', fim);
            if (timer) clearTimeout(timer);
            resolver();
        };
        timer = setTimeout(fim, Math.max(0, maxMs));
        window.addEventListener('online', fim);
        if (sinal && typeof sinal.addEventListener === 'function') sinal.addEventListener('abort', fim, { once: true });
    });
}
// Espera que acaba antes se o pedido for cancelado (quem chama confere o sinal logo depois).
const dormir = (ms, sinal = null) => (ms > 0 && !sinal?.aborted ? new Promise((r) => {
    const fim = () => { clearTimeout(t); if (sinal && typeof sinal.removeEventListener === 'function') sinal.removeEventListener('abort', fim); r(); };
    const t = setTimeout(fim, ms);
    if (sinal && typeof sinal.addEventListener === 'function') sinal.addEventListener('abort', fim, { once: true });
}) : Promise.resolve());
// Falha passageira (vale tentar de novo): 5xx da API ou queda de rede.
export const ehFalhaPassageira = (err) => !!err && !err.cancelado && (Number(err.status) >= 500 || !!err.rede);
// Erro da API com o status junto (o ciclo de ferramentas decide se tenta de novo sem as fotos).
function erroDaApi(status, mensagemApi, detalhes = null) { const e = new Error(traduzirErroGemini(status, mensagemApi)); e.status = status; e.mensagemApi = String(mensagemApi || ''); if (Array.isArray(detalhes)) e.detalhesApi = detalhes; return e; }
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
            if (err?.name === 'AbortError') throw erroDeTempo();
            throw erroDeRede();
        }
        let dados = null;
        try { dados = await resposta.json(); } catch (e) {
            if (sinalExterno?.aborted) throw erroCancelado();
            if (controle?.signal.aborted) throw erroDeTempo();
            dados = null;
        }
        if (!resposta.ok) throw erroDaApi(resposta.status, dados?.error?.message, dados?.error?.details);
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
// `prazo` (opcional, { ms, podeDesistir }): quanto esperar pelo PRIMEIRO pedaço. Estourou: só desiste se houver outro modelo para
// assumir (podeDesistir, assíncrono; o pedido segue no ar enquanto isso); senão espera o resto do tempoLimite de sempre.
async function requisitarStream(fetchImpl, url, init, aoPedaco, tempoLimite = TEMPO_LIMITE_MS, prazo = null) {
    const controle = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer = null;
    const armar = (ms = tempoLimite) => { if (!controle) return; if (timer) clearTimeout(timer); timer = setTimeout(() => controle.abort(), ms); };
    let chegouAlgo = false;
    let encerrado = false;
    let desistiu = false;
    if (prazo && prazo.ms > 0 && prazo.ms < tempoLimite && controle) {
        timer = setTimeout(async () => {
            let pode = false;
            armar(tempoLimite - prazo.ms);
            try { pode = await prazo.podeDesistir(); } catch (e) { pode = false; }
            if (!pode || encerrado || chegouAlgo) return;
            desistiu = true;
            controle.abort();
        }, prazo.ms);
    } else armar();
    try {
        let resposta;
        try {
            resposta = await fetchImpl(url, { ...init, signal: controle?.signal });
        } catch (err) {
            if (err?.name === 'AbortError' || desistiu) throw erroDeTempo();
            throw erroDeRede();
        }
        if (!resposta.ok) {
            let dados = null;
            try { dados = await resposta.json(); } catch (e) { dados = null; }
            throw erroDaApi(resposta.status, dados?.error?.message, dados?.error?.details);
        }
        const processarLinha = (linha) => {
            const l = linha.trim();
            if (!l.startsWith('data:')) return;
            const json = l.slice(5).trim();
            if (!json || json === '[DONE]') return;
            let pedaco = null;
            try { pedaco = JSON.parse(json); } catch (e) { return; }
            if (pedaco?.error) throw erroDaApi(Number(pedaco.error.code) || 500, pedaco.error.message, pedaco.error.details);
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
                chegouAlgo = true;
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
            if (err?.name === 'AbortError') throw (!chegouAlgo && prazo ? erroDeTempo() : erroCortado());
            // A leitura do corpo falhou sem vir da API (conexão caiu no meio): passageira, com mensagem amigável.
            if (err && err.status === undefined && !err.rede && !err.tempo && !err.cortado) throw erroDeRede('A conexão com o Gemini caiu no meio da resposta. Tente de novo.');
            throw err;
        }
    } finally {
        encerrado = true;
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
const esgotados = new Map();           // `${chave}|${modelo}` -> até quando (cota esgotada)
const instaveis = new Map();           // `${chave}|${modelo}` -> até quando (sobrecarregado: 5xx mesmo depois de tentar de novo)
const listasDeModelos = new Map();     // chave -> { ids, em }
const ouvintesTrocaModelo = new Set();
export function aoTrocarModeloGemini(fn) { ouvintesTrocaModelo.add(fn); return () => ouvintesTrocaModelo.delete(fn); }
// Zera tudo o que a sessão aprendeu sobre modelos (substitutos, cotas esgotadas, listas de modelos guardadas).
export function esquecerSubstitutosDeModelo() { substitutosDeModelo.clear(); esgotados.clear(); instaveis.clear(); listasDeModelos.clear(); }

// ⏳ Cota esgotada (429): no plano grátis cada MODELO tem a sua cota. O modelo que esgotou fica de lado até a cota voltar
// (meia-noite do Pacífico se for a do dia; segundos se for por minuto) e a mesma pergunta vai para outro modelo da chave.
// Nada disso é gravado na config: amanhã volta a usar o modelo escolhido. `preferirLeve`: tarefas de fundo (transcrição
// da mesa) começam por um modelo lite, para não gastar a cota do modelo do chat.
const VALIDADE_LISTA_MS = 10 * 60 * 1000;
const MAX_MODELOS_POR_PEDIDO = 4;
const estaEsgotado = (chave, modelo, agora = Date.now()) => (esgotados.get(`${chave}|${modelo}`) || 0) > agora;
const estaInstavel = (chave, modelo, agora = Date.now()) => (instaveis.get(`${chave}|${modelo}`) || 0) > agora;
const disponivel = (chave, modelo) => !estaEsgotado(chave, modelo) && !estaInstavel(chave, modelo);

async function modelosDaChave(chave, fetchImpl, { atualizar = false } = {}) {
    const guardada = listasDeModelos.get(chave);
    if (!atualizar && guardada && Date.now() - guardada.em < VALIDADE_LISTA_MS) return guardada.ids;
    const ids = (await listarModelosGemini({ chave, fetchImpl: fetchImpl || fetch })).map(m => m.id);
    listasDeModelos.set(chave, { ids, em: Date.now() });
    return ids;
}

// Mensagem de quando TODOS os modelos da chave esgotaram: diz a hora em que a cota volta.
function erroSemCota(original, ateDestaPergunta, chave = '') {
    // A volta mais cedo entre TODOS os modelos desta chave marcados como esgotados (não só os desta pergunta).
    let ate = ateDestaPergunta || 0;
    const agora = Date.now();
    esgotados.forEach((fim, k) => { if (k.startsWith(`${chave}|`) && fim > agora) ate = ate ? Math.min(ate, fim) : fim; });
    let quando = 'em alguns minutos';
    if (ate && ate - Date.now() > 5 * 60 * 1000) {
        try { quando = `às ${new Date(ate).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`; } catch (e) { quando = 'amanhã'; }
    }
    const e = new Error(`A cota gratuita do Gemini desta chave acabou nos modelos que ela pode usar agora. Volta ${quando}. Dica: cada jogador pode pôr a própria chave grátis em ⚙️ Config (🔑 Sua chave), e aí cada um usa a sua cota.`);
    e.status = 429;
    e.mensagemApi = original && original.mensagemApi;
    e.cotaVoltaEm = ate || 0;
    return e;
}

export async function chamarGemini(opcoes = {}) {
    const pedido = String(opcoes.modelo || MODELO_GEMINI_PADRAO).trim() || MODELO_GEMINI_PADRAO;
    const chave = opcoes.chave || '';
    const chaveCache = `${chave}|${pedido}`;
    const podeTrocar = !!chave && !opcoes.semTrocarModelo;
    let emUso = substitutosDeModelo.get(chaveCache) || pedido;
    // O modelo que o chat está usando de fato (o pedido, ou o substituto dele se o pedido saiu do ar).
    const modeloDoChat = emUso;

    let ids = null;
    const lista = async (atualizar = false) => {
        if (!ids || atualizar) ids = await modelosDaChave(chave, opcoes.fetchImpl, { atualizar });
        return ids;
    };
    // Tarefa de fundo: começa por um lite que ainda tenha cota (se a lista não vier, segue com o pedido).
    // Se a chave tiver outros modelos além do do chat, a tarefa de fundo usa só eles (os lite primeiro); com todos
    // esgotados ela espera a cota voltar em vez de gastar a do chat. Chave com um modelo só: usa ele, como antes.
    if (podeTrocar && opcoes.preferirLeve) {
        let outros = [];
        try { outros = ordenarAlternativas(await lista(), pedido, { leve: true }).filter(id => id !== modeloDoChat); } catch (e) { outros = []; }
        if (outros.length) {
            const comCota = outros.find(id => !estaEsgotado(chave, id));
            if (!comCota) throw erroSemCota(null, 0, chave);
            emUso = comCota;
        }
    }

    // Só quando a lista da chave é conhecida e TODOS os modelos dela acabaram: guarda até quando, e o chat nem tenta antes disso. Sobrou um
    // (não tentado, ou só sobrecarregado): a próxima tentativa segue por ele. Tarefa de fundo não trava o chat.
    const acabouEmTodos = () => { const todos = (listasDeModelos.get(chave) || {}).ids || []; return todos.length > 0 && [emUso, ...todos].every(id => estaEsgotado(chave, id)); };
    const semCota = (erro, volta) => { const e = erroSemCota(erro, volta, chave); if (!opcoes.preferirLeve && podeTrocar && acabouEmTodos()) marcarSemCota(chave, e.cotaVoltaEm); if (erro && erro.textoParcial) e.textoParcial = erro.textoParcial; return e; };
    const tentados = new Set();
    let lento = ''; // o primeiro modelo deixado de lado só por demorar a começar (ele responde, só é lento)
    let ultimoLimite = null;
    let ultimoInstavel = null;
    let chatInstavel = false; // o modelo do chat ficou sobrecarregado nesta pergunta (ele ainda tem cota)
    let voltaMaisCedo = 0;
    let erroOriginal = null;
    let trocouPorRede = false;
    let pedidoSumiu = false; // o 404 foi do modelo pedido (ou do substituto já guardado para ele): só aí a troca vale para a config
    const marcarEsgotado = (modelo, erro) => {
        const ate = esgotadoAte(classificarLimite(erro.mensagemApi, erro.detalhesApi));
        esgotados.set(`${chave}|${modelo}`, ate);
        voltaMaisCedo = voltaMaisCedo ? Math.min(voltaMaisCedo, ate) : ate;
        ultimoLimite = erro;
    };
    // O modelo em uso, se não foi tentado e tem cota (sem consultar nada: a 1ª tentativa sai na hora).
    const naHora = () => (!tentados.has(emUso) && !(podeTrocar && !disponivel(chave, emUso)) ? emUso : '');
    // Senão, o melhor da lista que não foi tentado e tem cota. Sem nenhum assim, e se ainda não houve 429 nesta
    // pergunta, tenta mesmo um marcado como esgotado (a cota pode já ter voltado).
    // 🛟 Chat (opcoes.reservaLeve): dois modelos já falharam nesta pergunta → os leves, que quase nunca lotam, pensando pouco.
    const naReserva = () => typeof opcoes.reservaLeve === 'function' && !!ultimoInstavel && tentados.size >= 2;
    const daLista = async () => {
        let ordem = [];
        if (podeTrocar) {
            try { ordem = ordenarAlternativas(await lista(), emUso, { leve: !!opcoes.preferirLeve || naReserva() }); } catch (e) { ordem = []; }
            // Tarefa de fundo nunca cai no modelo do chat (a cota dele fica para a Sexta).
            if (opcoes.preferirLeve) ordem = ordem.filter(id => id !== pedido && id !== modeloDoChat);
        }
        const comCota = ordem.find(id => !tentados.has(id) && disponivel(chave, id));
        if (comCota) return comCota;
        if (ultimoLimite) return '';
        // Só sobrou modelo marcado como instável: tenta de novo um que ainda não foi tentado nesta pergunta (pode ter voltado).
        return [emUso, ...ordem].find(id => !tentados.has(id)) || '';
    };

    const maxModelos = Math.max(1, Math.min(MAX_MODELOS_POR_PEDIDO, Number(opcoes.maxModelos) || MAX_MODELOS_POR_PEDIDO));
    while (tentados.size < maxModelos) {
        let modelo = naHora();
        if (!modelo) modelo = await daLista();
        if (!modelo) break;
        const daReserva = naReserva() ? opcoes.reservaLeve(modelo) : null;
        tentados.add(modelo);
        const estado = {};
        try {
            // Depois de um modelo sobrecarregado, os outros têm uma tentativa extra só (para não esperar demais).
            // ⏱️ Só troca de modelo por demora se houver mesmo outro para tentar.
            const podeDesistir = async () => {
                const proximo = podeTrocar && tentados.size < maxModelos ? await daLista() : '';
                return !!proximo && disponivel(chave, proximo);
            };
            const resultado = await chamarGeminiNoModelo({ ...opcoes, podeDesistir, modelo, ...(ultimoInstavel ? { maxTentativasInstavel: 1 } : {}), ...(daReserva ? { configuracaoGeracao: { ...(opcoes.configuracaoGeracao || {}), ...daReserva } } : {}) }, estado);
            // 🔁 O modelo pedido saiu do ar e este o substituiu: guarda e avisa (a config é atualizada por quem escuta).
            if (pedidoSumiu && modelo !== pedido) {
                substitutosDeModelo.set(chaveCache, modelo);
                ouvintesTrocaModelo.forEach((fn) => { try { fn({ antigo: pedido, novo: modelo, chave }); } catch (x) { /* quem escuta não derruba a resposta */ } });
            }
            liberarCota(chave);
            return resultado;
        } catch (e) {
            if (!e || !podeTrocar) throw e;
            if (e.status === 429) {
                marcarEsgotado(modelo, e);
                // Já mostrou texto ou rodou ferramenta: outro modelo refaria tudo (ações repetidas). Para aqui.
                if (estado.agiu) {
                    emUso = modelo;
                    let outros = [];
                    try { outros = await lista(); } catch (x) { outros = []; } // listar não gasta cota
                    if (outros.length && acabouEmTodos()) throw semCota(e, voltaMaisCedo);
                    if (outros.length) e.message = 'A cota gratuita do Gemini neste modelo acabou no meio da resposta. Toque em ↻ Tentar de novo: eu sigo por outro modelo.';
                    throw e;
                }
                emUso = modelo;
                continue;
            }
            // 🔁 Sobrecarregado (5xx mesmo depois de tentar de novo) e nada mostrado/feito: a pergunta vai para outro modelo da chave.
            // ⏱️ No chat (prazoPrimeiroTextoMs), o modelo que não começou a responder no prazo também passa a vez.
            const demorou = !!e.tempo && Number(opcoes.prazoPrimeiroTextoMs) > 0;
            // No chat, conexão recusada ou parada antes de qualquer texto também passa a vez: o Google lotado às vezes nem manda o
            // código do erro. Não marca o modelo como instável (pode ter sido a rede), e uma queda de verdade só tenta mais um.
            const mudo = typeof opcoes.reservaLeve === 'function' && !semRede() && (!!e.cortado || (!!e.rede && !trocouPorRede));
            if (mudo && e.rede) trocouPorRede = true;
            if ((Number(e.status) >= 500 || demorou || mudo) && !estado.agiu && !opcoes.sinal?.aborted) {
                if (!mudo) instaveis.set(`${chave}|${modelo}`, Date.now() + TEMPO_MODELO_INSTAVEL_MS);
                ultimoInstavel = e;
                if (demorou && !lento) lento = modelo;
                if (modelo === modeloDoChat) chatInstavel = true;
                emUso = modelo;
                continue;
            }
            const linhaDoPedido = modelo === pedido || modelo === substitutosDeModelo.get(chaveCache);
            if (e.status === 404 && linhaDoPedido && !erroOriginal && !estado.agiu) {
                // Lista nova (a guardada pode ter o modelo que acabou de sumir). Se ele ainda aparece, o 404 era outra coisa.
                let todos;
                try { todos = await lista(true); } catch (erroLista) { throw e; }
                if (todos.includes(modelo)) throw e;
                erroOriginal = e;
                pedidoSumiu = true;
                emUso = modelo;
                continue;
            }
            // Um substituto do modelo que sumiu e que também não existe: desiste (o erro é o do modelo pedido).
            if (e.status === 404 && pedidoSumiu) throw ultimoLimite ? semCota(ultimoLimite, voltaMaisCedo) : erroOriginal;
            // Uma alternativa (depois de um 429, ou o lite de uma tarefa de fundo) que não existe: tenta a próxima.
            if (e.status === 404 && !estado.agiu) {
                if (!erroOriginal) erroOriginal = e;
                esgotados.set(`${chave}|${modelo}`, fimDoDiaPacifico()); // não existe para esta chave: nem tenta de novo hoje
                continue;
            }
            throw e;
        }
    }
    // ⏱️ Os substitutos não puderam atender (sem cota, fora do ar): volta ao que só era lento, agora sem pressa.
    if (lento && (ultimoLimite || erroOriginal) && !opcoes.sinal?.aborted) {
        instaveis.delete(`${chave}|${lento}`);
        return chamarGeminiNoModelo({ ...opcoes, modelo: lento, prazoPrimeiroTextoMs: 0 }, {});
    }
    // O modelo do chat só estava sobrecarregado (os outros sem cota): o aviso é de instabilidade, não de cota.
    if (ultimoInstavel && chatInstavel) throw ultimoInstavel;
    if (ultimoLimite) throw semCota(ultimoLimite, voltaMaisCedo);
    if (ultimoInstavel) throw ultimoInstavel;
    throw erroOriginal || new Error('Não consegui falar com o Gemini. Verifique a conexão e tente de novo.');
}

// prazoPrimeiroTextoMs (chat da Sexta, ⚡): se o modelo não começar a responder nesse tempo, é tratado como sobrecarregado e a
// pergunta vai para outro modelo da chave, em vez de esperar o tempo limite inteiro. Sem ele, tudo como sempre.
// estado.agiu: esta tentativa já mostrou texto ou rodou uma ferramenta (aí outro modelo não pode refazer a pergunta do zero).
async function chamarGeminiNoModelo({ chave, modelo, systemInstruction, contents, ferramentas = null, aoReceberTexto = null, configuracaoGeracao = null, sinal = null, fetchImpl = fetch, esperaInstavelMs = esperaPadraoInstavel, aoProgresso = null, maxRodadas = MAX_RODADAS_FERRAMENTAS, maxTentativasInstavel = MAX_TENTATIVAS_INSTAVEL, prazoPrimeiroTextoMs = 0, podeDesistir = null, usoPara = 'conversa' }, estado = {}) {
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
    // ✂️ Continuação de uma resposta cortada: o texto que já apareceu (vai na frente do que vier) e quantas vezes retomou.
    let prefixo = '';
    let continuacoes = 0;
    let emContinuacao = false;
    const avisarProgresso = (evento) => { if (typeof aoProgresso === 'function') { try { aoProgresso(evento); } catch (e) { /* só a barra */ } } };

    for (let rodada = 0; rodada <= limiteRodadas; rodada++) {
        avisarProgresso({ tipo: 'rodada', rodada, max: limiteRodadas });
        const corpo = { systemInstruction: { parts: [{ text: systemInstruction || '' }] }, contents: conversa };
        if (geracao && Object.keys(geracao).length) corpo.generationConfig = geracao;
        // Na última rodada não oferece mais ferramentas: força a resposta em texto. Retomando um texto cortado, também não.
        if (usarFerramentas && rodada < limiteRodadas && !emContinuacao) corpo.tools = [{ functionDeclarations: ferramentas.declaracoes }];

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
        let textoRodada = '';
        const partesJuntas = [];
        registrarPedidoIA(usoPara); // 🧠 "quanto de IA eu gastei hoje?" (services/cotaIA.js)
        try {
            if (typeof aoReceberTexto === 'function') {
                let finishReason;
                let promptFeedback;
                aoReceberTexto(prefixo);
                await requisitarStream(fetchImpl, urlStream, init, (pedaco) => {
                    const cand = pedaco?.candidates?.[0];
                    if (pedaco?.promptFeedback) promptFeedback = pedaco.promptFeedback;
                    if (cand?.finishReason) finishReason = cand.finishReason;
                    (cand?.content?.parts || []).forEach((p) => {
                        if (!p) return;
                        partesJuntas.push(p);
                        if (typeof p.text === 'string' && !p.thought) { textoRodada += p.text; if (p.text) { textoMostrado = true; estado.agiu = true; } aoReceberTexto(prefixo + textoRodada); }
                    });
                }, tempoLimite, prazoPrimeiroTextoMs > 0 && !estado.agiu && typeof podeDesistir === 'function' ? { ms: prazoPrimeiroTextoMs, podeDesistir } : null);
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
            // Gemini instável (5xx) ou queda de rede, antes de qualquer texto: espera (e a internet voltar) e pede a mesma rodada.
            if (ehFalhaPassageira(err) && !textoMostrado && !sinal?.aborted && tentativasInstavel < (err.rede ? MAX_TENTATIVAS_REDE : estado.agiu ? Math.max(maxTentativasInstavel, MAX_TENTATIVAS_INSTAVEL) : maxTentativasInstavel)) {
                tentativasInstavel++;
                await esperarOnline(ESPERA_ONLINE_MAX_MS, sinal);
                await dormir(esperaInstavelMs * Math.pow(2, tentativasInstavel - 1), sinal);
                if (sinal?.aborted) throw erroCancelado();
                rodada--;
                continue;
            }
            // ✂️ Cortou no meio de um texto que já está na tela: pede para continuar de onde parou (sem repetir o que foi falado).
            const cortouNoMeio = textoMostrado && (ehFalhaPassageira(err) || err?.cortado) && textoRodada.trim()
                && !partesJuntas.some(p => p && p.functionCall);
            if (cortouNoMeio && continuacoes < MAX_CONTINUACOES && !sinal?.aborted) {
                continuacoes++;
                conversa.push({ role: 'model', parts: [{ text: textoRodada }] });
                conversa.push({ role: 'user', parts: [{ text: INSTRUCAO_CONTINUAR }] });
                prefixo += textoRodada;
                emContinuacao = true;
                tentativasInstavel = 0;
                await esperarOnline(ESPERA_ONLINE_MAX_MS, sinal);
                await dormir(esperaInstavelMs, sinal);
                if (sinal?.aborted) throw erroCancelado();
                rodada--;
                continue;
            }
            // O que já apareceu vai junto no erro: a conversa guarda a parte que chegou.
            if (prefixo || textoRodada) err.textoParcial = (prefixo + textoRodada).trim();
            throw err;
        }
        tentativasInstavel = 0;

        const partes = dados?.candidates?.[0]?.content?.parts || [];
        // Na última rodada (sem ferramentas oferecidas) qualquer functionCall é ignorado e vale o texto.
        const podeUsarFerramentas = usarFerramentas && rodada < limiteRodadas;
        const chamadas = podeUsarFerramentas && !emContinuacao ? partes.filter(p => p && p.functionCall && p.functionCall.name) : [];
        if (chamadas.length === 0) {
            if (emContinuacao) {
                // A continuação cola direto no que já apareceu (pode começar no meio de uma palavra: sem aparar o começo).
                const resto = partes.filter(p => p && !p.thought && typeof p.text === 'string').map(p => p.text).join('');
                // Continuação vazia (ou barrada pelo filtro): a resposta não terminou — vira erro com a parte que chegou.
                if (!resto.trim()) { const e = erroSemTexto(dados); e.textoParcial = prefixo.trim(); throw e; }
                return (prefixo + resto).trim();
            }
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
            estado.agiu = true;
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
