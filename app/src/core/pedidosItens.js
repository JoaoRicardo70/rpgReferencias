// ==========================================
// 📨 PEDIDOS DE ITEM, FORJA E TROCAS ENTRE JOGADORES — lógica pura (services/itensMesa.js grava).
//   mesas/<mesa>/itens/pedidos/<id> = { id, tipo: 'item', de, itemId, nome, raridade, qtd, recado, em }
//                                   | { id, tipo: 'forja', de, nome, ideia, tipoItem, materiais: [{ id, nome, qtd }], em }
//   mesas/<mesa>/itens/trocas/<id>  = { id, de, para, oferta: [itens], pede: [{ nome, qtd, raridade? }], recado, em }
// Na troca, o que foi oferecido já SAIU da ficha de quem ofereceu e fica guardado aqui até o outro aceitar, recusar ou o dono cancelar.
// ==========================================
import { normalizarGastos, listaDoInventario, quantidadeDe } from './mochilaItens.js';
import { quantidadeValida } from './catalogoItens.js';
import { chaveDaRaridade } from './danoRaridade.js';

export const LIMITES_PEDIDOS = { porJogador: 15, trocasPorJogador: 10, recado: 300, ideia: 1500, materiais: 20, itensNaTroca: 12 };
export const TIPOS_FORJA = [{ id: 'arma', rotulo: '⚔️ Arma' }, { id: 'armadura', rotulo: '🛡️ Armadura' }, { id: 'artefato', rotulo: '💍 Artefato' }, { id: 'consumivel', rotulo: '🧪 Poção ou consumível' }, { id: 'mundano', rotulo: '🧰 Outro item' }];

const texto = (t, max) => String(t ?? '').trim().slice(0, max).trim();
const idValido = (id) => /^[a-z]{2,6}_[A-Za-z0-9_-]{1,50}$/.test(String(id ?? ''));
export const novoId = (prefixo, agora = Date.now(), sorteio = Math.random) => `${prefixo}_${agora}_${Math.floor(sorteio() * 1e6)}`;

export function normalizarPedido(p) {
    if (!p || typeof p !== 'object' || !idValido(p.id) || !texto(p.de, 50)) return null;
    const base = { id: String(p.id), de: texto(p.de, 50), em: Number(p.em) || 0 };
    if (p.tipo === 'item') {
        const raridade = chaveDaRaridade(p.raridade);
        if (!texto(p.itemId, 100) || !raridade) return null;
        return { ...base, tipo: 'item', itemId: texto(p.itemId, 100), nome: texto(p.nome, 80) || 'Item', raridade, qtd: quantidadeValida(p.qtd), recado: texto(p.recado, LIMITES_PEDIDOS.recado) };
    }
    if (p.tipo === 'forja') {
        const nome = texto(p.nome, 80);
        const ideia = texto(p.ideia, LIMITES_PEDIDOS.ideia);
        if (!nome || !ideia) return null;
        return {
            ...base, tipo: 'forja', nome, ideia, tipoItem: TIPOS_FORJA.some(t => t.id === p.tipoItem) ? p.tipoItem : 'arma',
            materiais: normalizarGastos(p.materiais).slice(0, LIMITES_PEDIDOS.materiais),
        };
    }
    return null;
}
export const listarPedidos = (mapa) => Object.values(mapa || {}).map(normalizarPedido).filter(Boolean).sort((a, b) => a.em - b.em);
export const pedidosDe = (mapa, nome) => listarPedidos(mapa).filter(p => p.de === nome);
export const jaPediuItem = (mapa, nome, itemId, raridade) => pedidosDe(mapa, nome).some(p => p.tipo === 'item' && p.itemId === itemId && p.raridade === raridade);

export function normalizarTroca(t) {
    if (!t || typeof t !== 'object' || !idValido(t.id)) return null;
    const de = texto(t.de, 50);
    const para = texto(t.para, 50);
    const oferta = listaDoInventario(t.oferta).filter(i => String(i.nome || '').trim() && quantidadeDe(i) > 0);
    if (!de || !para || de === para || !oferta.length) return null;
    return { id: String(t.id), de, para, oferta, pede: normalizarGastos(t.pede).filter(g => g.nome).map(({ nome, qtd, raridade }) => ({ nome, qtd, ...(raridade ? { raridade } : {}) })), recado: texto(t.recado, LIMITES_PEDIDOS.recado), em: Number(t.em) || 0 };
}
export const listarTrocas = (mapa) => Object.values(mapa || {}).map(normalizarTroca).filter(Boolean).sort((a, b) => a.em - b.em);
// Trocas em que a pessoa participa; o Mestre vê todas (para desfazer uma que ficou parada).
export const trocasVisiveis = (mapa, nome, ehMestre = false) => listarTrocas(mapa).filter(t => ehMestre || t.de === nome || t.para === nome);
// Quantas coisas esperam resposta desta pessoa (o número no botão do menu).
export const quantosEsperam = (mesa, nome, ehMestre = false) => (ehMestre ? listarPedidos(mesa && mesa.pedidos).length : 0) + listarTrocas(mesa && mesa.trocas).filter(t => t.para === nome).length;
