import React, { useCallback, useEffect, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import { useMapaForm } from './MapaFormContext';
import { ESFERAS_MESTRE, esferaPorId, proximaEsfera, entidadesDaCena, alternarTokenOculto } from '../../core/esferasMestre';
import { MapaMestreGavetaTokens, MapaMestreGerenciadorZonas, MapaMestreGerenciadorCenas, MapaMestreCenaVisualizada, MapaMestreRPToggle, MapaMestreDanoRapido } from './MapaFerramentasMestre';
import { MapaPainelFichas } from './MapaAcessoFichas';
import { PainelEstruturas3D, pedidosParaOMestre } from './FerramentasEstruturas';
import CombateEstadoBarra from './CombateEstadoBarra';
import FeedCombate from '../feed/FeedCombate';
import { gravarNoCenario } from '../../services/empurrao';

// O que, aberto por cima, fica com o Esc em vez do painel da esfera.
const JANELAS_POR_CIMA = ['.mapa-3d-tela-cheia [role="alertdialog"]', '.mapa-3d-hotbar-opcoes', '.mapa-3d-hotbar-slot.fixado', '[role="dialog"][aria-modal="true"]', '.livro-entidade-fundo', '.sexta-gaveta:not([hidden])', '.sexta-modal-fundo'].join(', ');

// 🔮 HUD 3D, etapa (b): as esferas do Mestre no canto de cima da tela cheia (só Mestre, só 3D: MapaPalco3D.jsx).
// Cada esfera abre, logo abaixo, as ferramentas que já existem na barra do Mestre do Mapa.
export default function MapaEsferasMestre3D() {
    const ctx = useMapaForm();
    const cenario = useStore(s => s.cenario);
    const [aberta, setAberta] = useState('');
    const fecharRef = useRef(null);
    const esferaRefs = useRef({});
    const ultimaAberta = useRef('');

    const fechar = useCallback(() => {
        const id = ultimaAberta.current;
        setAberta('');
        const botao = id && esferaRefs.current[id];
        if (botao) botao.focus();
    }, []);
    const clicar = useCallback((id) => setAberta(a => proximaEsfera(a, id)), []);

    // Abriu (ou trocou de esfera): o foco vai para o "fechar" do painel.
    useEffect(() => {
        if (!aberta) return;
        ultimaAberta.current = aberta;
        if (fecharRef.current) fecharRef.current.focus();
    }, [aberta]);

    // Esc fecha o painel (antes de sair da tela cheia), a não ser que uma janela por cima esteja aberta.
    useEffect(() => {
        if (!aberta) return undefined;
        const aoTecla = (e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            const alvo = e.target;
            if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT' || alvo.isContentEditable)) return;
            if (document.querySelector(JANELAS_POR_CIMA)) return;
            e.preventDefault();
            fechar();
        };
        document.addEventListener('keydown', aoTecla);
        return () => document.removeEventListener('keydown', aoTecla);
    }, [aberta, fechar]);

    if (!ctx || !ctx.isMestre) return null;

    const pedidos = pedidosParaOMestre(cenario, ctx.cenaRenderId).length;
    const esfera = esferaPorId(aberta);

    return (
        <>
            <nav className="mapa-3d-esferas" aria-label="Ferramentas do Mestre">
                {ESFERAS_MESTRE.map(e => {
                    const aviso = e.id === 'estruturas' && pedidos > 0 ? pedidos : 0;
                    return (
                        <button key={e.id} ref={el => { esferaRefs.current[e.id] = el; }} type="button"
                            className={`mapa-3d-esfera esfera-${e.id}${aberta === e.id ? ' aberta' : ''}`}
                            aria-label={aviso ? `${e.nome} (${aviso} empurrão(ões) esperando)` : e.nome} title={e.nome}
                            aria-expanded={aberta === e.id} aria-controls={aberta === e.id ? 'mapa-3d-esfera-painel' : undefined} onClick={() => clicar(e.id)}>
                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={e.icone} /></svg>
                            {aviso > 0 && <span className="mapa-3d-esfera-aviso" aria-hidden="true">{aviso}</span>}
                        </button>
                    );
                })}
            </nav>
            {esfera && (
                <section id="mapa-3d-esfera-painel" className={`mapa-3d-esfera-painel esfera-${esfera.id}`} aria-labelledby="mapa-3d-esfera-titulo">
                    <div className="mapa-3d-esfera-topo">
                        <strong id="mapa-3d-esfera-titulo">{esfera.nome}</strong>
                        <button ref={fecharRef} type="button" className="mapa-3d-esfera-fechar" onClick={fechar} aria-label={`Fechar ${esfera.nome}`} title="Fechar (Esc)">✕</button>
                    </div>
                    <div className="mapa-3d-esfera-corpo">
                        <ConteudoDaEsfera id={esfera.id} />
                    </div>
                </section>
            )}
        </>
    );
}

function ConteudoDaEsfera({ id }) {
    const ctx = useMapaForm();
    // Modo Taverna sem espiar: como na barra do 2D, só a troca de modo fica disponível.
    if (id === 'feed') return <div className="mapa-3d-feed-corpo"><FeedCombate /></div>;
    if (ctx && ctx.isModoRP && !ctx.mestreVendoRP) {
        return id === 'visibilidade' ? <MapaMestreRPToggle /> : <p className="mapa-3d-esfera-vazio">🍻 Mesa na Taverna: abra 👁️ Visibilidade e use Espiar combate para mexer no mapa.</p>;
    }
    if (id === 'npcs') return <><MapaMestreGavetaTokens /><MapaPainelFichas /></>;
    if (id === 'efeitos') return <MapaMestreGerenciadorZonas />;
    if (id === 'estruturas') return <PainelEstruturas3D />;
    if (id === 'cenas') return <><MapaMestreCenaVisualizada /><MapaMestreGerenciadorCenas /></>;
    if (id === 'visibilidade') return <><MapaMestreRPToggle /><VisibilidadeDosTokens /></>;
    if (id === 'combate') return <CombateDoMestre />;
    return null;
}

// 👁️ Quem está na cena, com o mesmo "esconder dos jogadores" do painel de Iniciativa (que fica fora da tela cheia).
export function VisibilidadeDosTokens() {
    const ctx = useMapaForm();
    const cenario = useStore(s => s.cenario);
    if (!ctx || !ctx.isMestre) return null;
    const lista = entidadesDaCena(ctx.jogadores, ctx.cenaRenderId, cenario?.tokensOcultos);
    if (lista.length === 0) return <p className="mapa-3d-esfera-vazio">Ninguém nesta cena ainda.</p>;
    // Grava só a lista de ocultos (não o cenário inteiro). Dois Mestres clicando no mesmo instante podem ainda sobrescrever
    // um ao outro nessa lista, como já acontecia no painel de Iniciativa do 2D.
    const alternar = (nome) => {
        const atual = useStore.getState().cenario?.tokensOcultos;
        gravarNoCenario({ tokensOcultos: alternarTokenOculto(atual, nome) });
    };
    return (
        <ul className="mapa-3d-visibilidade">
            {lista.map(({ nome, oculto }) => (
                <li key={nome} className={oculto ? 'oculto' : ''}>
                    <span>{oculto ? '👻' : '👁️'} {nome}</span>
                    <button type="button" className="btn-neon mapa-3d-visibilidade-botao" aria-pressed={oculto} onClick={() => alternar(nome)}
                        title={oculto ? 'Os jogadores não veem este token. Clique para mostrar.' : 'Clique para esconder este token dos jogadores.'}>
                        {oculto ? 'Mostrar' : 'Esconder'}
                    </button>
                </li>
            ))}
        </ul>
    );
}

// ⚔️ Iniciar/encerrar e passar o turno (o painel de Iniciativa fica fora da tela cheia) e o Dano Rápido.
export function CombateDoMestre() {
    const ctx = useMapaForm();
    if (!ctx || !ctx.isMestre) return null;
    const { combateAtivo, rodadaAtual, combateSemInicio, ordemIniciativa, iniciarCombate, encerrarCombate, avancarTurno, jogadorDaVez } = ctx;
    return (
        <>
            <CombateEstadoBarra combateAtivo={combateAtivo === true} rodadaAtual={rodadaAtual} combateSemInicio={combateSemInicio} isMestre
                podeIniciar={!!(ordemIniciativa && ordemIniciativa.length > 0)} onIniciar={iniciarCombate} onEncerrar={encerrarCombate} />
            <div className="mapa-3d-combate-turno">
                <span>{jogadorDaVez?.nome ? <>Vez de <strong>{jogadorDaVez.nome}</strong></> : 'Ninguém na vez'}</span>
                <button type="button" className="btn-neon mapa-3d-combate-passar" onClick={avancarTurno} disabled={combateAtivo === false || !(ordemIniciativa && ordemIniciativa.length > 0)}
                    title={combateAtivo === false ? 'Inicie o combate primeiro' : 'Passa a vez para o próximo da ordem'}>Passar turno</button>
            </div>
            <MapaMestreDanoRapido />
        </>
    );
}
