// ==========================================
// 📝 TRANSCRIÇÃO DA MESA — lógica pura. O PC que grava separa a voz de cada um da chamada (cada participante é uma trilha
// própria no WebRTC), corta em pedaços de alguns minutos, pula os pedaços em silêncio e manda cada um à IA, que devolve o que
// foi dito com o minuto. No fim tudo é juntado por horário num .txt com o nome certo de quem falou (sem a IA adivinhar vozes).
// Orquestração e áudio em services/transcricaoMesa.js.
// ==========================================

export const SEGMENTO_TRANSCRICAO_MS = 4 * 60 * 1000;
// Volume (RMS de 0 a 1) a partir do qual conta como fala, e quanto de fala um pedaço precisa para ir à IA.
export const LIMIAR_FALA = 0.015;
export const MIN_FALA_MS = 1500;
export const AMOSTRA_FALA_MS = 250;
export const TENTATIVAS_TRANSCRICAO = 3;

export const INSTRUCAO_TRANSCRICAO = 'Você transcreve áudio de uma sessão de RPG de mesa em português do Brasil. Escreva exatamente o que a pessoa falou, sem resumir, sem corrigir gírias e sem inventar. Trechos que não der para entender viram [inaudível]. Ignore ruído, música e silêncio. Responda somente com o JSON pedido.';

export function montarPromptTranscricao(nome) {
    return `Este áudio é só a voz de ${nome || 'um jogador'} (os outros participantes estão em trilhas separadas). `
        + 'Transcreva cada fala separadamente, em ordem, como uma lista JSON: '
        + '[{"inicio": "mm:ss", "texto": "o que foi dito"}], onde "inicio" é o momento da fala dentro deste áudio. '
        + 'Se não houver fala nenhuma, responda [].';
}

// "mm:ss" ou "h:mm:ss" (ou número de segundos) → milissegundos. Desconhecido → 0.
export function lerMomento(valor) {
    if (typeof valor === 'number' && Number.isFinite(valor)) return Math.max(0, Math.round(valor * 1000));
    const partes = String(valor || '').trim().split(':').map(p => Number(p));
    if (!partes.length || partes.some(p => !Number.isFinite(p))) return 0;
    const segundos = partes.reduce((total, p) => total * 60 + p, 0);
    return Math.max(0, Math.round(segundos * 1000));
}

// Resposta da IA → [{ t (ms desde 1970), nome, texto }]. Aceita o JSON cercado por ``` e ignora itens sem texto.
export function lerLinhasDaTranscricao(resposta, { inicioMs = 0, nome = '' } = {}) {
    let texto = String(resposta || '').trim();
    const cerca = texto.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (cerca) texto = cerca[1].trim();
    const ini = texto.indexOf('[');
    const fim = texto.lastIndexOf(']');
    if (ini < 0 || fim < ini) return [];
    let lista;
    try { lista = JSON.parse(texto.slice(ini, fim + 1)); } catch (e) { return []; }
    if (!Array.isArray(lista)) return [];
    return lista
        .map(item => ({ t: inicioMs + lerMomento(item && item.inicio), nome, texto: String((item && item.texto) || '').replace(/\s+/g, ' ').trim() }))
        .filter(l => l.texto);
}

// Junta as falas de todo mundo em ordem de horário (empate: ordem alfabética do nome, para o arquivo sair sempre igual).
export function juntarLinhas(...grupos) {
    return grupos.flat().filter(l => l && l.texto).slice().sort((a, b) => (a.t - b.t) || String(a.nome).localeCompare(String(b.nome)));
}

const doisDigitos = (n) => String(Math.floor(n)).padStart(2, '0');
export function formatarDecorrido(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${doisDigitos(s / 3600)}:${doisDigitos((s % 3600) / 60)}:${doisDigitos(s % 60)}`;
}

const dataBr = (ms) => {
    const d = new Date(ms);
    return `${doisDigitos(d.getDate())}/${doisDigitos(d.getMonth() + 1)}/${d.getFullYear()}`;
};

// O .txt final: cabeçalho, uma fala por linha com o tempo desde o começo da gravação, e o aviso do que ficou de fora.
export function formatarTranscricaoTxt({ linhas = [], inicioMs = 0, fimMs = 0, mesa = '', participantes = [], pendentes = 0 } = {}) {
    const juntas = juntarLinhas(linhas);
    const nomes = participantes.length ? participantes : [...new Set(juntas.map(l => l.nome))];
    const cab = [
        `TRANSCRIÇÃO DA MESA${mesa ? ` ${mesa}` : ''} — ${dataBr(inicioMs || Date.now())}`,
        `Duração: ${formatarDecorrido((fimMs || inicioMs) - inicioMs)}`,
        `Participantes: ${nomes.join(', ') || '—'}`,
        'Transcrito pela IA a partir da gravação; pode haver erros de escuta.',
        '',
    ];
    const corpo = juntas.length
        ? juntas.map(l => `[${formatarDecorrido(l.t - inicioMs)}] ${l.nome}: ${l.texto}`)
        : ['(Nenhuma fala foi transcrita.)'];
    const rodape = pendentes > 0
        ? ['', `⚠️ ${pendentes} trecho(s) não puderam ser transcritos (sem chave, sem cota ou falha da IA). Eles continuam na gravação de áudio.`]
        : [];
    return [...cab, ...corpo, ...rodape].join('\n') + '\n';
}

// Nome do arquivo: só letras, números, espaço, ponto, traço e sublinhado.
export function nomeArquivoTranscricao(mesa, inicioMs) {
    const d = new Date(inicioMs || Date.now());
    const data = `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())} ${doisDigitos(d.getHours())}${doisDigitos(d.getMinutes())}`;
    const sala = String(mesa || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 _-]+/g, '').trim();
    return `Transcricao${sala ? ` ${sala}` : ''} ${data}.txt`;
}

export const INSTRUCAO_RESUMO_SESSAO = 'Você é a cronista de uma campanha de RPG. A partir da transcrição de uma sessão, escreva em português um registro para o Lore: o que aconteceu, em ordem, quem fez o quê, decisões importantes, combates e ganchos que ficaram abertos. Use parágrafos curtos, sem inventar o que não está na transcrição e sem listar falas fora de jogo (pausas, problemas técnicos).';

// A transcrição pode passar do que cabe num pedido: manda o começo e o fim inteiros e avisa que o meio foi cortado.
export function textoParaResumo(txt, limite = 400000) {
    const s = String(txt || '');
    if (s.length <= limite) return s;
    const metade = Math.floor(limite / 2);
    return `${s.slice(0, metade)}\n\n[... trecho do meio cortado por tamanho ...]\n\n${s.slice(-metade)}`;
}

export function tituloCapituloSessao(inicioMs) {
    return `Sessão de ${dataBr(inicioMs || Date.now())}`;
}

// Capítulo novo do Lore (mesmo formato de stores/useStore.js > loreCapitulosPresente).
export function capituloDaSessao({ inicioMs, resumo, agora = Date.now() }) {
    return { id: agora, titulo: tituloCapituloSessao(inicioMs), tierList: [], arcos: [{ id: agora + 1, titulo: 'Resumo da sessão', texto: String(resumo || '').trim() }] };
}
