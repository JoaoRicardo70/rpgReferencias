// ==========================================
// 🔁 MODELO QUE SAIU DO AR — lógica pura. O Google desliga modelos de tempos em tempos (o erro vem como 404); a chave
// continua valendo para os modelos novos. Em vez de a Sexta parar até alguém trocar na ⚙️ Config, escolhe-se um substituto
// da lista de modelos que a própria chave enxerga (services/sextaFeiraIA.js > listarModelosGemini).
// ==========================================
import { MODELO_GEMINI_PADRAO } from './sextaFeira';

// Só lê a versão logo depois de "gemini-" (ex.: 3.8); sufixos de data como exp-1206 não contam.
const versao = (id) => { const m = String(id).match(/gemini-(\d+(?:\.\d+)?)/); return m ? Math.min(m[1] * 1, 99) : 0; };
const ehInstavel = (id) => /(preview|exp|experimental)/i.test(id);
const ehLite = (id) => /lite/i.test(id);
const ehFlash = (id) => /flash/i.test(id);
const ehPro = (id) => /pro/i.test(id);

// ids: modelos de texto disponíveis para a chave (ex.: ['gemini-3.8-flash', 'gemini-3.5-flash-lite', ...]).
// atual: o modelo que sumiu. Devolve o substituto, ou '' se não houver nenhum.
export function escolherModeloSubstituto(ids, atual = '') {
    const lista = [...new Set((Array.isArray(ids) ? ids : []).map(String).filter(id => id && id !== atual))];
    if (!lista.length) return '';
    // O padrão do app, se a chave enxerga ele (é o que testamos e recomendamos).
    if (lista.includes(MODELO_GEMINI_PADRAO) && !(ehLite(atual) && lista.some(id => ehLite(id) && !ehInstavel(id)))) return MODELO_GEMINI_PADRAO;
    const queriaLite = ehLite(atual);
    const nota = (id) => {
        let n = 0;
        if (!ehInstavel(id)) n += 400;               // estável antes de preview/experimental
        if (ehFlash(id)) n += 500;                   // flash: rápido e com cota gratuita boa
        if (queriaLite === ehLite(id)) n += 200;     // mesma família (lite continua lite)
        if (ehPro(id)) n -= 600;                     // pro: cota gratuita pequena (por último)
        return n + versao(id);                       // e o mais novo
    };
    return lista.slice().sort((a, b) => (nota(b) - nota(a)) || b.localeCompare(a, 'en', { numeric: true }))[0];
}

// ==========================================
// ⏳ COTA ESGOTADA (erro 429) — lógica pura. No plano grátis a cota é contada POR MODELO (e por projeto/chave): quando um
// modelo esgota, os outros da mesma chave ainda têm a cota deles. O Google avisa no erro se o limite é do DIA (volta à
// meia-noite do Pacífico) ou por MINUTO (volta em segundos).
// ==========================================

// "38s" / "1.5s" → ms.
function duracaoEmMs(texto) {
    const m = String(texto || '').match(/([\d.]+)\s*s/);
    return m ? Math.round(parseFloat(m[1]) * 1000) : 0;
}

// mensagemApi: error.message do Google; detalhes: error.details (QuotaFailure / RetryInfo).
// Devolve { porDia, esperaMs } (esperaMs = quanto o Google pediu para esperar; 0 se não disse).
export function classificarLimite(mensagemApi = '', detalhes = null) {
    const lista = Array.isArray(detalhes) ? detalhes : [];
    let porDia = false;
    let esperaMs = 0;
    lista.forEach((d) => {
        if (!d || typeof d !== 'object') return;
        (Array.isArray(d.violations) ? d.violations : []).forEach((v) => {
            if (/PerDay|per_day|daily/i.test(`${v && v.quotaId} ${v && v.quotaMetric}`)) porDia = true;
        });
        if (d.retryDelay) esperaMs = Math.max(esperaMs, duracaoEmMs(d.retryDelay));
    });
    const msg = String(mensagemApi || '');
    if (/per ?day|PerDay|daily|por dia/i.test(msg)) porDia = true;
    if (!esperaMs) esperaMs = duracaoEmMs((msg.match(/retry in\s+([\d.]+\s*s)/i) || [])[1]);
    return { porDia, esperaMs };
}

// Quando a cota diária volta: meia-noite no horário do Pacífico (America/Los_Angeles). Devolve um timestamp.
const HORA_MS = 3600 * 1000;
function horaEmLosAngeles(momento) {
    const partes = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
        .formatToParts(new Date(momento))
        .reduce((acc, p) => { acc[p.type] = Number(p.value); return acc; }, {});
    return { h: (partes.hour || 0) % 24, m: partes.minute || 0, s: partes.second || 0 };
}
export function fimDoDiaPacifico(agora = Date.now()) {
    try {
        const { h, m, s } = horaEmLosAngeles(agora);
        const passados = ((h * 60 + m) * 60 + s) * 1000 + (agora % 1000);
        let fim = agora + (24 * HORA_MS - passados);
        // Dia de mudança do horário de verão tem 23 h ou 25 h: acerta a hora se a conta caiu em 23:00 ou 01:00.
        const conferida = horaEmLosAngeles(fim).h;
        if (conferida === 23) fim += HORA_MS;
        else if (conferida === 1) fim -= HORA_MS;
        return fim;
    } catch (e) {
        return agora + 6 * 3600 * 1000; // sem fuso: tenta de novo em algumas horas
    }
}

// Até quando um modelo fica de lado depois de um 429: o dia todo (cota diária) ou o tempo que o Google pediu
// (entre 20 s e 5 min; sem aviso, 1 min).
export function esgotadoAte(limite, agora = Date.now()) {
    if (limite && limite.porDia) return fimDoDiaPacifico(agora);
    const espera = limite && limite.esperaMs ? limite.esperaMs : 60000;
    return agora + Math.min(5 * 60 * 1000, Math.max(20000, espera));
}

// Ordem de preferência dos modelos para tentar no lugar de `atual` (sem ele). `leve`: começa pelos lite (tarefas
// de fundo, como transcrever a mesa, para não gastar a cota do modelo do chat).
export function ordenarAlternativas(ids, atual = '', { leve = false } = {}) {
    let resto = [...new Set((Array.isArray(ids) ? ids : []).map(String).filter(id => id && id !== atual))];
    // A "família" de quem pediu: com `leve`, finge que o pedido era um lite (os lite vêm primeiro).
    const referencia = leve ? 'gemini-lite' : atual;
    const ordem = [];
    while (resto.length) {
        const escolhido = escolherModeloSubstituto(resto, referencia) || resto[0];
        ordem.push(escolhido);
        resto = resto.filter(id => id !== escolhido);
    }
    return ordem;
}
