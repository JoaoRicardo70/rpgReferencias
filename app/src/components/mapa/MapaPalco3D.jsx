import React, { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import useStore from '../../stores/useStore';
import { useMapaForm } from './MapaFormContext';
import { textoDoBotaoDeVoo } from '../../core/altitudeNoMapa';
import { CAMERA_PRIMEIRA_PESSOA } from '../../core/camera3D';
import MapaEsferasMestre3D from './MapaEsferasMestre';
import { ID_LUGAR_HOTBAR } from '../../core/hotbar3D';
import { IniciativaDoTopo3D, FeedDoJogador3D, CartaoPersonagem3D, PainelMovimento3D } from './MapaHud3D';

// O que, aberto, fica com o Esc em vez da tela cheia.
const JANELAS_QUE_USAM_O_ESC = [
    '.mapa-3d-tela-cheia [role="alertdialog"]', '[role="dialog"][aria-modal="true"]', '.mapa-3d-esfera-painel', '.mapa-3d-hotbar-slot.fixado', '.mapa-3d-hotbar-opcoes', '.livro-entidade-fundo', '.sexta-gaveta:not([hidden])', '.sexta-modal-fundo',
    // Na 1ª pessoa, o Esc é da câmera (ControleDeCamera3D.jsx): primeiro volta a câmera, depois sai da tela cheia.
    `.mapa-3d-tela-cheia .camera3d-barra[data-modo="${CAMERA_PRIMEIRA_PESSOA}"]`
].join(', ');

// 🖥️ HUD 3D, etapa (a): o "palco" do tabuleiro 3D. Na página ele fica no quadro de sempre, com um botão para a tela cheia;
// em tela cheia o tabuleiro ocupa a janela inteira, com uma barra fina por cima (cena, altitude, voltar ao 2D, sair).
// Só o 3D muda: o 2D continua exatamente como era.
// A tela cheia vai para o <body> por portal: a aba fica dentro de um .glass-panel com backdrop-filter, que prenderia um
// position: fixed dentro dele. (Trocar de modo remonta o tabuleiro: a câmera volta para o personagem.)
export default function MapaPalco3D({ avisos = null, children }) {
    const telaCheia = useStore(s => s.telaCheia3D);
    const setTelaCheiaDoStore = useStore(s => s.setTelaCheia3D);
    const setTelaCheia = useCallback((v) => { if (typeof setTelaCheiaDoStore === 'function') setTelaCheiaDoStore(v); }, [setTelaCheiaDoStore]);
    const abaAtiva = useStore(s => s.abaAtiva);
    // O Mapa continua montado (escondido) nas outras abas: a tela cheia não pode ficar por cima delas.
    const ativa = telaCheia && abaAtiva === 'aba-mapa';
    const entrar = useCallback(() => setTelaCheia(true), [setTelaCheia]);
    const sair = useCallback(() => setTelaCheia(false), [setTelaCheia]);

    // Saiu da aba do Mapa ou do 3D (este palco desmonta): a tela cheia acaba junto.
    useEffect(() => { if (telaCheia && abaAtiva !== 'aba-mapa') setTelaCheia(false); }, [telaCheia, abaAtiva, setTelaCheia]);
    useEffect(() => () => setTelaCheia(false), [setTelaCheia]);

    // O foco acompanha a troca: ao entrar vai para o "Sair"; ao sair volta para o "Tela cheia" (os dois botões trocam de lugar).
    const entrarRef = useRef(null);
    const jaAtiva = useRef(ativa);
    useEffect(() => {
        if (jaAtiva.current === ativa) return;
        jaAtiva.current = ativa;
        const alvo = ativa ? document.querySelector('.mapa-3d-barra-sair') : entrarRef.current;
        if (alvo) alvo.focus();
    }, [ativa]);

    // Sem rolar a página por baixo enquanto a tela cheia está aberta.
    useEffect(() => {
        if (!ativa || typeof document === 'undefined') return undefined;
        document.body.classList.add('tela-cheia-3d-ativa');
        return () => document.body.classList.remove('tela-cheia-3d-ativa');
    }, [ativa]);

    // Esc sai da tela cheia, a não ser que uma janela (Livro, ficha, confirmação, a gaveta da Sexta-Feira...) esteja aberta ou a tecla já tenha sido usada.
    useEffect(() => {
        if (!ativa) return undefined;
        const aoTecla = (e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            const alvo = e.target;
            if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT' || alvo.isContentEditable)) return;
            if (document.querySelector(JANELAS_QUE_USAM_O_ESC)) return;
            sair();
        };
        document.addEventListener('keydown', aoTecla);
        return () => document.removeEventListener('keydown', aoTecla);
    }, [ativa, sair]);

    if (ativa && typeof document !== 'undefined' && document.body) {
        return createPortal(
            <div className="mapa-3d-tela-cheia" role="region" aria-label="Mapa 3D em tela cheia">
                <div className="mapa-3d-tabuleiro">{children}</div>
                <BarraTelaCheia3D aoSair={sair} />
                {/* 🔮 Etapa (b): esferas do Mestre (some sozinha para jogadores). O painel aberto fica com o Esc. */}
                <MapaEsferasMestre3D />
                {/* Resto do mockup: iniciativa no topo, feed (jogador), cartão do personagem e Movimento embaixo */}
                <IniciativaDoTopo3D />
                <FeedDoJogador3D />
                <CartaoPersonagem3D />
                <PainelMovimento3D />
                {/* 🎮 Etapa (c): lugar da barra de ações (MapaHotbar3D entra aqui por portal, de dentro dos providers do Livro de Combate) */}
                <div id={ID_LUGAR_HOTBAR} className="mapa-3d-hud-baixo" />
                {avisos && <div className="mapa-3d-avisos">{avisos}</div>}
            </div>,
            document.body
        );
    }

    return (
        <>
            {avisos}
            <div className="mapa-3d-palco fade-in">
                {children}
                <button ref={entrarRef} type="button" className="mapa-3d-entrar" onClick={entrar} title="Ver o mapa 3D na tela inteira (Esc sai)">⛶ Tela cheia</button>
            </div>
        </>
    );
}

// A barra fina do topo, na tela cheia: o essencial da barra do Mapa, sem cobrir o tabuleiro.
export function BarraTelaCheia3D({ aoSair }) {
    const ctx = useMapaForm();
    if (!ctx) return null;
    const { cenaAtual, altitudeInput, setAltitudeInput, vooAqui, voarAqui, setModo3D, nomeMovimento, meuNome } = ctx;
    return (
        <div className="mapa-3d-barra">
            <span className="mapa-3d-barra-cena">🗺️ {cenaAtual?.nome || 'Cena'}</span>
            <label className="mapa-3d-barra-z">
                Z
                <input className="input-neon" type="number" value={altitudeInput} onChange={e => setAltitudeInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && voarAqui) voarAqui(); }} aria-label="Altitude em metros" title="Altitude (metros): escolha a altura e clique numa casa, ou use o botão para subir/descer onde está" />
                m
            </label>
            {vooAqui && voarAqui && (
                <button type="button" className="btn-neon mapa-3d-barra-botao" onClick={voarAqui} title={`${nomeMovimento || meuNome}: de ${vooAqui.de} m para ${vooAqui.para} m, na mesma casa`}>
                    {textoDoBotaoDeVoo(vooAqui)}
                </button>
            )}
            <span className="mapa-3d-barra-espaco" />
            {setModo3D && <button type="button" className="btn-neon mapa-3d-barra-botao" onClick={() => { aoSair(); setModo3D(false); }} title="Voltar ao mapa 2D">🌌 2D</button>}
            <button type="button" className="btn-neon mapa-3d-barra-botao mapa-3d-barra-sair" onClick={aoSair} title="Sair da tela cheia (Esc)" aria-label="Sair da tela cheia">✕ Sair</button>
        </div>
    );
}
