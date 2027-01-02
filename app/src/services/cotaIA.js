// ==========================================
// ⏳ COTA DA IA neste aparelho: (1) até quando a chave está sem cota, para ninguém gastar pedido à toa esperando; (2) quantos pedidos saíram
// hoje e para quê. A chave nunca é guardada: só um número tirado dela, para saber se é a mesma.
// ==========================================
import { quandoVolta } from '../core/usoIA';

const CHAVE_PAUSA = 'rpgSextaCota';
const MAX_PAUSA = 25 * 3600000;
const CHAVE_USO = 'rpgSextaUsoIA';
export const TIPOS_DE_USO = { conversa: '💬 Conversa', microfone: '🎤 Microfone', transcricao: '📝 Transcrição da mesa', voz: '🔊 Voz' };

const ler = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const gravar = (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch (e) { /* sem localStorage */ } };
const marcaDa = (chave) => { let h = 5381; for (const c of String(chave || '')) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h; };

// 0 = pode pedir; senão, quando a cota desta chave volta (ms).
export function cotaVoltaEm(chave, agora = Date.now()) {
    const ate = chave ? Number((ler(CHAVE_PAUSA) || {})[marcaDa(chave)]) : 0;
    // Mais de um dia não existe (a cota diária vira à meia-noite do Pacífico): o relógio do aparelho mudou, e a IA não fica presa nisso.
    return ate > agora && ate - agora <= MAX_PAUSA ? ate : 0;
}
export function marcarSemCota(chave, ate, agora = Date.now()) {
    if (chave && Number(ate) > agora) gravar(CHAVE_PAUSA, { ...Object.fromEntries(Object.entries(ler(CHAVE_PAUSA) || {}).filter(([, v]) => Number(v) > agora)), [marcaDa(chave)]: Math.min(Number(ate), agora + MAX_PAUSA) });
}
export function liberarCota(chave) {
    const { [marcaDa(chave)]: saiu, ...resto } = ler(CHAVE_PAUSA) || {};
    if (saiu !== undefined) gravar(CHAVE_PAUSA, Object.keys(resto).length ? resto : null);
}

// O erro de quem nem chegou a pedir.
export function erroDeCota(ate) {
    const e = new Error(`A cota grátis da IA acabou nesta chave. Volta ${quandoVolta(ate)}. Até lá eu nem tento, para não gastar à toa.`);
    e.status = 429;
    e.cotaVoltaEm = ate;
    return e;
}
export function conferirCota(chave) { const ate = cotaVoltaEm(chave); if (ate) throw erroDeCota(ate); }

const diaDe = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function registrarPedidoIA(tipo = 'conversa', agora = Date.now()) {
    const k = TIPOS_DE_USO[tipo] ? tipo : 'conversa';
    const u = ler(CHAVE_USO);
    const atual = u && u.dia === diaDe(agora) && u.pedidos && typeof u.pedidos === 'object' ? u : { dia: diaDe(agora), pedidos: {} };
    gravar(CHAVE_USO, { ...atual, pedidos: { ...atual.pedidos, [k]: (Number(atual.pedidos[k]) || 0) + 1 } });
}
// { total, itens: [{ rotulo, n }] } de hoje, neste aparelho.
export function usoDeHoje(agora = Date.now()) {
    const u = ler(CHAVE_USO);
    const pedidos = u && u.dia === diaDe(agora) && u.pedidos ? u.pedidos : {};
    const itens = Object.keys(TIPOS_DE_USO).map(k => ({ rotulo: TIPOS_DE_USO[k], n: Number(pedidos[k]) || 0 })).filter(i => i.n > 0);
    return { total: itens.reduce((s, i) => s + i.n, 0), itens };
}
