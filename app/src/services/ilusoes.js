// ==========================================
// 🌀 ILUSÕES — gravação no cenário da mesa (cenario.ilusoes[id]). As regras ficam em core/ilusoes.js.
// Quem lê (jogadores) só vê o aviso depois que o alvo percebe; a ilusão em si é lida pela mesa toda, então o segredo vale na TELA.
// ==========================================
import useStore, { sanitizarNome } from '../stores/useStore';
import { salvarCenarioCompleto, enviarParaFeed } from './firebase-sync';
import { getPoderParaDisputa } from '../core/disputaPoder';
import { acoesEmFalta } from '../core/acoesTecnica';
import { custoDeConcentrar } from '../core/concentrar';
import { fichaSemInstintoContra } from '../core/nervos';
import { getDeteccoesIlusao, aoSeConcentrar, avisosDoAlvo, criarEfeitoMapa, ilusaoDoFantasma, textoGolpeNoClone, resolverGolpeClone, criarEntradaFeedFalsa, listarFeedFalso, aoAlvoLevarDano, normalizarMapaIlusoes, ilusaoAcabou, ilusaoMantida, LIMITE_ILUSOES, LIMITE_EFEITOS_MAPA, LIMITE_MENSAGENS_ILUSAO, LIMITE_FEED_FALSO } from '../core/ilusoes';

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

// 🧘 `nome` gasta uma Ação para se concentrar: a detecção de ilusões dele (Instinto Superior) enfrenta cada ilusão que o engana. O resultado para
// o jogador é o mesmo quando não há ilusão e quando ela venceu; só o Mestre recebe o resumo. `gastar(tipo)` desconta a Ação. → { ok, erro?, percebeu? }
const ESPERA_CONCENTRAR_MS = 4000;
export async function concentrarSentidos({ nome, ficha, gastar }) {
    const deteccoes = getDeteccoesIlusao(ficha);
    if (!nome || !deteccoes.imediata) return { ok: false, erro: 'Ligue primeiro a técnica que percebe ilusões.' };
    const custo = custoDeConcentrar(ficha).tipo; // null = Ação Livre
    const falta = acoesEmFalta(ficha, custo ? [custo] : []);
    if (falta.length > 0 && !window.confirm(`Sem ${falta.join(' e ')} disponível. Concentrar-se mesmo assim?`)) return { ok: false };
    const st = useStore.getState();
    const personagens = st.personagens || {};
    const poderAlvo = getPoderParaDisputa(ficha, st.divisorPoderMesa);
    const enganam = (mapa) => Object.values(mapa).filter(il => ilusaoMantida(il, personagens[il.usuario]) && (il.alvos || []).some(a => a.nome === nome && a.estado === 'oculta'));
    // 🧠 O Instinto não percebe a ilusão de quem o faz falhar pelos Nervos (core/nervos.js).
    const deteccoesContra = (il) => { const f = fichaSemInstintoContra(ficha, personagens[il.usuario]); return f === ficha ? deteccoes : getDeteccoesIlusao(f); };
    const tentar = (il) => aoSeConcentrar(il, nome, { poderUsuario: getPoderParaDisputa(personagens[il.usuario], st.divisorPoderMesa), poderAlvo, deteccoes: deteccoesContra(il) });
    const ativas = enganam(normalizarMapaIlusoes((st.cenario || {}).ilusoes));
    const percebidas = ativas.filter(il => tentar(il) !== il);
    if (percebidas.length > 0) {
        const ids = new Set(percebidas.map(il => il.id));
        const gravando = gravarIlusoes((mapa) => {
            enganam(mapa).filter(il => ids.has(il.id)).forEach((il) => { mapa[il.id] = tentar(il); });
            return mapa;
        });
        // Sem rede a gravação fica na fila sem responder: passado o prazo, vale como feita.
        const gravou = await Promise.race([gravando, new Promise(ok => setTimeout(() => ok(true), ESPERA_CONCENTRAR_MS))]);
        if (gravou === false) return { ok: false, erro: 'Não foi possível se concentrar agora. Tente de novo.' };
    }
    if (custo) gastar(custo);
    const resumo = ativas.length === 0 ? 'não há ilusão enganando este personagem'
        : `percebeu ${percebidas.length} de ${ativas.length} ilusão(ões)${percebidas.length ? ` (${percebidas.map(il => il.poderNome).join(', ')})` : ''}`;
    enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), privado: true, rotuloPrivado: '🧘 Concentração: só o Mestre vê', texto: `🧘 ${nome} se concentrou: ${resumo}.` });
    // Quem já sabe de uma ilusão continua sabendo: não pode ler "nada de errado".
    const jaSabia = avisosDoAlvo(normalizarMapaIlusoes((st.cenario || {}).ilusoes), nome, personagens).length > 0;
    return { ok: true, percebeu: percebidas.length > 0 || jaSabia };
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

const avisarMestreDoClone = (texto) => enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), privado: true, rotuloPrivado: '🌀 Golpe numa figura falsa: só o Mestre vê', texto });

// 💥 O enganado rolou Dano com a figura falsa mirada: aplica a reação escolhida pelo Mestre (core/ilusoes.js > resolverGolpeClone).
// A figura muda ou some, o enganado lê a linha no feed dele e o Mestre recebe o resumo privado. Devolve false se não era um clone.
export function resolverGolpeNoClone({ atacante, idFantasma, dano }) {
    try {
        const st = useStore.getState();
        const achou = ilusaoDoFantasma((st.cenario || {}).ilusoes, atacante, st.personagens, idFantasma);
        if (!achou) return false;
        const { ilusao, efeito } = achou;
        const r = resolverGolpeClone(efeito, atacante);
        const golpes = { dano };
        if (!r) {
            avisarMestreDoClone(textoGolpeNoClone({ atacante, clone: efeito.nome, usuario: ilusao.usuario, golpes }));
            return true;
        }
        const linha = criarEntradaFeedFalsa({ texto: r.linha });
        const gravando = atualizarIlusao(ilusao.id, (il) => {
            const mapa = { ...(il.mapa || {}) };
            if (!mapa[efeito.id]) return il;
            if (r.efeito) mapa[efeito.id] = r.efeito;
            else {
                delete mapa[efeito.id];
                Object.values(mapa).forEach((e) => { if (e && e.tipo === 'vida' && e.quem === idFantasma) delete mapa[e.id]; });
            }
            const novo = { ...il, mapa };
            if (Object.keys(mapa).length === 0) delete novo.mapa;
            if (!linha) return novo;
            // Feed falso cheio: a linha mais antiga sai para a nova entrar.
            const antigas = listarFeedFalso(il);
            const feed = { ...(il.feedFalso || {}) };
            antigas.slice(0, Math.max(0, antigas.length - LIMITE_FEED_FALSO + 1)).forEach((m) => { delete feed[m.id]; });
            feed[linha.id] = linha;
            return { ...novo, feedFalso: feed };
        });
        Promise.resolve(gravando).catch(() => {});
        if (!r.efeito) st.setMiradoFantasma?.(null);
        st.adicionarAviso?.(r.linha, 'info');
        avisarMestreDoClone(textoGolpeNoClone({ atacante, clone: efeito.nome, usuario: ilusao.usuario, golpes, resumo: r.resumo }));
        return true;
    } catch (e) { return false; /* a ilusão é um extra: falhar não pode atrapalhar o golpe */ }
}

// ⚔️ Um enganado mirou numa figura falsa: o Mestre recebe um aviso PRIVADO e quem mirou vê só uma confirmação.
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
    avisarMestreDoClone(textoGolpeNoClone({ atacante, clone: achou.efeito.nome, usuario: achou.ilusao.usuario, golpes, automatico: !!achou.efeito.reacao }));
    st.adicionarAviso?.(`🎯 Você mirou em ${achou.efeito.nome}.`, 'info');
    return true;
}
