// ==========================================
// 🎙️ VOZ NATURAL DA MICROSOFT (Azure Speech) — lógica pura.
//
// São as mesmas vozes "Online (Natural)" do Edge (Francisca, Thalita...), só que pedidas direto ao Azure com a chave
// que o Mestre cadastrou: funcionam no Chrome, no Edge e no app desktop. O plano gratuito (F0) dá meio milhão de
// caracteres por mês e nunca cobra: quando a cota acaba, o Azure só recusa e a fala cai na próxima voz.
// O áudio volta em WAV (24 kHz, mono, 16 bits), o mesmo formato que core/vozNeural.js já sabe decodificar.
// O tocador mora em services/falaSexta.js; aqui só montar o pedido.
// ==========================================

export const VOZ_AZURE_PADRAO = 'pt-BR-FranciscaNeural';
export const FORMATO_AZURE = 'riff-24khz-16bit-mono-pcm';

// Vozes femininas em português do Brasil (Francisca e Thalita são as do Edge).
export const VOZES_AZURE = [
    { id: 'pt-BR-FranciscaNeural', rotulo: 'Francisca — a do Edge' },
    { id: 'pt-BR-ThalitaMultilingualNeural', rotulo: 'Thalita — jovem e leve' },
    { id: 'pt-BR-BrendaNeural', rotulo: 'Brenda — animada' },
    { id: 'pt-BR-ElzaNeural', rotulo: 'Elza — firme' },
    { id: 'pt-BR-GiovannaNeural', rotulo: 'Giovanna — suave' },
    { id: 'pt-BR-LeilaNeural', rotulo: 'Leila — calma' },
    { id: 'pt-BR-LeticiaNeural', rotulo: 'Letícia — clara' },
    { id: 'pt-BR-ManuelaNeural', rotulo: 'Manuela — doce' },
    { id: 'pt-BR-YaraNeural', rotulo: 'Yara — calorosa' },
];
export const IDS_VOZES_AZURE = VOZES_AZURE.map(v => v.id);

// "Brazil South", "brazil-south" ou "brazilsouth" → "brazilsouth" (o nome que vai no endereço). Inválida → ''.
export function normalizarRegiaoAzure(regiao) {
    const r = String(regiao || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return /^[a-z][a-z0-9]{2,29}$/.test(r) ? r : '';
}

export function urlVozAzure(regiao) {
    const r = normalizarRegiaoAzure(regiao);
    return r ? `https://${r}.tts.speech.microsoft.com/cognitiveservices/v1` : '';
}

// Caracteres proibidos no XML (controle e surrogates soltos) viram espaço: um só deles faria o Azure recusar o pedido.
export function limparParaXml(texto) {
    return String(texto || '')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, ' ')
        .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, (m) => (m.length === 2 ? m : ' '));
}

export function escaparXml(texto) {
    return limparParaXml(texto)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

// Velocidade das Configurações (1 = normal) → ritmo do SSML ("+20%"). Limitado para não virar esquilo nem arrastar.
export function ritmoAzure(velocidade = 1) {
    const v = Number(velocidade);
    const pct = Math.round(((Number.isFinite(v) && v > 0 ? v : 1) - 1) * 100);
    const limitado = Math.min(80, Math.max(-40, pct));
    return `${limitado >= 0 ? '+' : ''}${limitado}%`;
}

export function montarSsmlAzure({ texto, voz = VOZ_AZURE_PADRAO, velocidade = 1 } = {}) {
    const nome = IDS_VOZES_AZURE.includes(voz) ? voz : VOZ_AZURE_PADRAO;
    return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="pt-BR"><voice name="${nome}"><prosody rate="${ritmoAzure(velocidade)}">${escaparXml(texto)}</prosody></voice></speak>`;
}

// Cabeçalhos do pedido (a chave vai no cabeçalho, nunca no endereço).
export function cabecalhosAzure(chave) {
    return {
        'Ocp-Apim-Subscription-Key': String(chave || '').trim(),
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': FORMATO_AZURE,
    };
}

// Quanto tempo a voz da Microsoft descansa depois de um erro (a fala segue na próxima voz enquanto isso).
export function pausaDepoisDoErroAzure(status) {
    if (status === 429) return 20000;                        // plano grátis: limite por minuto, logo libera
    if (status === 401 || status === 403) return 10 * 60000; // chave errada, região errada ou cota do mês acabou
    if (status === 400 || status === 404) return 10 * 60000; // pedido recusado
    return 15000;                                            // rede/servidor
}

// Explica o erro em português para a tela de Configurações.
export function mensagemErroAzure(status) {
    if (status === 401) return 'a chave ou a região não conferem (confira na página "Chaves e Ponto de Extremidade" do recurso)';
    if (status === 403) return 'acesso negado (cota do mês esgotada ou recurso desativado)';
    if (status === 429) return 'muitos pedidos seguidos (limite por minuto do plano grátis)';
    if (status === 400) return 'pedido recusado (timbre indisponível nessa região?)';
    if (status === 404) return 'região não encontrada';
    return status ? `erro ${status}` : 'sem conexão';
}
