// 🧬 Conta os golpes recebidos na luta por tipo (core/adaptacaoTipo.js), lendo o Dano no Feed. Quem age: o app do dono, para a própria ficha; para
// os NPCs, só o app do criador da mesa. O marco e a contagem ficam juntos na ficha: uma cópia antiga dela é recontada do ponto certo.
import { useEffect, useRef } from 'react';
import useStore, { sanitizarNome } from '../stores/useStore';
import { chaveAgoraDoFeed, salvarCamposPersonagem, salvarFichaSilencioso } from '../services/firebase-sync';
import { estaNaLuta, golpesDepoisDe } from '../core/golpesNaLuta';
import { adaptacaoTipoDaFicha, golpesRecebidos, listarAdaptacoes, marcarInicioDaAdaptacao, registrarGolpesRecebidos, zerarAdaptacaoTipos, CAMINHO_ADAPTACAO_TIPOS } from '../core/adaptacaoTipo';
import { ehNpc } from '../core/tipoPersonagem';

// As fichas do store são imutáveis: o efeito só é procurado de novo quando a ficha muda.
const temOEfeito = new WeakMap();
function seAdapta(ficha) {
    if (!temOEfeito.has(ficha)) temOEfeito.set(ficha, !!adaptacaoTipoDaFicha(ficha));
    return temOEfeito.get(ficha);
}

// O que fazer com uma ficha agora: null (nada) ou uma função que muda o rascunho. `desligada`: Set de quem estava com o efeito desligado.
function passoDaFicha(nome, ficha, feed, desligada) {
    const dados = ficha.combate && ficha.combate.adaptacaoTipos;
    if (!estaNaLuta(ficha)) { desligada.delete(nome); return dados ? (f) => zerarAdaptacaoTipos(f) : null; }
    const novas = dados && dados.marco ? golpesDepoisDe(feed, dados.marco) : [];
    if (dados && dados.marco && novas.length === 0 && !desligada.has(nome)) return null; // nada novo no Feed
    if (!seAdapta(ficha)) { desligada.add(nome); return null; }
    const religou = desligada.delete(nome);
    if (!dados || !dados.marco || religou) {
        const agora = chaveAgoraDoFeed();
        return agora ? (f) => { marcarInicioDaAdaptacao(f, agora); return true; } : null;
    }
    const golpes = golpesRecebidos(feed, novas, nome);
    return golpes.length > 0 ? (f) => registrarGolpesRecebidos(f, golpes) : null;
}

export default function useAdaptacaoPorTipo() {
    const feed = useStore(s => s.feedCombate);
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const personagens = useStore(s => s.personagens);
    const cuidoDosNpcs = useStore(s => !!s.isMestre && !!s.userLogado && s.userLogado === s.mesaCriador);
    const minhaDesligada = useRef(new Set());
    const npcsDesligados = useRef(new Set());

    useEffect(() => {
        const st = useStore.getState(); // a ficha e o nome de AGORA (a troca de personagem pode vir entre o render e este efeito)
        const ficha = st.minhaFicha;
        if (!st.meuNome || !ficha) return;
        const passo = passoDaFicha(st.meuNome, ficha, feed, minhaDesligada.current);
        if (!passo) return;
        const antes = new Map(listarAdaptacoes(ficha).map(a => [a.tipo, a.percentual]));
        st.updateFicha((f) => { passo(f); });
        salvarFichaSilencioso();
        const subiram = listarAdaptacoes(useStore.getState().minhaFicha).filter(a => a.percentual > (antes.get(a.tipo) || 0));
        if (subiram.length > 0) st.adicionarAviso?.(`🧬 Adaptação: ${subiram.map(a => `${a.rotulo} ${a.percentual}%`).join(', ')}.`, 'info');
    }, [feed, minhaFicha, meuNome]);

    useEffect(() => {
        if (!cuidoDosNpcs) { npcsDesligados.current.clear(); return; }
        const eu = sanitizarNome(meuNome || '');
        Object.entries(personagens || {}).forEach(([nome, ficha]) => {
            if (nome === eu || !ehNpc(ficha)) return;
            const passo = passoDaFicha(nome, ficha, feed, npcsDesligados.current);
            if (!passo) return;
            const copia = { ...ficha, combate: JSON.parse(JSON.stringify(ficha.combate || {})) };
            if (passo(copia)) salvarCamposPersonagem(nome, { [CAMINHO_ADAPTACAO_TIPOS]: copia.combate.adaptacaoTipos || null });
        });
    }, [feed, personagens, meuNome, cuidoDosNpcs]);
}
