// ==========================================
// 🛡️ ESCOLHA DE DEFESA (aplicação). O Acerto com alvo fica guardado NESTE aparelho (o do atacante) até os alvos escolherem
// (core/escolhaDefesa.js); só ele publica o resultado. Fica no localStorage para sobreviver a um recarregamento.
// Sem mesa (offline) não há como perguntar: o chamador publica na hora, com a maior das duas CAs, como antes.
// ==========================================
import useStore from '../stores/useStore';
import { enviarParaFeed } from './firebase-sync';
import { dispararResultadoDoAcerto } from './gatilhosEventos';
import { calcularCA } from '../core/engine';
import { temAcertoAutomatico } from '../core/efeitosCondicionais';
import { acertoGarantidoPorExpansao } from '../core/expansaoDominio';
import { montarAlvoPersonagem } from '../core/alvoCombate';
import { BASE_CA } from '../core/utils';
import { getPoderParaDisputa } from '../core/disputaPoder';
import { acertoDeveFicarOculto, lerAcertoOculto } from '../core/dadosMestre';
import { lerPedidos, escolhasDoFeed, pedidoFechadoNoFeed, resolverPedido, textoDaRevelacao, mesmoNome, DEFESAS } from '../core/escolhaDefesa';

const PREFIXO = 'rpgDefesasPendentes';
const ouvintes = new Set();
let memoria = {}; // reserva para quando o localStorage falha
const soNaMemoria = new Set(); // chaves cuja última gravação no localStorage falhou

const estado = () => useStore.getState?.() || {};
const chave = () => `${PREFIXO}_${estado().mesaId || ''}_${estado().meuNome || ''}`;

// A reserva em memória só vale se o localStorage falhar: lista vazia no armazenamento (outra aba publicou) é lista vazia.
export function lerPendentes() {
    if (soNaMemoria.has(chave())) return memoria[chave()] || [];
    try {
        const bruto = localStorage.getItem(chave());
        const lista = bruto ? JSON.parse(bruto) : [];
        return Array.isArray(lista) ? lista : [];
    } catch (e) { return memoria[chave()] || []; }
}

function gravarPendentes(lista) {
    memoria[chave()] = lista;
    try {
        if (lista.length) localStorage.setItem(chave(), JSON.stringify(lista)); else localStorage.removeItem(chave());
        soNaMemoria.delete(chave());
    } catch (e) { soNaMemoria.add(chave()); }
    ouvintes.forEach(f => f());
}

const esquecer = (id) => gravarPendentes(lerPendentes().filter(p => p.id !== id));

export function ouvirPendentes(fn) {
    ouvintes.add(fn);
    const deOutraAba = (e) => { if (!e || !e.key || e.key.startsWith(PREFIXO)) fn(); };
    if (typeof window !== 'undefined') window.addEventListener('storage', deOutraAba);
    return () => { ouvintes.delete(fn); if (typeof window !== 'undefined') window.removeEventListener('storage', deOutraAba); };
}

export const temDefesaPendente = (nomeAtacante) => lerPendentes().some(p => mesmoNome(p.feedBase && p.feedBase.nome, nomeAtacante));

function fichaDe(nome) {
    const s = estado();
    if (mesmoNome(nome, s.meuNome)) return s.minhaFicha || null;
    return (s.personagens || {})[nome] || null;
}

function caDe(ficha, tipo) {
    try { return Number(calcularCA(ficha, tipo)) || (ficha ? 0 : BASE_CA); } catch (e) { return BASE_CA; }
}

export const valoresDeDefesa = (nome) => {
    const ficha = fichaDe(nome);
    return Object.fromEntries(DEFESAS.map(d => [d.id, ficha ? caDe(ficha, d.id) : BASE_CA]));
};

// Guarda o golpe e pede a escolha aos alvos. `itens` = alvosArea provisórios do chamador (só nome e extras são aproveitados).
// → true se o resultado ficou esperando; false se o chamador deve publicar na hora (sem mesa ou sem ninguém para escolher).
export function abrirPedidoDeDefesa({ feedData, itens, fichaAtacante, poderAtacante, atacanteSouEu = true, alvoPrincipal = null }) {
    const s = estado();
    if (!s.mesaId) return false;
    const alvos = (itens || []).map((item) => {
        const { nome, alvoId } = item;
        const ficha = fichaDe(nome);
        const proprio = mesmoNome(nome, feedData.nome);
        const alvo = ficha ? montarAlvoPersonagem(nome, ficha, s.divisorPoderMesa) : null;
        // As condições sobre o alvo (estado, vida...) só valem para o alvo escolhido; os outros de uma área só informam a defesa usada.
        const principal = !alvoPrincipal || mesmoNome(nome, alvoPrincipal.nome);
        const alvoDaCondicao = (d) => (principal && alvo ? { ...alvo, tipoDefesa: d } : { tipoDefesa: d });
        // 🌀 Dentro da Expansão de Domínio do atacante o acerto é garantido, seja qual for a defesa.
        const garantido = acertoGarantidoPorExpansao(fichaAtacante, ficha, s.cenario);
        const automatico = Object.fromEntries(DEFESAS.map(d => [d.id, garantido || temAcertoAutomatico(fichaAtacante, alvoDaCondicao(d.id))]));
        return { nome, escolher: !proprio, ...(proprio ? { escolhaFixa: 'evasiva' } : {}), automatico, extras: alvoId ? { alvoId } : {} };
    });
    if (!alvos.some(a => a.escolher)) return false;
    const id = `def-${feedData.ts}-${Math.floor(Math.random() * 1e6)}`;
    const feedBase = { ...feedData };
    delete feedBase.alvosArea;
    delete feedBase.acertoAutomatico;
    // O Acerto do Mestre sai oculto (ou não) conforme a escolha de AGORA, não a do momento da publicação.
    if (s.isMestre) feedBase.valorOculto = acertoDeveFicarOculto(feedData, { ehMestre: true, ocultarPorPadrao: lerAcertoOculto() });
    gravarPendentes([...lerPendentes(), { id, feedBase, alvos, poderAtacante, acertoTotal: feedData.acertoTotal, naturalD20: feedData.naturalD20 || null, atacanteSouEu }]);
    const nomes = alvos.filter(a => a.escolher).map(a => a.nome);
    enviarParaFeed({ tipo: 'sistema', nome: feedData.nome, ts: Date.now(), texto: `🛡️ ${feedData.nome} atacou ${nomes.join(', ')}: aguardando a escolha de defesa (Esquiva ou Bloqueio).`, defesaPedido: { id, alvos: nomes } });
    return true;
}

export function responderDefesa(pedidoId, alvo, escolha, { nome, porMestre = false } = {}) {
    const quem = nome || alvo;
    enviarParaFeed({ tipo: 'sistema', nome: quem, ts: Date.now(), texto: porMestre ? `🛡️ O Mestre escolheu a defesa de ${alvo}.` : `🛡️ ${alvo} escolheu a defesa.`, defesaEscolha: { id: pedidoId, alvo, escolha, porMestre } });
}

export function cancelarPedido(pedidoId, { nome = 'SISTEMA' } = {}) {
    esquecer(pedidoId);
    enviarParaFeed({ tipo: 'sistema', nome, ts: Date.now(), texto: `🛡️ ${nome} cancelou um ataque que aguardava a defesa.`, defesaCancelada: { id: pedidoId } });
}

const REPOSTAR_APOS_MS = 30000;
const FEED_CHEIO = 45; // o Feed guarda as últimas 50 entradas: com ele quase cheio, um pedido antigo pode ter saído
const repostadoEm = new Map();

// Só calcula com as fichas já carregadas (depois de um recarregamento elas chegam depois do Feed).
function fichasProntas(pendente) {
    const s = estado();
    // '' = nome que ainda não tem ficha salva (não bloqueia, como no salvamento); outro dono = a minha ainda não carregou.
    if (s.fichaDono && s.fichaDono !== s.meuNome) return false;
    return pendente.alvos.every(a => !!fichaDe(a.nome));
}

function publicar(id) {
    const pendente = lerPendentes().find(p => p.id === id);
    if (!pendente) return;
    const nomes = pendente.alvos.filter(a => a.escolher).map(a => a.nome);
    if (nomes.some(n => !(pendente.escolhas || {})[n]) || !fichasProntas(pendente)) return;
    // Sai da lista ANTES de publicar: o Feed muda a cada envio e não pode publicar duas vezes.
    esquecer(id);
    const s = estado();
    const { itens, revelacoes } = resolverPedido(pendente, pendente.escolhas, (a, escolha) => {
        const ficha = fichaDe(a.nome);
        return { defesa: caDe(ficha, escolha), poderAlvo: getPoderParaDisputa(ficha, s.divisorPoderMesa) };
    });
    const automatico = itens.length === 1 && !!itens[0].automatico;
    enviarParaFeed({ ...pendente.feedBase, ts: Date.now(), alvosArea: itens, defesaPedidoId: pendente.id, ...(automatico ? { acertoAutomatico: true } : {}) });
    revelacoes.forEach(r => enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: textoDaRevelacao(pendente.feedBase.nome, r) }));
    const textos = dispararResultadoDoAcerto(itens, { atacanteSouEu: pendente.atacanteSouEu, nomeAtacante: pendente.feedBase.nome });
    if (textos && textos.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `🔔 ${textos.join(' · ')}` });
}

// Publica o Acerto dos golpes guardados aqui em que todos já escolheram (e esquece os cancelados/já publicados). As escolhas
// ficam gravadas junto do golpe assim que chegam, porque o Feed só guarda as entradas recentes.
export function resolverPendentes(feed) {
    lerPendentes().forEach((pendente) => {
        const id = pendente.id;
        if (pedidoFechadoNoFeed(feed, id)) { esquecer(id); return; }
        const nomes = pendente.alvos.filter(a => a.escolher).map(a => a.nome);
        const escolhas = escolhasDoFeed(feed, id, nomes, pendente.escolhas);
        if (Object.keys(escolhas).length > Object.keys(pendente.escolhas || {}).length) gravarPendentes(lerPendentes().map(p => (p.id === id ? { ...p, escolhas } : p)));
        const faltam = nomes.filter(n => !escolhas[n]);
        if (faltam.length === 0) {
            // Entre abas do mesmo aparelho só uma publica.
            const travas = typeof navigator !== 'undefined' ? navigator.locks : null;
            if (travas && travas.request) travas.request(`rpg-${id}`, () => publicar(id));
            else publicar(id);
            return;
        }
        // O pedido saiu do Feed antes de todos escolherem: pede de novo a quem falta.
        // Só a janela recente conta: quem recarrega recebe apenas as últimas entradas, mesmo que este aparelho tenha mais.
        const noFeed = (feed || []).slice(-FEED_CHEIO).some(f => f && f.defesaPedido && f.defesaPedido.id === id);
        if (!noFeed && (feed || []).length >= FEED_CHEIO && Date.now() - (repostadoEm.get(id) || 0) > REPOSTAR_APOS_MS) {
            repostadoEm.set(id, Date.now());
            enviarParaFeed({ tipo: 'sistema', nome: pendente.feedBase.nome, ts: Date.now(), texto: `🛡️ ${pendente.feedBase.nome} ainda aguarda a defesa de ${faltam.join(', ')}.`, defesaPedido: { id, alvos: faltam } });
        }
    });
}

// Pedidos para a tela: os do Feed mais os guardados aqui que já saíram dele (para sempre dar para cancelar).
export function pedidosVisiveis(feed) {
    const lista = lerPedidos(feed);
    lerPendentes().forEach((p) => {
        if (lista.some(x => x.id === p.id) || pedidoFechadoNoFeed(feed, p.id)) return;
        lista.push({ id: p.id, atacante: p.feedBase.nome, ts: p.feedBase.ts, alvos: p.alvos.filter(a => a.escolher).map(a => a.nome), escolhas: p.escolhas || {} });
    });
    return lista;
}
