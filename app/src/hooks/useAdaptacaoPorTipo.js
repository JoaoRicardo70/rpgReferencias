// 🧬 Conta os golpes recebidos na luta por tipo (core/adaptacaoTipo.js), lendo o Dano no Feed. Quem age: o app do dono, para a própria ficha; para
// os NPCs, só o app do criador da mesa. O marco e a contagem ficam juntos na ficha: uma cópia antiga dela é recontada do ponto certo.
import { useEffect, useRef } from 'react';
import useStore, { sanitizarNome } from '../stores/useStore';
import { chaveAgoraDoFeed, enviarParaFeed, salvarCamposPersonagem, salvarFichaSilencioso } from '../services/firebase-sync';
import { estaNaLuta, golpesDepoisDe } from '../core/golpesNaLuta';
import { adaptacaoTipoDaFicha, golpesRecebidos, listarAdaptacoes, marcarInicioDaAdaptacao, registrarGolpesRecebidos, zerarAdaptacaoTipos, CAMINHO_ADAPTACAO_TIPOS } from '../core/adaptacaoTipo';
import { ehNpc } from '../core/tipoPersonagem';
import { condicoesDaFicha } from '../core/condicoes';
import { contarEstadosEQueda, precisaContarGolpes, regraLigada, zerarAdaptacaoInfinita } from '../core/adaptacaoInfinita';
import { CAMINHO_ADAPTACAO_INFINITA } from '../core/adaptacaoInfinitaTurno';

// As fichas do store são imutáveis: o efeito só é procurado de novo quando a ficha muda.
// ♾️ Com regras da Adaptação Infinita que leem os golpes (core/adaptacaoInfinita.js), a contagem também roda.
const temOEfeito = new WeakMap();
function seAdapta(ficha) {
    if (!temOEfeito.has(ficha)) temOEfeito.set(ficha, !!adaptacaoTipoDaFicha(ficha) || precisaContarGolpes(ficha));
    return temOEfeito.get(ficha);
}

// ♾️ Condições aplicadas e a queda a 0 de Vida (Adaptação Infinita): testa numa cópia e só devolve o passo se algo mudaria.
function passoDeEstados(ficha) {
    const dados = ficha.combate && ficha.combate.adaptacaoTipos;
    if (!dados || !dados.marco || !(regraLigada(ficha, 'resistencia') || regraLigada(ficha, 'queda'))) return null;
    const entrada = { condicoes: condicoesDaFicha(ficha), vidaAtual: ficha.vida ? ficha.vida.atual : null };
    const copia = { combate: { adaptacaoRegras: ficha.combate.adaptacaoRegras, adaptacaoTipos: JSON.parse(JSON.stringify(dados)) } };
    contarEstadosEQueda(copia, entrada);
    if (JSON.stringify(copia.combate.adaptacaoTipos) === JSON.stringify(dados)) return null;
    return (f) => contarEstadosEQueda(f, entrada);
}

// O que fazer com uma ficha agora: null (nada) ou uma função que muda o rascunho (e devolve true ou a lista de avisos).
// `desligada`: Set de quem estava com o efeito desligado.
function passoDaFicha(nome, ficha, feed, desligada) {
    const dados = ficha.combate && ficha.combate.adaptacaoTipos;
    if (!estaNaLuta(ficha)) {
        desligada.delete(nome);
        const temInfinita = ficha.combate && (ficha.combate.adaptacaoInfinita !== undefined || ficha.combate.adaptacaoAnalise !== undefined);
        return dados || temInfinita ? (f) => { zerarAdaptacaoTipos(f); zerarAdaptacaoInfinita(f); return true; } : null;
    }
    const novas = dados && dados.marco ? golpesDepoisDe(feed, dados.marco) : [];
    if (dados && dados.marco && novas.length === 0 && !desligada.has(nome)) return passoDeEstados(ficha); // nada novo no Feed
    if (!seAdapta(ficha)) { desligada.add(nome); return null; }
    const religou = desligada.delete(nome);
    if (!dados || !dados.marco || religou) {
        const agora = chaveAgoraDoFeed();
        return agora ? (f) => { marcarInicioDaAdaptacao(f, agora); return true; } : null;
    }
    const golpes = golpesRecebidos(feed, novas, nome);
    const estados = passoDeEstados(ficha);
    if (golpes.length === 0) return estados;
    return (f) => { const mudou = registrarGolpesRecebidos(f, golpes); const avisos = estados ? estados(f) : []; return avisos.length > 0 ? avisos : mudou; };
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
        let avisos = null;
        st.updateFicha((f) => { avisos = passo(f); });
        salvarFichaSilencioso();
        if (Array.isArray(avisos)) avisos.forEach((t) => { st.adicionarAviso?.(t, 'info'); enviarParaFeed({ tipo: 'sistema', nome: st.meuNome, texto: t }); });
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
            const r = passo(copia);
            if (!r) return;
            salvarCamposPersonagem(nome, {
                [CAMINHO_ADAPTACAO_TIPOS]: copia.combate.adaptacaoTipos || null,
                ...(ficha.combate && ficha.combate.adaptacaoInfinita !== undefined && copia.combate.adaptacaoInfinita === undefined ? { [CAMINHO_ADAPTACAO_INFINITA]: null } : {}),
                ...(ficha.combate && ficha.combate.adaptacaoAnalise !== undefined && copia.combate.adaptacaoAnalise === undefined ? { 'combate/adaptacaoAnalise': null } : {}),
            });
            if (Array.isArray(r)) r.forEach(t => enviarParaFeed({ tipo: 'sistema', nome, texto: t }));
        });
    }, [feed, personagens, meuNome, cuidoDosNpcs]);
}
