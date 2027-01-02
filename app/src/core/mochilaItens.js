// ==========================================
// 🎒 ENTRAR E SAIR DO INVENTÁRIO — lógica pura, para o Catálogo de Itens, a Forja e as Trocas.
// Trabalha em cima da lista `ficha.inventario` como ela está no servidor (services/itensMesa.js roda estas funções dentro de uma
// transação): ou a conta fecha inteira, ou nada muda. As marcas concedidoEm (item novo) e editadoEm (quantidade mudou) fazem a ficha
// aberta do dono aceitar a mudança mesmo no meio de uma edição (core/utils.js > mesclarComRemoto).
// Gasto: { id, qtd } (um item certo) ou { nome, qtd, raridade? } (qualquer pilha com esse nome; sem raridade, sai primeiro a mais comum).
// ==========================================
import { canonico } from './utils.js';
import { simplificarNome } from './catalogoItens.js';
import { chaveDaRaridade, RARIDADES_PADRAO } from './danoRaridade.js';

const arred = (n) => Math.round(n * 100) / 100;
export const listaDoInventario = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []).filter(i => i && typeof i === 'object');
// Sem quantidade gravada conta como 1 (a mesma regra da Mochila e do Arsenal).
export function quantidadeDe(item) {
    const q = item && item.quantidade;
    if (q === undefined || q === null || q === '') return item ? 1 : 0;
    const n = Number(q);
    return Number.isFinite(n) ? Math.max(0, arred(n)) : 0;
}
const raridadeDe = (i) => chaveDaRaridade(i.raridade) || (i.raridade ? String(i.raridade) : 'comum');
const ordemDaRaridade = (i) => { const n = RARIDADES_PADRAO.indexOf(raridadeDe(i)); return n < 0 ? RARIDADES_PADRAO.length : n; };
const casaComGasto = (i, g) => podeSair(i) && (g.id !== undefined ? String(i.id) === String(g.id) : simplificarNome(i.nome) === simplificarNome(g.nome) && (!g.raridade || raridadeDe(i) === g.raridade));
const ehPilha = (i) => i.tipo === 'consumivel' || i.tipo === 'mundano';
// O que pode sair da ficha: tem nome, não está equipado e sobrou pelo menos um.
export const podeSair = (i) => !!(i && String(i.nome || '').trim() && !i.equipado && quantidadeDe(i) > 0);
export const itensQuePodemSair = (lista) => listaDoInventario(lista).filter(podeSair);
export const materiaisDaMochila = (lista) => itensQuePodemSair(lista).filter(ehPilha);
export const quantosTem = (lista, nome, raridade = '') => arred(listaDoInventario(lista).filter(i => casaComGasto(i, { nome, raridade })).reduce((s, i) => s + quantidadeDe(i), 0));

// Junta gastos repetidos e joga fora quantidade zero ou inválida.
export function normalizarGastos(gastos) {
    const saida = [];
    (Array.isArray(gastos) ? gastos : Object.values(gastos || {})).forEach((g) => {
        const qtd = arred(Number(g && g.qtd));
        if (!(qtd > 0)) return;
        const temId = g.id !== undefined && g.id !== null && g.id !== '';
        const nome = String(g.nome || '').trim().slice(0, 80);
        if (!temId && !nome) return;
        const raridade = temId ? '' : chaveDaRaridade(g.raridade);
        const igual = saida.find(s => (temId ? String(s.id) === String(g.id) : s.id === undefined && simplificarNome(s.nome) === simplificarNome(nome) && (s.raridade || '') === raridade));
        if (igual) igual.qtd = arred(igual.qtd + qtd); else saida.push({ ...(temId ? { id: g.id } : {}), ...(nome ? { nome } : {}), ...(raridade ? { raridade } : {}), qtd });
    });
    return saida;
}

// Tira da lista: { ok: true, lista, saiu: [itens com a quantidade que saiu] } ou { ok: false, falta: [{ nome, tem, precisa }] }.
export function retirarItens(inventario, gastos, agora = Date.now()) {
    const lista = listaDoInventario(inventario).map(i => ({ ...i }));
    const falta = [];
    const saiu = [];
    // Primeiro o que pede um item ou raridade certos; "qualquer raridade" fica com o que sobrar.
    const precisao = (g) => (g.id !== undefined ? 0 : g.raridade ? 1 : 2);
    normalizarGastos(gastos).sort((a, b) => precisao(a) - precisao(b)).forEach((g) => {
        const servem = lista.filter(i => casaComGasto(i, g)).sort((a, b) => ordemDaRaridade(a) - ordemDaRaridade(b));
        const tem = arred(servem.reduce((s, i) => s + quantidadeDe(i), 0));
        if (tem < g.qtd) { falta.push({ nome: (servem[0] && servem[0].nome) || g.nome || 'item', tem, precisa: g.qtd }); return; }
        let resta = g.qtd;
        servem.forEach((i) => {
            if (resta <= 0) return;
            const leva = Math.min(resta, quantidadeDe(i));
            saiu.push({ ...JSON.parse(JSON.stringify(i)), quantidade: leva });
            i.quantidade = arred(quantidadeDe(i) - leva);
            i.editadoEm = agora;
            resta = arred(resta - leva);
        });
    });
    if (falta.length) return { ok: false, falta };
    return { ok: true, lista: lista.filter(i => !(i.editadoEm === agora && quantidadeDe(i) <= 0)), saiu };
}

function idLivre(lista, agora) {
    const ocupados = new Set(lista.map(i => String(i.id)));
    let id = agora;
    while (ocupados.has(String(id))) id += 1;
    return id;
}
const MARCAS_DO_DONO = ['id', 'concedidoEm', 'editadoEm', 'formaAtivaId', 'configAtivaId', 'efeitosAtivos'];
const assinatura = (i) => canonico({ n: simplificarNome(i.nome), t: i.tipo, r: raridadeDe(i), s: i.suporte, d: String(i.desc || '').trim() });

// Põe itens na lista. Poção e material iguais (nome, raridade, efeito e descrição) somam na pilha; arma e armadura entram separadas.
// `manterId`: o item que volta ao dono (troca desfeita) recupera o id antigo, se ninguém o usa (o Poder preso à arma continua preso).
export function juntarItens(inventario, itens, agora = Date.now(), { manterId = false } = {}) {
    const lista = listaDoInventario(inventario).map(i => ({ ...i }));
    (Array.isArray(itens) ? itens : []).filter(Boolean).forEach((item) => {
        const novo = JSON.parse(JSON.stringify(item));
        MARCAS_DO_DONO.forEach((k) => { delete novo[k]; });
        novo.equipado = false;
        const qtd = quantidadeDe(item);
        const pilha = ehPilha(novo) ? lista.find(i => ehPilha(i) && !i.equipado && assinatura(i) === assinatura(novo)) : null;
        if (pilha) { pilha.quantidade = arred(quantidadeDe(pilha) + qtd); pilha.editadoEm = agora; return; }
        const mesmoId = manterId && item.id !== undefined && item.id !== null && !lista.some(i => String(i.id) === String(item.id));
        lista.push({ ...novo, id: mesmoId ? item.id : idLivre(lista, agora), quantidade: qtd, concedidoEm: agora });
    });
    return lista;
}

// Gasta e recebe na mesma conta (Forja, troca de material, aceitar uma troca).
export function trocarItens(inventario, { saem = [], entram = [] }, agora = Date.now()) {
    const r = retirarItens(inventario, saem, agora);
    return r.ok ? { ...r, lista: juntarItens(r.lista, entram, agora) } : r;
}

export const descreverItens = (itens) => (itens || []).map(i => `${quantidadeDe(i) === 1 ? '' : `${quantidadeDe(i).toLocaleString('pt-BR')}× `}${i.nome}`).join(', ');
export const descreverFalta = (falta) => (falta || []).map(f => `${f.nome} (tem ${f.tem.toLocaleString('pt-BR')} de ${f.precisa.toLocaleString('pt-BR')})`).join(', ');
