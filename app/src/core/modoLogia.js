// ==========================================
// 🌫️ MODO LOGIA — lógica pura. Quem tem afinidade bastante com um elemento pode virar o próprio elemento. Quem libera é o MESTRE (não é por
// Domínio), por personagem e por elemento, no painel Vantagens Elementais: cenario.logias = { '<nome sanitizado>': ['fogo', 'raio verdadeiro'] }.
// O dono liga e desliga: ficha.logiaAtiva = '<elemento>' (um por vez). Sem a liberação, a marca da ficha não vale nada.
// Ligado: ataques Físicos sem energia não causam dano, nem com Dano Verdadeiro ou Lacerante (a energia Corpo não conta: é só força física).
// O Domínio Simples de quem golpeia ainda transforma essa Imunidade em Resistência (core/dominioSimples.js). E o corpo conta como aquele elemento, com as vantagens e desvantagens dele (core/vantagemElemental.js).
// ==========================================
import { lerCustosPorTurno } from './custoPorTurno.js';
import { ELEMENTOS_DO_GOLPE, idElementoDoGolpe } from './elementos.js';
import { NATUREZA_FISICA, ehGolpeSemFisico, infoTipoDano, normalizarTiposDano } from './tiposDano.js';

export const NOME_PASSO_LOGIA = 'Modo Logia';
export const LIMITE_LOGIAS = 10;
// Qualquer elemento do sistema pode virar Logia, menos o "sem elemento".
export const ELEMENTOS_LOGIA = ELEMENTOS_DO_GOLPE.filter(e => e.id !== 'fisico');

const lista = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
export const chaveDoNome = (nome) => String(nome || '').replace(/[.#$\[\]\/]/g, '_').trim();
const idLogia = (e) => { const id = idElementoDoGolpe(e); return id === 'fisico' ? '' : id; };

// Elementos que o Mestre liberou para este personagem.
export function logiasLiberadas(cenario, nome) {
    const chave = chaveDoNome(nome);
    const todas = cenario && cenario.logias;
    if (!chave || !todas || typeof todas !== 'object' || !Object.prototype.hasOwnProperty.call(todas, chave)) return [];
    return [...new Set(lista(todas[chave]).map(idLogia).filter(Boolean))].slice(0, LIMITE_LOGIAS);
}

// O elemento em que o personagem está transformado agora, ou ''.
export function logiaLigada(ficha, nome, cenario) {
    const id = idLogia(ficha && ficha.logiaAtiva);
    return id && logiasLiberadas(cenario, nome).includes(id) ? id : '';
}

// Novo `cenario.logias` com o elemento liberado ou retirado (não muda o original; personagem sem nenhum sai do mapa).
export function comLogia(logias, nome, elemento, liberar) {
    const chave = chaveDoNome(nome);
    const id = idLogia(elemento);
    const novo = { ...(logias && typeof logias === 'object' ? logias : {}) };
    if (!chave || !id) return novo;
    const outras = logiasLiberadas({ logias: novo }, chave).filter(e => e !== id);
    const proximas = liberar ? [...outras, id].slice(-LIMITE_LOGIAS) : outras;
    if (proximas.length > 0) novo[chave] = proximas; else delete novo[chave];
    return novo;
}

// O golpe só atravessou o corpo (passos de core/reducaoDano.js)? Aí nada dele pega: nem dano, nem estados, nem empurrão.
export const atravessouOCorpo = (passos) => (Array.isArray(passos) ? passos : []).some(p => p && p.origem === 'logia' && p.percentual >= 100);
export const PASSO_LOGIA = { nome: NOME_PASSO_LOGIA, percentual: 100, origem: 'logia' };
export const textoAtravessou = (nome) => `🌫️ o golpe atravessou o corpo de ${nome} (Modo Logia)`;

// Energias que o Feed diz que o golpe gastou, inclusive as escondidas (undefined = golpe desconhecido).
export const energiasNoFeed = (golpe) => (golpe && golpe.tipoAtaque ? [...lista(golpe.energiasUsadas), ...lista(golpe.energiasEscondidas)] : undefined);

// O Elemental inato gasta Mana, Aura e Chakra juntas (core/energiasDaFicha.js).
const doCustoPercentual = (p) => (String(p.vertente || '').toLowerCase().includes('elemental') ? ['mana', 'aura', 'chakra'] : [p.energiaCombustao || 'mana']);

// Energias de uma Habilidade usada no alvo: as do custo dela ou, sem custo próprio, as do Poder de onde ela vem. Sem nenhuma, é um golpe
// Físico comum ([]); já uma aura ou Expansão (`emArea`) só é Física se declarar um Tipo de Dano físico (senão null: não se sabe).
export function energiasDaHabilidade(hab, poder, emArea = false) {
    const custos = (bruto) => lerCustosPorTurno(bruto).custos.map(c => c.energia);
    const doPoder = poder ? [...custos(poder.custoPorTurno), ...((parseFloat(poder.custoPercentual) || 0) > 0 ? doCustoPercentual(poder) : [])] : [];
    const gastas = custos(hab && hab.custo);
    const energias = gastas.length > 0 ? gastas : doPoder;
    if (energias.length > 0) return [...new Set(energias)];
    const fisico = normalizarTiposDano(hab && hab.dano && hab.dano.tiposDano).some(id => infoTipoDano(id).natureza === NATUREZA_FISICA);
    return emArea && !fisico ? null : [];
}

// Golpe Físico sem energia nenhuma além do Corpo? `energias` = lista das gastas no golpe; undefined ou null = não se sabe (não conta como Físico puro).
export function ehFisicoSemEnergia({ elemento, energias, tiposDano } = {}) {
    if (!Array.isArray(energias) || energias.some(e => e && e !== 'corpo')) return false;
    const id = idElementoDoGolpe(elemento);
    return (!elemento || id === 'fisico') && !ehGolpeSemFisico(tiposDano);
}
