// 🎒 Catálogo de Itens, pedidos, Forja e trocas: gravação em mesas/<mesa>/itens e no inventário das fichas. As regras ficam em
// core/catalogoItens.js, core/mochilaItens.js e core/pedidosItens.js.
// Regra de ouro: primeiro RESERVA o pedido/troca (transação que o tira do banco — só um aparelho consegue), depois mexe no inventário
// numa transação só; se a segunda parte falhar, o pedido volta. Assim um duplo clique, ou dois Mestres ao mesmo tempo, não entregam duas vezes.
import { ref, get, set, update, remove, onValue, runTransaction } from 'firebase/database';
import { db } from './firebase-config';
import useStore, { sanitizarNome } from '../stores/useStore';
import { enviarParaFeed, salvarFirebaseImediato } from './firebase-sync';
import { temChaveInvalida } from '../core/backupFicha';
import { normalizarEntrada, itemDoCatalogo, normalizarTaxa, acharPorNome, raridadesDaEntrada, quantidadeValida, LIMITES_ITENS, LIMITE_TAXAS, listarTaxas } from '../core/catalogoItens';
import { retirarItens, juntarItens, trocarItens, descreverItens, descreverFalta, normalizarGastos } from '../core/mochilaItens';
import { LIMITES_PEDIDOS, normalizarPedido, normalizarTroca, listarPedidos, listarTrocas, novoId } from '../core/pedidosItens';

const SEM_CONEXAO = 'Sem conexão com a mesa. Nada mudou; tente de novo.';
const RECUSOU = 'O servidor recusou a gravação. Nada mudou.';
const caminho = (mesaId, resto = '') => `mesas/${mesaId}/itens${resto ? `/${resto}` : ''}`;
const limpo = (v) => JSON.parse(JSON.stringify(v));
const eu = () => sanitizarNome(useStore.getState().meuNome);
const avisarMesa = (texto) => enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto });

export function escutarItens(callback, aoErro) {
    const { mesaId } = useStore.getState();
    if (!db || !mesaId) return () => {};
    return onValue(ref(db, caminho(mesaId)), (snap) => {
        const v = snap.val() || {};
        callback({ catalogo: v.catalogo || {}, ocultos: v.ocultos || {}, pedidos: v.pedidos || {}, trocas: v.trocas || {}, taxas: v.taxas || {} });
    }, (erro) => { if (aoErro) aoErro(erro); });
}

// Uma leitura só (a Sexta-Feira consulta o catálogo por aqui).
export async function lerItensDaMesa() {
    const { mesaId } = useStore.getState();
    if (!db || !mesaId) throw new Error(SEM_CONEXAO);
    return (await get(ref(db, caminho(mesaId)))).val() || {};
}

async function gravar(resto, valor) {
    const { mesaId } = useStore.getState();
    if (!db || !mesaId) return false;
    try {
        if (valor === null || valor === undefined) await remove(ref(db, caminho(mesaId, resto)));
        else await set(ref(db, caminho(mesaId, resto)), limpo(valor));
        return true;
    } catch (e) { return false; }
}

// Tira um pedido/troca do banco e devolve o que estava lá (null = outro aparelho já resolveu).
async function reservar(resto) {
    const { mesaId } = useStore.getState();
    if (!db || !mesaId) return { erro: SEM_CONEXAO };
    let guardado = null;
    try {
        const r = await runTransaction(ref(db, caminho(mesaId, resto)), (atual) => { guardado = atual; return null; });
        return r && r.committed && guardado ? { valor: guardado } : { erro: 'Isso já foi resolvido em outro aparelho.' };
    } catch (e) { return { erro: SEM_CONEXAO }; }
}

// Roda `conta(lista)` → { ok, lista, ... } | { ok: false, falta } no inventário de alguém, numa transação. Devolve { ok, ...conta } | { ok: false, erro }.
async function mexerNoInventario(nome, conta) {
    const st = useStore.getState();
    const dono = sanitizarNome(nome);
    if (!db || !st.mesaId || !dono) return { ok: false, erro: SEM_CONEXAO };
    const minha = dono === eu();
    if (!minha && !(st.personagens || {})[dono]) return { ok: false, erro: `Não encontrei a ficha de ${nome}.` };
    try {
        // O que ainda espera o salvamento automático vai primeiro: a transação lê a ficha como ela está no servidor.
        if (minha) await salvarFirebaseImediato();
        let feita = null;
        const r = await runTransaction(ref(db, `mesas/${st.mesaId}/personagens/${dono}/inventario`), (atual) => {
            feita = conta(atual);
            if (feita.ok) return limpo(feita.lista);
            // A 1ª passada pode vir sem nada (o aparelho ainda não leu): devolver o mesmo valor faz o servidor mandar o de verdade.
            return atual === null ? null : undefined;
        });
        if (feita && !feita.ok) return { ok: false, falta: feita.falta, erro: `Falta ${descreverFalta(feita.falta)}.` };
        return r && r.committed ? { ...feita, ok: true } : { ok: false, erro: RECUSOU };
    } catch (e) { return { ok: false, erro: RECUSOU }; }
}

// A 2ª parte falhou: põe a troca de volta na lista. Se nem isso der, conta no Feed o que estava guardado, para o Mestre entregar de novo.
async function voltarTroca(id, valor, erro) {
    if (await gravar(`trocas/${id}`, valor)) return { ok: false, erro: `${erro} A troca continua na lista.` };
    const t = normalizarTroca({ ...valor, id });
    const perdido = t ? descreverItens(t.oferta) : 'os itens';
    avisarMesa(`⚠️ A troca de ${t ? t.de : 'alguém'} se perdeu no meio. Mestre, entregue de novo: ${perdido}.`);
    return { ok: false, erro: `${erro} E não consegui devolver a troca à lista. Avise o Mestre: estava guardado ${perdido}.` };
}

// '' quando a ficha tem tudo (ou não deu para ler agora: a transação confere de novo).
async function oQueFalta(nome, gastos) {
    const { mesaId } = useStore.getState();
    try {
        const r = retirarItens((await get(ref(db, `mesas/${mesaId}/personagens/${sanitizarNome(nome)}/inventario`))).val(), gastos);
        return r.ok ? '' : `Falta ${descreverFalta(r.falta)}.`;
    } catch (e) { return ''; }
}

const soMestre = () => (useStore.getState().isMestre ? '' : 'Só o Mestre pode fazer isso.');

// ---------- catálogo (Mestre) ----------
export async function salvarEntrada(bruta, mesa) {
    const erro = soMestre();
    if (erro) return { ok: false, erro };
    const e = normalizarEntrada(bruta);
    if (!e) return { ok: false, erro: 'Falta o nome do item.' };
    if (temChaveInvalida({ ...e, versoes: Object.values(e.versoes) })) return { ok: false, erro: 'Há um campo com nome que o servidor não aceita (. # $ [ ] /).' };
    if (JSON.stringify(e).length > LIMITES_ITENS.bytes) return { ok: false, erro: 'O item ficou grande demais (reduza textos ou imagens).' };
    const atuais = (mesa && mesa.catalogo) || {};
    if (!atuais[e.id] && Object.keys(atuais).length >= LIMITES_ITENS.entradas) return { ok: false, erro: `O catálogo da mesa guarda até ${LIMITES_ITENS.entradas} itens próprios.` };
    return (await gravar(`catalogo/${e.id}`, e)) ? { ok: true } : { ok: false, erro: RECUSOU };
}
// Item da mesa some de vez; item que vem com o app só fica escondido (dá para mostrar de novo).
export async function apagarEntrada(entrada) {
    const erro = soMestre();
    if (erro) return { ok: false, erro };
    const ok = entrada.doApp ? await gravar(`ocultos/${entrada.id}`, true) : await gravar(`catalogo/${entrada.id}`, null);
    return ok ? { ok: true } : { ok: false, erro: RECUSOU };
}
export const mostrarEntrada = async (id) => (soMestre() ? { ok: false, erro: soMestre() } : (await gravar(`ocultos/${id}`, null)) ? { ok: true } : { ok: false, erro: RECUSOU });
export const restaurarEntrada = async (id) => (soMestre() ? { ok: false, erro: soMestre() } : (await gravar(`catalogo/${id}`, null)) ? { ok: true } : { ok: false, erro: RECUSOU });

// ---------- entrega e pedidos ----------
export async function entregarItem({ entrada, raridade, qtd, alvos }) {
    const saida = { dados: [], falhas: [] };
    const erro = soMestre();
    if (erro) return { ...saida, falhas: [{ nome: '', erro }] };
    const item = itemDoCatalogo(entrada, raridade, qtd);
    if (!item) return { ...saida, falhas: [{ nome: '', erro: 'Esse item não tem essa raridade.' }] };
    for (const nome of alvos || []) {
        const r = await mexerNoInventario(nome, l => ({ ok: true, lista: juntarItens(l, [item]) }));
        if (r.ok) saida.dados.push(nome); else saida.falhas.push({ nome, erro: r.erro });
    }
    const { personagens } = useStore.getState();
    const jogadores = saida.dados.filter(n => { const f = (personagens || {})[n]; return !(f && (f.isNPC || (f.bio && f.bio.mesa === 'npc'))); });
    if (jogadores.length) avisarMesa(`🎒 ${jogadores.join(', ')} ${jogadores.length > 1 ? 'receberam' : 'recebeu'} ${descreverItens([item])}.`);
    return saida;
}

async function criarPedido(pedido, mesa) {
    const p = normalizarPedido({ ...pedido, id: novoId('ped'), de: eu(), em: Date.now() });
    if (!p) return { ok: false, erro: 'Faltou preencher alguma coisa.' };
    if (listarPedidos(mesa && mesa.pedidos).filter(x => x.de === p.de).length >= LIMITES_PEDIDOS.porJogador) return { ok: false, erro: `Você já tem ${LIMITES_PEDIDOS.porJogador} pedidos esperando o Mestre.` };
    return (await gravar(`pedidos/${p.id}`, p)) ? { ok: true, pedido: p } : { ok: false, erro: RECUSOU };
}
export async function pedirItem({ entrada, raridade, qtd, recado }, mesa) {
    const r = await criarPedido({ tipo: 'item', itemId: entrada.id, nome: entrada.nome, raridade, qtd, recado }, mesa);
    if (r.ok) avisarMesa(`📨 ${r.pedido.de} pediu ${descreverItens([{ nome: r.pedido.nome, quantidade: r.pedido.qtd }])} ao Mestre.`);
    return r;
}
export async function pedirForja({ nome, ideia, tipoItem, materiais }, mesa) {
    const r = await criarPedido({ tipo: 'forja', nome, ideia, tipoItem, materiais }, mesa);
    if (r.ok) avisarMesa(`⚒️ ${r.pedido.de} quer forjar "${r.pedido.nome}".`);
    return r;
}
// Quem pediu desiste (sem aviso); o Mestre nega (com aviso).
export async function tirarPedido(pedido) {
    const { isMestre } = useStore.getState();
    if (!isMestre && pedido.de !== eu()) return { ok: false, erro: 'Esse pedido não é seu.' };
    const r = await reservar(`pedidos/${pedido.id}`);
    if (r.erro) return { ok: false, erro: r.erro };
    if (pedido.de !== eu()) avisarMesa(`❌ O Mestre negou o pedido de ${pedido.de}: ${pedido.nome}.`);
    return { ok: true };
}

async function resolverPedido(pedido, conta, aviso) {
    const erro = soMestre();
    if (erro) return { ok: false, erro };
    const reserva = await reservar(`pedidos/${pedido.id}`);
    if (reserva.erro) return { ok: false, erro: reserva.erro };
    const r = await mexerNoInventario(pedido.de, conta);
    if (!r.ok) {
        const voltou = await gravar(`pedidos/${pedido.id}`, reserva.valor);
        return { ok: false, erro: `${r.erro}${voltou ? '' : ' E não consegui devolver o pedido à lista: o jogador precisa pedir de novo.'}` };
    }
    avisarMesa(aviso(r));
    return { ok: true };
}
// O Mestre pode mudar a quantidade e a raridade antes de aprovar.
export function aprovarItem(pedido, { entrada, raridade, qtd }) {
    const item = itemDoCatalogo(entrada, raridade || pedido.raridade, qtd || pedido.qtd);
    if (!item) return Promise.resolve({ ok: false, erro: 'Esse item não está mais no catálogo (ou não tem essa raridade).' });
    return resolverPedido(pedido, l => ({ ok: true, lista: juntarItens(l, [item]) }), () => `🎒 ${pedido.de} recebeu ${descreverItens([item])}.`);
}
// `item` = a peça como o Mestre decidiu; `gastos` = [{ id, qtd }] da mochila de quem pediu.
export function aprovarForja(pedido, { item, gastos }) {
    return resolverPedido(pedido, l => trocarItens(l, { saem: gastos, entram: [item] }), r => `⚒️ ${pedido.de} forjou ${descreverItens([item])}${r.saiu.length ? ` gastando ${descreverItens(r.saiu)}` : ''}.`);
}

// ---------- troca de materiais pela taxa do Mestre ----------
export async function salvarTaxas(taxas, mesa) {
    const erro = soMestre();
    if (erro) return { ok: false, erro };
    const novas = (Array.isArray(taxas) ? taxas : [taxas]).map(normalizarTaxa).filter(Boolean);
    if (!novas.length) return { ok: false, erro: 'Escolha dois materiais diferentes.' };
    const { mesaId } = useStore.getState();
    if (!db || !mesaId) return { ok: false, erro: SEM_CONEXAO };
    if (new Set([...listarTaxas(mesa && mesa.taxas), ...novas].map(t => t.id)).size > LIMITE_TAXAS) return { ok: false, erro: `No máximo ${LIMITE_TAXAS} taxas.` };
    try { await update(ref(db, caminho(mesaId, 'taxas')), Object.fromEntries(novas.map(t => [t.id, t]))); return { ok: true }; } catch (e) { return { ok: false, erro: RECUSOU }; }
}
export const apagarTaxa = async (id) => (soMestre() ? { ok: false, erro: soMestre() } : (await gravar(`taxas/${id}`, null)) ? { ok: true } : { ok: false, erro: RECUSOU });

export async function converterMaterial(taxa, vezes, catalogo) {
    const destino = acharPorNome(catalogo, taxa.para);
    if (!destino) return { ok: false, erro: `"${taxa.para}" não está mais no catálogo.` };
    const n = quantidadeValida(vezes);
    const item = { ...itemDoCatalogo(destino, raridadesDaEntrada(destino)[0], 1), quantidade: taxa.paraQtd * n };
    const r = await mexerNoInventario(eu(), l => trocarItens(l, { saem: [{ nome: taxa.de, qtd: taxa.deQtd * n }], entram: [item] }));
    if (r.ok) avisarMesa(`🔄 ${eu()} trocou ${descreverItens(r.saiu)} por ${descreverItens([item])}.`);
    return r;
}

// ---------- troca entre jogadores ----------
export async function oferecerTroca({ para, oferta, pede, recado }, mesa) {
    const de = eu();
    const destino = sanitizarNome(para);
    if (!destino || destino === de) return { ok: false, erro: 'Escolha com quem trocar.' };
    const gastos = normalizarGastos(oferta);
    if (!gastos.length) return { ok: false, erro: 'Escolha o que você oferece.' };
    // Pedido sem quantidade não pode virar presente em silêncio.
    const semQtd = (Array.isArray(pede) ? pede : []).find(p => p && String(p.nome || '').trim() && !(Number(p.qtd) > 0));
    if (semQtd) return { ok: false, erro: `Diga quantos você quer de ${String(semQtd.nome).trim()}.` };
    if (gastos.length > LIMITES_PEDIDOS.itensNaTroca) return { ok: false, erro: `No máximo ${LIMITES_PEDIDOS.itensNaTroca} itens por troca.` };
    if (listarTrocas(mesa && mesa.trocas).filter(t => t.de === de).length >= LIMITES_PEDIDOS.trocasPorJogador) return { ok: false, erro: 'Você já tem trocas demais esperando resposta.' };
    const r = await mexerNoInventario(de, l => retirarItens(l, gastos));
    if (!r.ok) return r;
    const troca = { id: novoId('tro'), de, para: destino, oferta: r.saiu, pede: normalizarGastos(pede), recado: String(recado || '').slice(0, LIMITES_PEDIDOS.recado), em: Date.now() };
    if (!(await gravar(`trocas/${troca.id}`, troca))) {
        const volta = await mexerNoInventario(de, l => ({ ok: true, lista: juntarItens(l, r.saiu, Date.now(), { manterId: true }) }));
        return { ok: false, erro: volta.ok ? RECUSOU : `Não consegui abrir a troca nem devolver ${descreverItens(r.saiu)}. Avise o Mestre para entregar de novo.` };
    }
    const pedeTexto = troca.pede.length ? ` por ${descreverItens(troca.pede.map(p => ({ nome: p.nome, quantidade: p.qtd })))}` : ' de presente';
    avisarMesa(`🤝 ${de} ofereceu ${descreverItens(r.saiu)} a ${destino}${pedeTexto}.`);
    return { ok: true };
}

export async function aceitarTroca(troca) {
    const quem = eu();
    if (troca.para !== quem) return { ok: false, erro: 'Essa troca não é com você.' };
    // Confere antes de reservar: quem não tem o que foi pedido nem chega a tirar a troca da lista.
    const falta = await oQueFalta(quem, troca.pede);
    if (falta) return { ok: false, erro: falta };
    const reserva = await reservar(`trocas/${troca.id}`);
    if (reserva.erro) return { ok: false, erro: reserva.erro };
    const t = normalizarTroca({ ...reserva.valor, id: troca.id });
    if (!t) return voltarTroca(troca.id, reserva.valor, 'Essa troca está com defeito.');
    const r = await mexerNoInventario(quem, l => trocarItens(l, { saem: t.pede, entram: t.oferta }));
    if (!r.ok) return voltarTroca(troca.id, reserva.valor, r.erro);
    if (r.saiu.length) {
        const pago = await mexerNoInventario(t.de, l => ({ ok: true, lista: juntarItens(l, r.saiu) }));
        // Não chegou agora: vira um presente esperando na lista dele, nada se perde.
        if (!pago.ok) {
            const guardou = await gravar(`trocas/${troca.id}`, { id: troca.id, de: quem, para: t.de, oferta: r.saiu, pede: [], recado: 'Pagamento da troca', em: Date.now() });
            return { ok: true, aviso: guardou ? `Você recebeu a sua parte. O pagamento ficou esperando ${t.de} aceitar.` : `Você recebeu a sua parte, mas o pagamento (${descreverItens(r.saiu)}) não chegou a ${t.de}. Avise o Mestre.` };
        }
    }
    avisarMesa(`🤝 Troca feita: ${quem} recebeu ${descreverItens(t.oferta)}${r.saiu.length ? ` e ${t.de} recebeu ${descreverItens(r.saiu)}` : ` de ${t.de}`}.`);
    return { ok: true };
}

// Recusar (quem recebeu), desistir (quem ofereceu) ou desfazer (Mestre): o oferecido volta ao dono.
export async function encerrarTroca(troca) {
    const quem = eu();
    if (troca.para !== quem && troca.de !== quem && !useStore.getState().isMestre) return { ok: false, erro: 'Essa troca não é sua.' };
    const reserva = await reservar(`trocas/${troca.id}`);
    if (reserva.erro) return { ok: false, erro: reserva.erro };
    const t = normalizarTroca({ ...reserva.valor, id: troca.id }) || troca;
    const st = useStore.getState();
    // A ficha de quem ofereceu foi apagada: não há para quem devolver, e o Mestre consegue limpar a lista.
    const fichas = Object.keys(st.personagens || {});
    if (st.isMestre && t.de !== quem && fichas.length > 0 && !fichas.includes(t.de)) {
        const aviso = `A ficha de ${t.de} não existe mais: a troca saiu da lista (${descreverItens(t.oferta)}).`;
        avisarMesa(`🤝 ${aviso}`);
        return { ok: true, aviso };
    }
    const r = await mexerNoInventario(t.de, l => ({ ok: true, lista: juntarItens(l, t.oferta, Date.now(), { manterId: true }) }));
    if (!r.ok) return voltarTroca(troca.id, reserva.valor, `Não consegui devolver os itens a ${t.de}.`);
    if (troca.para === quem) avisarMesa(`✋ ${quem} recusou a troca de ${troca.de}.`);
    return { ok: true };
}
