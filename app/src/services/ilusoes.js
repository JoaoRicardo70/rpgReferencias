// ==========================================
// 🌀 ILUSÕES — gravação no cenário da mesa (cenario.ilusoes[id]). As regras ficam em core/ilusoes.js.
// Quem lê (jogadores) só vê o aviso depois que o alvo percebe; a ilusão em si é lida pela mesa toda, então o segredo vale na TELA.
// ==========================================
import useStore, { sanitizarNome } from '../stores/useStore';
import { salvarCenarioCompleto } from './firebase-sync';
import { aoAlvoLevarDano, normalizarMapaIlusoes, ilusaoAcabou, ilusaoMantida, LIMITE_ILUSOES, LIMITE_EFEITOS_MAPA, LIMITE_MENSAGENS_ILUSAO, LIMITE_FEED_FALSO } from '../core/ilusoes';

// Os alvos vão como MAPA por nome (e não lista): o diff do cenário trata lista como um bloco só, e duas gravações quase juntas
// (ex.: dois alvos de um golpe em área) se desfariam. Assim cada alvo é um caminho próprio. normalizarMapaIlusoes lê os dois formatos.
function paraGravar(mapa) {
    const saida = {};
    Object.entries(mapa).forEach(([id, il]) => {
        const alvos = {};
        (il.alvos || []).forEach((a) => { alvos[sanitizarNome(a.nome)] = a; });
        saida[id] = { ...il, alvos };
    });
    return saida;
}

// Aplica `fn(mapa)` sobre uma cópia do mapa de ilusões e grava. `fn` devolve o novo mapa (ou null para não gravar nada).
export function gravarIlusoes(fn) {
    const atual = useStore.getState().cenario || {};
    const mapa = normalizarMapaIlusoes(atual.ilusoes);
    const novo = fn(JSON.parse(JSON.stringify(mapa)));
    if (!novo) return Promise.resolve(false);
    const cenario = JSON.parse(JSON.stringify(atual));
    if (Object.keys(novo).length > 0) cenario.ilusoes = paraGravar(novo); else delete cenario.ilusoes;
    return Promise.resolve(salvarCenarioCompleto(cenario));
}

export function adicionarIlusao(ilusao) {
    return gravarIlusoes((mapa) => {
        if (!ilusao || !ilusao.id || Object.keys(mapa).length >= LIMITE_ILUSOES) return null;
        mapa[ilusao.id] = ilusao;
        return mapa;
    });
}

export function atualizarIlusao(id, fn) {
    return gravarIlusoes((mapa) => {
        if (!mapa[id]) return null;
        const nova = fn(mapa[id]);
        if (!nova || nova === mapa[id]) return null;
        mapa[id] = nova;
        return mapa;
    });
}

export function removerIlusao(id) {
    return gravarIlusoes((mapa) => {
        if (!mapa[id]) return null;
        delete mapa[id];
        return mapa;
    });
}

// Chamada quando alguém LEVA Dano (services/danoAlvo.js): quem estava enganado com detecção "após dano" percebe. Nunca lança erro.
export function avisarIlusoesDoDano(nome) {
    try {
        if (!nome) return;
        const mapa = normalizarMapaIlusoes((useStore.getState().cenario || {}).ilusoes);
        const personagens = useStore.getState().personagens || {};
        const afetadas = Object.values(mapa).filter(il => !ilusaoAcabou(il) && ilusaoMantida(il, personagens[il.usuario]) && (il.alvos || []).some(a => a.nome === nome && a.estado === 'oculta' && a.notaAposDano));
        if (afetadas.length === 0) return;
        const gravando = gravarIlusoes((m) => {
            let mudou = false;
            afetadas.forEach((il) => {
                if (!m[il.id]) return;
                const nova = aoAlvoLevarDano(m[il.id], nome);
                if (nova !== m[il.id]) { m[il.id] = nova; mudou = true; }
            });
            return mudou ? m : null;
        });
        Promise.resolve(gravando).catch(() => {});
    } catch (e) { /* percepção por dano é um extra: falhar não pode atrapalhar o golpe */ }
}

// ---------- Etapa 2: efeitos no Mapa e mensagens dos sentidos (guardados como mapas por id: cada um é um caminho próprio no diff) ----------
const comItem = (il, campo, item, limite) => {
    const atual = { ...(il[campo] && typeof il[campo] === 'object' && !Array.isArray(il[campo]) ? il[campo] : {}) };
    if (Object.keys(atual).length >= limite) return il;
    atual[item.id] = item;
    return { ...il, [campo]: atual };
};
const semItem = (il, campo, itemId) => {
    const atual = { ...(il[campo] && typeof il[campo] === 'object' && !Array.isArray(il[campo]) ? il[campo] : {}) };
    if (!(itemId in atual)) return il;
    delete atual[itemId];
    const novo = { ...il };
    if (Object.keys(atual).length > 0) novo[campo] = atual; else delete novo[campo];
    return novo;
};
export const adicionarEfeitoMapa = (ilusaoId, efeito) => atualizarIlusao(ilusaoId, il => (efeito ? comItem(il, 'mapa', efeito, LIMITE_EFEITOS_MAPA) : il));
export const removerEfeitoMapa = (ilusaoId, efeitoId) => atualizarIlusao(ilusaoId, il => semItem(il, 'mapa', efeitoId));
export const adicionarMensagemIlusao = (ilusaoId, mensagem) => atualizarIlusao(ilusaoId, il => (mensagem ? comItem(il, 'mensagens', mensagem, LIMITE_MENSAGENS_ILUSAO) : il));
export const removerMensagemIlusao = (ilusaoId, mensagemId) => atualizarIlusao(ilusaoId, il => semItem(il, 'mensagens', mensagemId));
export const adicionarFeedFalso = (ilusaoId, entrada) => atualizarIlusao(ilusaoId, il => (entrada ? comItem(il, 'feedFalso', entrada, LIMITE_FEED_FALSO) : il));
export const removerFeedFalso = (ilusaoId, entradaId) => atualizarIlusao(ilusaoId, il => semItem(il, 'feedFalso', entradaId));
