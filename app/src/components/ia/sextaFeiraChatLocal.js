// 🗂️ Sexta-Feira: preferências e cópia local do chat, passagem da conversa (aba → gaveta), leitor de PDF sob demanda e a
// escala de ranks da Tier List. Saiu de AIFormContext.jsx (que reexporta o que era público).

// Períodos do "Resumir sessão" (valor -> rótulo). 'ultimo' = desde o último resumo feito.
export const PERIODOS_RESUMO = { hoje: 'de hoje', '6h': 'das últimas 6 horas', ultimo: 'desde o último resumo' };

// Depois de tanto tempo sem mexer num arco, a próxima edição guarda o texto anterior como versão.
export const INTERVALO_VERSAO_EDICAO_MS = 10 * 60 * 1000;

export function inicioDoDia() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }

// 🎚️ Preferências do chat guardadas neste navegador (fontes que a Sexta-Feira usa + voz).
const CHAVE_PREFERENCIAS_CHAT = 'rpgSextaFeira_preferencias';
// protocoloTotal (⚡, só quem tem confiança total — core/confiancaSexta.js): as criações que a pessoa pode aplicar entram sozinhas.
// soLocal (⚡): responde só com o que está no sistema, sem chamar a IA (core/sextaLocal.js).
// confirmarAcoes (✅): pergunta antes de mexer na ficha quando alguém manda "liga a Fênix", "gasta 10% de mana" (core/comandosSexta.js).
// raciocinio: 'auto' | 'rapido' | 'equilibrado' | 'profundo' (core/raciocinioSexta.js).
export const PREFERENCIAS_CHAT_PADRAO = { lore: true, mesa: true, memoria: true, voz: false, protocoloTotal: false, raciocinio: 'auto', soLocal: false, confirmarAcoes: true };
export function lerPreferenciasChat() {
    try {
        const salvo = JSON.parse(localStorage.getItem(CHAVE_PREFERENCIAS_CHAT) || 'null');
        return { ...PREFERENCIAS_CHAT_PADRAO, ...(salvo && typeof salvo === 'object' ? salvo : {}) };
    } catch (e) { return { ...PREFERENCIAS_CHAT_PADRAO }; }
}
export function salvarPreferenciasChat(pref) {
    try { localStorage.setItem(CHAVE_PREFERENCIAS_CHAT, JSON.stringify(pref)); } catch (e) { /* sem localStorage */ }
}

// 📝 Frases que ela não soube responder sem a IA (só neste navegador): "o que você não entendeu?" mostra a lista, para ensinar depois.
const CHAVE_NAO_ENTENDI = 'rpgSextaFeira_naoEntendi';
const LIMITE_NAO_ENTENDI = 50;
export function lerNaoEntendi() {
    try { const v = JSON.parse(localStorage.getItem(CHAVE_NAO_ENTENDI) || '[]'); return Array.isArray(v) ? v.filter(f => typeof f === 'string') : []; } catch (e) { return []; }
}
export function anotarNaoEntendi(frase) {
    const f = String(frase || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!f) return;
    try { localStorage.setItem(CHAVE_NAO_ENTENDI, JSON.stringify([...lerNaoEntendi().filter(x => x !== f), f].slice(-LIMITE_NAO_ENTENDI))); } catch (e) { /* sem localStorage */ }
}

// 🔊 Leitura em voz alta: services/falaSexta.js (frase a frase, começando enquanto a resposta ainda chega).

// Cópia local da conversa, separada por mesa (a de uma mesa nunca aparece na outra).
export function chaveChatLocal(mesaId, nome) { return `rpgSextaFeira_chat_${mesaId || 'semMesa'}_${nome}`; }

// 🖥️ PASSAGEM DA CONVERSA (aba Oráculo → gaveta lateral). Quando a Sexta-Feira mexe na tela a partir da aba Oráculo, a
// aba sai de cena e a conversa continua na gaveta. A aba grava a conversa no navegador antes de sair e deixa aqui a
// marca da passagem: a gaveta que abre em seguida confia nessa cópia (a da mesa, gravada com espera, pode estar atrás)
// e a regrava na mesa.
const VALIDADE_PASSAGEM = 20000; // ms
const passagensConversa = new Map();
export function marcarPassagem(chave) { passagensConversa.set(chave, Date.now()); }
// Não apaga a marca ao ler (o StrictMode monta duas vezes): ela só vale por alguns segundos.
export function passagemRecente(chave) {
    const em = passagensConversa.get(chave);
    return !!em && Date.now() - em <= VALIDADE_PASSAGEM;
}

// 📄 O leitor de PDF (pdfjs, pesado) só é baixado quando alguém anexa um PDF: o chat e a gaveta abrem mais leves.
let pdfjsCarregando = null;
export function carregarPdfjs() {
    if (!pdfjsCarregando) {
        pdfjsCarregando = import('pdfjs-dist').then((pdfjsLib) => {
            pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
            return pdfjsLib;
        }).catch((err) => { pdfjsCarregando = null; throw err; });
    }
    return pdfjsCarregando;
}

// --- GERADOR DE RANKS ---
export const baseRanks = [
    { id: 'EX', cor: '#ffffff', text: '#000' },
    { id: 'Z+', cor: '#e040fb', text: '#000' }, { id: 'Z', cor: '#aa00ff', text: '#fff' }, { id: 'Z-', cor: '#7b1fa2', text: '#fff' },
    { id: 'S+', cor: '#ff5252', text: '#000' }, { id: 'S', cor: '#ff003c', text: '#fff' }, { id: 'S-', cor: '#c50000', text: '#fff' },
    { id: 'A+', cor: '#ffff00', text: '#000' }, { id: 'A', cor: '#ffcc00', text: '#000' }, { id: 'A-', cor: '#f57f17', text: '#000' },
    { id: 'B+', cor: '#18ffff', text: '#000' }, { id: 'B', cor: '#00ffcc', text: '#000' }, { id: 'B-', cor: '#00b8d4', text: '#000' },
    { id: 'C+', cor: '#448aff', text: '#000' }, { id: 'C', cor: '#0088ff', text: '#fff' }, { id: 'C-', cor: '#01579b', text: '#fff' },
    { id: 'D+', cor: '#69f0ae', text: '#000' }, { id: 'D', cor: '#00e676', text: '#000' }, { id: 'D-', cor: '#00c853', text: '#000' },
];

export const extendedLetters = ['E','F','G','H','I','J','K','L','M','N','O','P','Q','R'];
export const extendedRanks = [];
extendedLetters.forEach((letra, i) => {
    const val = Math.max(40, 140 - (i * 7)); 
    const hex = val.toString(16).padStart(2, '0');
    const cor = `#${hex}${hex}${hex}`; 
    extendedRanks.push({ id: `${letra}+`, cor: cor, text: '#fff' });
    extendedRanks.push({ id: `${letra}`, cor: cor, text: '#fff' });
    extendedRanks.push({ id: `${letra}-`, cor: cor, text: '#fff' });
});
export const TODOS_RANKS = [...baseRanks, ...extendedRanks];

// ⏳ CONVERSA AINDA NÃO GRAVADA NA MESA. A gravação na mesa espera um pouco (debounce); no celular o app costuma ir para
// o fundo (ou ser fechado) antes disso. Esta marca no navegador diz "a cópia local tem mensagens que a mesa não viu":
// ao abrir de novo, a local é juntada à da mesa em vez de ser trocada por ela.
const chavePendente = (chave) => `${chave}__pendente`;
export function marcarChatPendente(chave) { try { localStorage.setItem(chavePendente(chave), String(Date.now())); } catch (e) { /* sem localStorage */ } }
export function limparChatPendente(chave) { try { localStorage.removeItem(chavePendente(chave)); } catch (e) { /* sem localStorage */ } }
export function chatPendente(chave) { try { return localStorage.getItem(chavePendente(chave)) !== null; } catch (e) { return false; } }
