// 🌀 Ações sobre uma Expansão de Domínio aberta (etapa 2): atravessar a barreira (teste), golpear a barreira, o Totem,
// liberar alguém, desfazer e as tentativas descritas. A regra fica em core/barreiraExpansao.js.
// A Expansão mora na ficha do dono (`poderes[i].expansaoAtiva`): a própria ficha (ou a de um NPC no app do Mestre) muda pelo
// store; a de outro jogador, por transação no caminho do item (não sobrescreve o resto da ficha).
import { ref, runTransaction, set, remove, push } from 'firebase/database';
import { db } from './firebase-config';
import useStore, { sanitizarNome } from '../stores/useStore';
import { enviarParaFeed, salvarFirebaseImediato, salvarFichaAlvoImediato, salvarCamposPersonagem } from './firebase-sync';
import { getPoderDeEntidade } from '../core/disputaPoder';
import { getPosicaoEntidade } from '../core/alcance';
import { ehNpc } from '../core/tipoPersonagem';
import { camposPosicaoNaCena } from '../core/gavetaNpc';
import { normalizarExpansao } from '../core/expansaoDominio';
import { resolverTesteDaBarreira, descreverTeste, golpearBarreira, casaDaTravessia } from '../core/barreiraExpansao';

const estado = () => useStore.getState();
const ehEu = (nome) => sanitizarNome(nome || '') === sanitizarNome(estado().meuNome || '');
export const fichaDe = (nome) => (ehEu(nome) ? estado().minhaFicha : (estado().personagens || {})[nome]);
const caminhoMesa = () => `mesas/${estado().mesaId}`;

// Muda `expansaoAtiva` do item `poderId` na ficha de `dono`. `mutar(ativa)` muda o objeto (ou devolve false para desistir).
// → Promise<{ ok, antes, depois }>.
export async function alterarExpansaoAtiva(dono, poderId, mutar) {
    const st = estado();
    const local = ehEu(dono) || (st.isMestre && ehNpc((st.personagens || {})[dono]));
    if (local) {
        let antes = null; let depois = null; let ok = false;
        st.updateFichaAlvo(dono, (f) => {
            const p = (f.poderes || []).find(x => x && String(x.id) === String(poderId));
            if (!p || !p.expansaoAtiva) return;
            antes = JSON.parse(JSON.stringify(p.expansaoAtiva));
            if (mutar(p.expansaoAtiva) === false) return;
            depois = JSON.parse(JSON.stringify(p.expansaoAtiva));
            ok = true;
        });
        if (ok) await (ehEu(dono) ? salvarFirebaseImediato() : salvarFichaAlvoImediato(dono)).catch(() => {});
        return { ok, antes, depois };
    }
    const ficha = fichaDe(dono);
    const indice = (ficha?.poderes || []).findIndex(x => x && String(x.id) === String(poderId));
    if (!db || !st.mesaId || indice < 0) return { ok: false, antes: null, depois: null };
    let antes = null;
    try {
        // Transação no ITEM inteiro: confere o id (a lista pode ter mudado de ordem) antes de mexer.
        const r = await runTransaction(ref(db, `${caminhoMesa()}/personagens/${sanitizarNome(dono)}/poderes/${indice}`), (item) => {
            if (item === null) return null; // cache vazio: o servidor manda o valor real e a transação roda de novo
            if (!item || String(item.id) !== String(poderId) || !item.expansaoAtiva) return undefined;
            antes = JSON.parse(JSON.stringify(item.expansaoAtiva));
            const copia = JSON.parse(JSON.stringify(item));
            if (mutar(copia.expansaoAtiva) === false) return undefined;
            return copia;
        });
        const val = r && r.snapshot ? r.snapshot.val() : null;
        return { ok: !!(r && r.committed && val && String(val.id) === String(poderId)), antes, depois: val ? val.expansaoAtiva || null : null };
    } catch (e) {
        return { ok: false, antes: null, depois: null };
    }
}

// Põe o token na casa `pos` (cena da Expansão).
function moverToken(nome, cenaId, pos) {
    if (ehEu(nome)) {
        estado().updateFicha((f) => {
            if (!f.posicoes) f.posicoes = {};
            const p = { x: pos.x, y: pos.y, z: pos.z || 0, cenaId };
            f.posicoes[cenaId] = p;
            f.posicao = { ...p };
        });
        return salvarFirebaseImediato().catch(() => {});
    }
    return salvarCamposPersonagem(nome, camposPosicaoNaCena(cenaId, pos));
}

// 🚪 Tentar atravessar a borda. `exp` = { dono, poder, ativa }. Os números saem só para o Mestre; o resultado aparece no Mapa.
export function tentarAtravessar({ nomeMover, exp, sentido, ajuda = '', rng }) {
    const fichaMover = fichaDe(nomeMover);
    const fichaDono = fichaDe(exp.dono);
    if (!fichaMover || !fichaDono) return { sucesso: false };
    const config = normalizarExpansao(exp.poder.expansao);
    const divisor = estado().divisorPoderMesa;
    const r = resolverTesteDaBarreira({
        fichaMover, fichaDono, tipo: config.tipo, sentido, barreira: exp.ativa.barreira, ajuda, rolar: rng,
        poderMover: getPoderDeEntidade(fichaMover, divisor), poderDono: getPoderDeEntidade(fichaDono, divisor),
    });
    if (r.sucesso) {
        const pos = getPosicaoEntidade(fichaMover, exp.ativa.cenaId) || { x: exp.ativa.x, y: exp.ativa.y, z: 0 };
        moverToken(nomeMover, exp.ativa.cenaId, casaDaTravessia(exp.ativa, pos, sentido));
    }
    enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `🚪 ${nomeMover} tenta ${sentido === 'sair' ? 'sair da' : 'entrar na'} Expansão ${exp.poder.nome}.`, textoMestre: descreverTeste(nomeMover, r) });
    return r;
}

// 💥 Golpe num lado da barreira (dano na escala exibida). O jogador vê só que golpeou; o Mestre vê quanto sobrou.
export async function golpearABarreira({ nomeAtacante, exp, lado, dano }) {
    let info = { quebrou: false, rachou: false };
    const { ok, depois } = await alterarExpansaoAtiva(exp.dono, exp.poder.id, (ativa) => {
        if (!ativa.barreira || !ativa.barreira[lado]) return false;
        const r = golpearBarreira(ativa.barreira, lado, dano);
        info = r;
        ativa.barreira = r.barreira;
        return true;
    });
    if (!ok) return false;
    const resto = depois && depois.barreira && depois.barreira[lado];
    const extra = info.quebrou ? ' A barreira se partiu!' : (info.rachou ? ' A barreira está rachando.' : '');
    enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `💥 ${nomeAtacante} golpeou a barreira da Expansão ${exp.poder.nome}.${extra}`, ...(resto ? { textoMestre: `Lado ${lado === 'dentro' ? 'de dentro' : 'de fora'}: -${Math.round(Number(dano) || 0)} → ${resto.atual}/${resto.max}` } : {}) });
    return true;
}

// O Mestre deixa alguém atravessar livre (ou volta a prender).
export function liberarNaExpansao(exp, nome, liberar = true) {
    return alterarExpansaoAtiva(exp.dono, exp.poder.id, (ativa) => {
        const lista = new Set(ativa.liberados || []);
        if (liberar) lista.add(nome); else lista.delete(nome);
        ativa.liberados = [...lista];
    });
}

// O Mestre desfaz a Expansão: desliga o item (o app do dono limpa a área e o Totem).
export async function desfazerExpansao(exp) {
    const st = estado();
    const local = ehEu(exp.dono) || (st.isMestre && ehNpc((st.personagens || {})[exp.dono]));
    if (local) {
        st.updateFichaAlvo(exp.dono, (f) => { const p = (f.poderes || []).find(x => x && String(x.id) === String(exp.poder.id)); if (p) p.ativa = false; });
        await (ehEu(exp.dono) ? salvarFirebaseImediato() : salvarFichaAlvoImediato(exp.dono)).catch(() => {});
        return true;
    }
    const indice = (fichaDe(exp.dono)?.poderes || []).findIndex(x => x && String(x.id) === String(exp.poder.id));
    if (indice < 0 || !db || !st.mesaId) return false;
    return runTransaction(ref(db, `${caminhoMesa()}/personagens/${sanitizarNome(exp.dono)}/poderes/${indice}`), (item) => {
        if (item === null) return null;
        if (!item || String(item.id) !== String(exp.poder.id)) return undefined;
        return { ...item, ativa: false };
    }).then(r => !!(r && r.committed)).catch(() => false);
}

// 🗿 Totem: ficha de NPC criada ao abrir uma Aberta e apagada quando ela acaba.
export function criarTotem(chave, ficha) {
    const st = estado();
    if (!db || !st.mesaId || !chave) return Promise.resolve(false);
    return set(ref(db, `${caminhoMesa()}/personagens/${sanitizarNome(chave)}`), ficha).then(() => true).catch(() => false);
}
export function removerTotem(chave) {
    const st = estado();
    if (!db || !st.mesaId || !chave) return Promise.resolve(false);
    return remove(ref(db, `${caminhoMesa()}/personagens/${sanitizarNome(chave)}`)).then(() => true).catch(() => false);
}

// ✍️ Tentativa descrita: o jogador escreve como tenta atravessar; o Mestre decide (core/barreiraExpansao.js > AJUDAS_DA_TENTATIVA).
export function pedirTentativa({ nomeMover, exp, sentido, texto }) {
    const st = estado();
    const limpo = String(texto || '').trim().slice(0, 500);
    if (!db || !st.mesaId || !limpo) return Promise.resolve(false);
    return push(ref(db, `${caminhoMesa()}/cenario/expansaoTentativas`), { nome: nomeMover, dono: exp.dono, poderId: String(exp.poder.id), sentido, texto: limpo, em: Date.now() }).then(() => true).catch(() => false);
}
export function apagarTentativa(id) {
    const st = estado();
    if (!db || !st.mesaId || !id) return Promise.resolve(false);
    return remove(ref(db, `${caminhoMesa()}/cenario/expansaoTentativas/${id}`)).then(() => true).catch(() => false);
}
// Apaga o pedido só se ele ainda existe: quem apagou primeiro (outro clique, outro Mestre) é quem resolve.
async function tomarTentativa(id) {
    const st = estado();
    if (!db || !st.mesaId || !id) return false;
    try {
        let existia = false;
        const r = await runTransaction(ref(db, `${caminhoMesa()}/cenario/expansaoTentativas/${id}`), (atual) => {
            if (atual === null) { existia = false; return null; }
            existia = true;
            return null;
        });
        return !!(r && r.committed && existia);
    } catch (e) { return false; }
}

// Pedidos de uma Expansão que acabou.
export function apagarTentativasDe(dono, poderId) {
    const lista = (estado().cenario && estado().cenario.expansaoTentativas) || {};
    Object.entries(lista).forEach(([id, t]) => { if (t && sanitizarNome(t.dono) === sanitizarNome(dono) && String(t.poderId) === String(poderId)) apagarTentativa(id); });
}

export async function resolverTentativa({ id, pedido, exp, ajuda }) {
    if (!(await tomarTentativa(id))) return null;
    if (ajuda === 'recusar' || !exp) {
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `✍️ O Mestre não aceitou a tentativa de ${pedido.nome}.` });
        return null;
    }
    return tentarAtravessar({ nomeMover: pedido.nome, exp, sentido: pedido.sentido, ajuda });
}

// 🌀 Plano da Expansão Especial (core/planoExpansao.js): põe (`marca` = { chave, dono, nome }) ou tira (`marca` = null) a marca
// `combate.planoExpansao` da ficha. Tirar só apaga se a marca ainda é desta Expansão (`chave`), para não apagar um plano mais novo.
export async function marcarNoPlano(nome, marca, chave = '') {
    const st = estado();
    const local = ehEu(nome) || (st.isMestre && ehNpc((st.personagens || {})[nome]));
    const confere = (atual) => !marca && chave && atual && atual.chave !== chave;
    if (local) {
        let mudou = false;
        st.updateFichaAlvo(nome, (f) => {
            const atual = f.combate && f.combate.planoExpansao;
            if (confere(atual)) return;
            if (!f.combate) f.combate = {};
            if (marca) f.combate.planoExpansao = marca; else delete f.combate.planoExpansao;
            mudou = true;
        });
        if (mudou) await (ehEu(nome) ? salvarFirebaseImediato() : salvarFichaAlvoImediato(nome)).catch(() => {});
        return mudou;
    }
    if (!db || !st.mesaId || !(st.personagens || {})[nome]) return false;
    try {
        const r = await runTransaction(ref(db, `${caminhoMesa()}/personagens/${sanitizarNome(nome)}/combate/planoExpansao`), (atual) => {
            if (confere(atual)) return undefined;
            return marca || null;
        });
        return !!(r && r.committed);
    } catch (e) { return false; }
}
