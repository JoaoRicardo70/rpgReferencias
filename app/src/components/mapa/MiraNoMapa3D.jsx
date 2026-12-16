import React, { useCallback, useEffect, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import { useMapaForm } from './MapaFormContext';
import { useNomeNaTela } from '../shared/useCegueira';
import { ehNomeFantasma, ilusaoDoFantasma } from '../../core/ilusoes';
import { anunciarGolpeNoClone } from '../../services/ilusoes';
import {
    decidirMira, nomeDoAlvoMirado,
    MIRA_MIRAR, MIRA_SOLTAR, MIRA_MIRAR_FANTASMA, MIRA_SOLTAR_FANTASMA, MIRA_BLOQUEADA,
} from '../../core/miraNoMapa';

export const EVENTO_MIRA_BLOQUEADA = 'rpg-mira-3d-bloqueada';
const TEMPO_DO_AVISO_MS = 4000;

// 🎯 Mirar pelo clique no 3D (core/miraNoMapa.js): devolve uma função (nome do token) que mira, solta ou avisa o
// bloqueio — o mesmo que o botão "🎯 Mirar" da moldura faz. A figura falsa de uma ilusão segue a regra de quem ela
// imita e, mirada, avisa o Mestre em segredo (anunciarGolpeNoClone), igual à moldura.
export function useMirarNoMapa() {
    const ctx = useMapaForm();
    const setAlvoSelecionado = useStore(s => s.setAlvoSelecionado);
    return useCallback((nome) => {
        if (!ctx || !nome) return null;
        const st = useStore.getState();
        const meuNome = ctx.meuNome;
        const fantasma = ehNomeFantasma(nome);
        let fichaAlvo = (ctx.jogadores && ctx.jogadores[nome]) || (st.personagens && st.personagens[nome]) || null;
        if (fantasma) {
            const achada = ilusaoDoFantasma(st.cenario && st.cenario.ilusoes, meuNome, st.personagens, nome);
            const molde = achada && achada.efeito && achada.efeito.imitar && st.personagens && st.personagens[achada.efeito.imitar];
            if (molde) fichaAlvo = molde;
        }
        // O NPC que o Mestre está atuando (nomeMovimento = quem eu movo) também não vira alvo dos próprios golpes.
        const ator = ctx.nomeMovimento;
        const decisao = decidirMira({
            nome, proprios: [meuNome, ator].filter(Boolean), alvoAtual: st.alvoSelecionado, miradoFantasma: st.miradoFantasma,
            fantasma, fichaAlvo, fichaAtor: ctx.minhaFicha, atorEhMestre: !!ctx.isMestre,
        });
        const definirAlvo = typeof setAlvoSelecionado === 'function' ? setAlvoSelecionado : () => {};
        if (decisao.acao === MIRA_MIRAR) definirAlvo(decisao.id);
        else if (decisao.acao === MIRA_SOLTAR) definirAlvo(null);
        else if (decisao.acao === MIRA_MIRAR_FANTASMA || decisao.acao === MIRA_SOLTAR_FANTASMA) {
            const mirar = decisao.acao === MIRA_MIRAR_FANTASMA;
            if (st.setMiradoFantasma) st.setMiradoFantasma(mirar ? nome : null);
            if (mirar) { definirAlvo(null); anunciarGolpeNoClone({ atacante: meuNome, idFantasma: nome }); }
        } else if (decisao.acao === MIRA_BLOQUEADA && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent(EVENTO_MIRA_BLOQUEADA, { detail: { motivo: decisao.motivo } }));
        }
        return decisao;
    }, [ctx, setAlvoSelecionado]);
}

// Quem está mirado agora, como nome de token (para o anel vermelho no 3D).
export function useNomeDoAlvoMirado() {
    const alvoSelecionado = useStore(s => s.alvoSelecionado);
    const miradoFantasma = useStore(s => s.miradoFantasma);
    return nomeDoAlvoMirado(alvoSelecionado, miradoFantasma);
}

// 🎯 Na barra de ações da tela cheia: quem está mirado (com ✕ para soltar), a dica de como mirar e o aviso quando
// a mira não pode (regra de PvP). O nome passa pela cegueira/ilusão como no resto da tela (useNomeNaTela).
export function AlvoDaMira3D() {
    const nome = useNomeDoAlvoMirado();
    const nomeNaTela = useNomeNaTela();
    const setAlvoSelecionado = useStore(s => s.setAlvoSelecionado);
    const setMiradoFantasma = useStore(s => s.setMiradoFantasma);
    const [aviso, setAviso] = useState('');
    const timer = useRef(null);
    useEffect(() => {
        const aoBloquear = (e) => {
            setAviso((e && e.detail && e.detail.motivo) || 'Não dá para mirar nesse personagem.');
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setAviso(''), TEMPO_DO_AVISO_MS);
        };
        window.addEventListener(EVENTO_MIRA_BLOQUEADA, aoBloquear);
        return () => { window.removeEventListener(EVENTO_MIRA_BLOQUEADA, aoBloquear); clearTimeout(timer.current); };
    }, []);
    const soltar = useCallback(() => {
        if (typeof setAlvoSelecionado === 'function') setAlvoSelecionado(null);
        if (typeof setMiradoFantasma === 'function') setMiradoFantasma(null);
    }, [setAlvoSelecionado, setMiradoFantasma]);
    return (
        <div className="mapa-3d-mira" aria-live="polite">
            {aviso
                ? <span className="mapa-3d-mira-aviso" role="status">⛔ {aviso}</span>
                : nome
                    ? (
                        <span className="mapa-3d-mira-alvo">
                            🎯 Alvo: <strong>{nomeNaTela(nome)}</strong>
                            <button type="button" className="mapa-3d-mira-soltar" onClick={soltar} title="Soltar o alvo" aria-label="Soltar o alvo">✕</button>
                        </span>
                    )
                    : <span className="mapa-3d-mira-dica">Clique num personagem para mirar</span>}
        </div>
    );
}
