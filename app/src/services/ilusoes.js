// ==========================================
// 🌀 ILUSÕES — gravação no cenário da mesa (cenario.ilusoes[id]). As regras ficam em core/ilusoes.js.
// Quem lê (jogadores) só vê o aviso depois que o alvo percebe; a ilusão em si é lida pela mesa toda, então o segredo vale na TELA.
// ==========================================
import useStore, { sanitizarNome } from '../stores/useStore';
import { salvarCenarioCompleto, enviarParaFeed } from './firebase-sync';
import { criarEfeitoMapa, ilusaoDoFantasma, textoGolpeNoClone, aoAlvoLevarDano, normalizarMapaIlusoes, ilusaoAcabou, ilusaoMantida, LIMITE_ILUSOES, LIMITE_EFEITOS_MAPA, LIMITE_MENSAGENS_ILUSAO, LIMITE_FEED_FALSO } from '../core/ilusoes';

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

// 📍 O Mestre escolheu uma casa no Mapa para o efeito que montou no painel de Ilusões (`pick` = { ilusaoId, rascunho }).
export async function posicionarEfeitoPorClique(pick, x, y, cenaId) {
    const st = useStore.getState();
    if (!st.isMestre) return false;
    const aviso = (t, tipo = 'alerta') => st.adicionarAviso?.(t, tipo);
    const il = normalizarMapaIlusoes((st.cenario || {}).ilusoes)[pick && pick.ilusaoId];
    if (!il) { aviso('A ilusão não existe mais.'); return false; }
    const ef = criarEfeitoMapa({ ...pick.rascunho, x, y, cena: cenaId });
    if (!ef) { aviso('Não foi possível montar o efeito: confira os campos.'); return false; }
    if ((il.alvos || []).some(a => a.nome === ef.quem)) { aviso('Quem está enganado não pode ser deslocado no próprio Mapa.'); return false; }
    if ((await adicionarEfeitoMapa(il.id, ef)) === false) { aviso('Não foi possível gravar (limite de efeitos ou servidor).'); return false; }
    aviso(`📍 ${ef.tipo === 'fantasma' ? `Figura "${ef.nome}"` : ef.quem} posicionado em ${x},${y}.`, 'info');
    return true;
}

// ⚔️ Um enganado atacou uma figura falsa: o Mestre recebe um aviso PRIVADO (o app não resolve o golpe) e quem atacou vê só uma confirmação.
const ultimoAnuncioNoClone = {};
export function anunciarGolpeNoClone({ atacante, idFantasma }) {
    const st = useStore.getState();
    const achou = ilusaoDoFantasma((st.cenario || {}).ilusoes, atacante, st.personagens, idFantasma);
    if (!achou) return false;
    const agora = Date.now();
    const chaveAnuncio = `${atacante}|${idFantasma}`;
    if (agora - (ultimoAnuncioNoClone[chaveAnuncio] || 0) < 2000) return false; // cliques seguidos não enchem o feed do Mestre
    ultimoAnuncioNoClone[chaveAnuncio] = agora;
    const recente = Date.now() - 3 * 60 * 1000;
    const meus = (st.feedCombate || []).filter(f => f && f.nome === atacante && Number(f.ts) >= recente);
    const ultimo = (tipo) => [...meus].reverse().find(f => f.tipo === tipo);
    const golpes = { acerto: (ultimo('acerto') || {}).acertoTotal, dano: (ultimo('dano') || {}).dano };
    enviarParaFeed({
        tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), privado: true, rotuloPrivado: '🌀 Golpe numa figura falsa: só o Mestre vê',
        texto: textoGolpeNoClone({ atacante, clone: achou.efeito.nome, usuario: achou.ilusao.usuario, golpes }),
    });
    st.adicionarAviso?.(`🎯 Você mirou em ${achou.efeito.nome}.`, 'info');
    return true;
}
