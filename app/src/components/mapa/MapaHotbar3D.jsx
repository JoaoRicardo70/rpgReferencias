import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useStore from '../../stores/useStore';
import { useAtaqueForm } from '../combate/AtaqueFormContext';
import { useElementosForm } from '../arsenal/ElementosFormContext';
import { useArsenalForm } from '../arsenal/ArsenalFormContext';
import { useNomeNaTela } from '../shared/useCegueira';
import { useAlternarTecnica } from './MapaCombate';
import MapaOpcoesGolpe from './MapaOpcoesGolpe';
import { AlvoDaMira3D } from './MiraNoMapa3D';
import { resolverAtaqueSalvo } from '../../core/ataquesSalvos';
import { ID_LUGAR_HOTBAR, ABAS_HOTBAR, TECLAS_HOTBAR, ICONES_HOTBAR, slotsDaAba, contagemPorAba, abaInicial, paginaDeSlots, acaoDoSlot, indiceDaTecla } from '../../core/hotbar3D';

// Com uma destas abertas, as teclas 1-0 são delas (ex.: o Livro de Combate usa 1-9), não da barra.
const JANELAS_QUE_USAM_OS_NUMEROS = ['[role="dialog"][aria-modal="true"]', '.livro-entidade-fundo', '.sexta-gaveta:not([hidden])', '.sexta-modal-fundo', '.mapa-3d-tela-cheia [role="alertdialog"]'].join(', ');
// Campo onde se digita (caixinha de marcar e botões não contam: depois de marcar "Ignorar trava" a tecla 1 ainda usa o slot).
const TIPOS_SEM_DIGITACAO = ['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'];
const ehCampoDeTexto = (el) => !!el && ((el.tagName === 'INPUT' && !TIPOS_SEM_DIGITACAO.includes(String(el.type || '').toLowerCase())) || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

// Acha o lugar da barra na tela cheia e acompanha se ele some ou é recriado (o tabuleiro remonta ao entrar/sair).
function useLugarNaTelaCheia(ativa) {
    const [lugar, setLugar] = useState(null);
    useEffect(() => {
        if (!ativa || typeof document === 'undefined') { setLugar(null); return undefined; }
        const procurar = () => setLugar(document.getElementById(ID_LUGAR_HOTBAR));
        procurar();
        if (typeof MutationObserver === 'undefined') return undefined;
        const observador = new MutationObserver(procurar);
        observador.observe(document.body, { childList: true });
        return () => observador.disconnect();
    }, [ativa]);
    return lugar;
}

// 🎮 HUD 3D, etapas (c) e (d): barra de ações no estilo BG3 embaixo da tela cheia do 3D, com o que a ficha de quem
// está agindo (o jogador, ou o NPC do "Atuar como" do Mestre) tem pronto. Clique ou tecla 1-0 usa o slot (core/hotbar3D.js
// > acaoDoSlot) com as MESMAS funções do Livro de Combate (rolarAtaqueSalvo/rolarDanoCustomizado/rolarDano, a mesma trava
// de Acerto, useAlternarTecnica, toggleEquiparElem, toggleEquiparItem): fica dentro dos providers dele (MapaPanel.jsx).
export default function MapaHotbar3D() {
    const telaCheia = useStore(s => s.telaCheia3D);
    const lugar = useLugarNaTelaCheia(telaCheia);
    // Trocar de quem está agindo (o "Atuar como" do Mestre) recomeça a barra: aba, página e cartão.
    const ator = useStore(s => s.atorCombate);
    if (!telaCheia || !lugar) return null;
    return createPortal(<BarraDeAcoes3D key={ator && ator.nome ? 'n:' + ator.nome : 'eu'} />, lugar);
}

export function BarraDeAcoes3D() {
    const ataqueCtx = useAtaqueForm();
    const elemCtx = useElementosForm();
    const arsenalCtx = useArsenalForm();
    const alternarTecnica = useAlternarTecnica();
    const nomeNaTela = useNomeNaTela();
    const ficha = ataqueCtx ? ataqueCtx.minhaFicha : null;
    const poderesAtivos = ataqueCtx ? ataqueCtx.poderesAtivos : undefined;
    const magiasOfensivas = ataqueCtx ? ataqueCtx.magiasOfensivas : undefined;
    const armaEquipada = ataqueCtx ? ataqueCtx.armaEquipada : undefined;
    const contexto = useMemo(() => ({ poderesAtivos, magiasOfensivas, armaEquipada }), [poderesAtivos, magiasOfensivas, armaEquipada]);
    const contagem = useMemo(() => contagemPorAba(ficha, contexto), [ficha, contexto]);

    // Até escolher, abre a primeira aba com algo; depois vale a escolhida, mesmo vazia (mostra os lugares livres).
    const [abaEscolhida, setAbaEscolhida] = useState(null);
    const aba = abaEscolhida || abaInicial(contagem);
    const [pagina, setPagina] = useState(0);
    const [focado, setFocado] = useState(null); // chave do slot com o cartão aberto (mouse em cima ou foco)
    const [fixado, setFixado] = useState(null); // chave do combo clicado: o cartão fica aberto até clicar de novo
    const [escolhendo, setEscolhendo] = useState(null); // ataque com a janelinha de opções (energia, débito, como Poder) aberta
    const opcoesRef = useRef(null);
    const quemAbriuRef = useRef(null);

    const slots = useMemo(() => slotsDaAba(ficha, aba, contexto), [ficha, aba, contexto]);
    const { itens, pagina: paginaAtual, total } = paginaDeSlots(slots, pagina);

    // O fixado só vale enquanto o slot está na página aberta (um ataque apagado não prende o Esc).
    const fixadoValido = fixado && itens.some(s => s && s.chave === fixado) ? fixado : null;
    // Esc solta o cartão fixado antes de sair da tela cheia (MapaPalco3D ignora o Esc enquanto há um slot .fixado).
    useEffect(() => {
        if (!fixadoValido) return undefined;
        const aoTecla = (e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            e.preventDefault();
            setFixado(null);
        };
        document.addEventListener('keydown', aoTecla);
        return () => document.removeEventListener('keydown', aoTecla);
    }, [fixadoValido]);

    const liberado = !!ataqueCtx && !!(ataqueCtx.podeRolarDano || ataqueCtx.ignorarTravaAcerto);
    // Usa o ataque salvo / fórmula como o Livro de Combate (mesmo cálculo, alvo e trava de Acerto).
    const usarAtaque = (slot, opcoes = null) => {
        if (!ataqueCtx || !slot) return;
        if (slot.tipo === 'salvo') { ataqueCtx.rolarAtaqueSalvo(slot.item, opcoes); return; }
        const f = slot.item;
        ataqueCtx.rolarDanoCustomizado(f.formula, f.letalidade, opcoes ? opcoes.energiaTipo : f.energiaTipo, opcoes ? opcoes.energiaCusto : f.energiaCusto);
    };
    const executar = (slot, direto = false) => {
        // Shift na arma equipada desequipa (mesmo toggleEquiparItem do Livro), com ou sem Acerto.
        if (direto && slot && slot.tipo === 'arma' && slot.ativo) { if (arsenalCtx) arsenalCtx.toggleEquiparItem(slot.item.id); return; }
        const acao = acaoDoSlot(slot, { liberado });
        if (acao.bloqueado) return;
        if (acao.tipo === 'opcoes') {
            if (direto) { usarAtaque(slot); return; }
            // Guarda quem abriu a janelinha para devolver o foco ao fechar.
            if (!escolhendo) quemAbriuRef.current = typeof document !== 'undefined' ? document.activeElement : null;
            setEscolhendo(slot);
            return;
        }
        if (acao.tipo === 'memorizar') { if (elemCtx) elemCtx.toggleEquiparElem(slot.item.id); return; }
        if (acao.tipo === 'equipar') { if (arsenalCtx) arsenalCtx.toggleEquiparItem(slot.item.id); return; }
        if (acao.tipo === 'atacarArma') { ataqueCtx.rolarDano(); return; }
        if (acao.tipo === 'ligar') { if (alternarTecnica) alternarTecnica(slot.item); return; }
        if (acao.tipo === 'fixar') setFixado(f => (f === slot.chave ? null : slot.chave));
    };
    // As teclas leem sempre o que está na tela agora (sem refazer o ouvinte a cada render).
    const atualRef = useRef(null);
    atualRef.current = ficha ? { itens, executar, liberado, escolhendo: !!escolhendo } : null;

    // 1-9 e 0 usam o slot da página aberta (ignora digitação, modificadores, repetição e janelas que usam os números).
    useEffect(() => {
        const aoTecla = (e) => {
            if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
            const i = indiceDaTecla(e.key);
            if (i < 0 || ehCampoDeTexto(e.target)) return;
            const atual = atualRef.current;
            if (!atual || atual.escolhendo || !atual.itens[i]) return;
            if (document.querySelector(JANELAS_QUE_USAM_OS_NUMEROS)) return;
            // Slot travado (falta o Acerto): a tecla segue livre, sem fingir que fez algo.
            if (acaoDoSlot(atual.itens[i], { liberado: atual.liberado }).bloqueado) return;
            e.preventDefault();
            atual.executar(atual.itens[i]);
        };
        document.addEventListener('keydown', aoTecla);
        return () => document.removeEventListener('keydown', aoTecla);
    }, []);

    // Janelinha de opções: o foco vai para ela; Esc fecha só ela (MapaPalco3D ignora o Esc enquanto ela existe).
    useEffect(() => {
        if (!escolhendo) return undefined;
        const primeiro = opcoesRef.current && opcoesRef.current.querySelector('select, input, button');
        if (primeiro) primeiro.focus();
        const aoTecla = (e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            e.preventDefault();
            setEscolhendo(null);
        };
        document.addEventListener('keydown', aoTecla);
        return () => document.removeEventListener('keydown', aoTecla);
    }, [escolhendo]);
    // Fechou (rolou, cancelou ou Esc): o foco volta ao slot que abriu, se ele ainda estiver na tela. Trocar de slot com a
    // janelinha aberta não conta como fechar: o foco volta ao primeiro que abriu.
    const estavaAberta = useRef(false);
    useEffect(() => {
        if (escolhendo) { estavaAberta.current = true; return; }
        if (!estavaAberta.current) return;
        estavaAberta.current = false;
        const quem = quemAbriuRef.current;
        quemAbriuRef.current = null;
        if (quem && quem.isConnected && typeof quem.focus === 'function') quem.focus();
    }, [escolhendo]);

    const temAlgo = ABAS_HOTBAR.some(a => contagem[a.id] > 0);
    if (!ficha || !temAlgo) return null;

    const trocarAba = (id) => { setAbaEscolhida(id); setPagina(0); setFixado(null); setFocado(null); setEscolhendo(null); };
    const irParaPagina = (n) => { setPagina(n); setFixado(null); setFocado(null); setEscolhendo(null); };
    const confirmarOpcoes = (opcoes) => { const slot = escolhendo; setEscolhendo(null); usarAtaque(slot, opcoes); };
    // Setas, Home e End andam entre as abas (padrão de abas: só a aba aberta recebe o Tab).
    const aoTeclaNasAbas = (e) => {
        const i = ABAS_HOTBAR.findIndex(a => a.id === aba);
        let proxima = -1;
        if (e.key === 'ArrowRight') proxima = (i + 1) % ABAS_HOTBAR.length;
        else if (e.key === 'ArrowLeft') proxima = (i - 1 + ABAS_HOTBAR.length) % ABAS_HOTBAR.length;
        else if (e.key === 'Home') proxima = 0;
        else if (e.key === 'End') proxima = ABAS_HOTBAR.length - 1;
        if (proxima < 0) return;
        e.preventDefault();
        const id = ABAS_HOTBAR[proxima].id;
        trocarAba(id);
        const botao = document.getElementById(`mapa-3d-hotbar-aba-${id}`);
        if (botao) botao.focus();
    };
    const chaveDoCartao = focado || fixadoValido;
    // Só o que está na página aberta tem cartão (um cartão de slot fora da tela não faz sentido).
    const doCartao = chaveDoCartao ? itens.find(s => s && s.chave === chaveDoCartao) : null;
    const alvo = ataqueCtx.alvoAtaque;
    const usaAlvo = doCartao && (doCartao.tipo === 'salvo' || doCartao.tipo === 'formula' || doCartao.tipo === 'tecnica' || (doCartao.tipo === 'arma' && doCartao.ativo));
    const habilidadesDoEscolhido = escolhendo && escolhendo.tipo === 'salvo'
        ? (() => { const res = resolverAtaqueSalvo(escolhendo.item, { poderesAtivos, magiasOfensivas }); return res ? [...res.poderes, ...res.magias] : []; })()
        : [];
    const mostraTrava = aba === 'ataques' || aba === 'armas';

    return (
        <section className="mapa-3d-hotbar" aria-label="Barra de ações">
            {escolhendo && (
                <div className="mapa-3d-hotbar-opcoes" ref={opcoesRef}>
                    <MapaOpcoesGolpe key={escolhendo.chave} tipo={escolhendo.tipo === 'salvo' ? 'salvo' : 'formula'} nome={escolhendo.nome} ficha={ficha}
                        habilidades={habilidadesDoEscolhido} padraoFormula={escolhendo.tipo === 'formula' ? escolhendo.item : null}
                        aoConfirmar={confirmarOpcoes} aoCancelar={() => setEscolhendo(null)} />
                </div>
            )}
            {!escolhendo && doCartao && (
                <div className="mapa-3d-hotbar-cartao" role="tooltip" id="mapa-3d-hotbar-cartao">
                    <strong>{doCartao.nome}</strong>
                    <span className="mapa-3d-hotbar-cartao-tipo">{doCartao.rotuloTipo}{doCartao.ativo === true ? ' · ligada' : ''}</span>
                    {doCartao.detalhes.map((d, i) => <span key={i}>{d}</span>)}
                    {doCartao.aviso && <span className="mapa-3d-hotbar-cartao-aviso">⚠️ {doCartao.aviso}</span>}
                    {usaAlvo && <span className={alvo ? 'mapa-3d-hotbar-cartao-alvo' : 'mapa-3d-hotbar-cartao-sem-alvo'}>{alvo ? `🎯 Alvo: ${nomeNaTela(alvo.nome)}` : 'Sem alvo escolhido'}</span>}
                    <span className="mapa-3d-hotbar-cartao-dica">{acaoDoSlot(doCartao, { liberado }).dica}</span>
                </div>
            )}
            {/* 🎯 Quem está mirado (clique num personagem no 3D para mirar) */}
            <AlvoDaMira3D />
            <div className="mapa-3d-hotbar-abas" role="tablist" aria-label="Tipos de ação" onKeyDown={aoTeclaNasAbas}>
                {ABAS_HOTBAR.map(a => (
                    <button key={a.id} type="button" role="tab" id={`mapa-3d-hotbar-aba-${a.id}`} aria-selected={aba === a.id} tabIndex={aba === a.id ? 0 : -1} aria-controls="mapa-3d-hotbar-slots"
                        className={`mapa-3d-hotbar-aba${aba === a.id ? ' ativa' : ''}`} onClick={() => trocarAba(a.id)}>
                        {a.nome} <small>{contagem[a.id]}</small>
                    </button>
                ))}
                {mostraTrava && (
                    <label className={`mapa-3d-hotbar-trava${liberado ? ' liberada' : ''}`} title="Para Saving Throws ou ataques em Área, que não passam pela trava de Acerto">
                        <input type="checkbox" checked={!!ataqueCtx.ignorarTravaAcerto} onChange={e => ataqueCtx.setIgnorarTravaAcerto(e.target.checked)} />
                        {' '}Ignorar trava de Acerto
                    </label>
                )}
            </div>
            <div className="mapa-3d-hotbar-corpo">
                {total > 1 && <button type="button" className="mapa-3d-hotbar-pagina" onClick={() => irParaPagina(paginaAtual - 1)} disabled={paginaAtual === 0} aria-label="Página anterior">◀</button>}
                <div className="mapa-3d-hotbar-slots" id="mapa-3d-hotbar-slots" role="tabpanel" aria-labelledby={`mapa-3d-hotbar-aba-${aba}`}>
                    {itens.map((s, i) => s ? (() => {
                        const acao = acaoDoSlot(s, { liberado });
                        // Liga/desliga (técnica, arma, poder) e o combo fixado são botões de alternar; ataque é botão comum.
                        // (A arma não alterna no clique — a equipada ataca —, então "equipada" vai no nome, não em aria-pressed.)
                        const pressionado = s.tipo === 'combo' ? fixadoValido === s.chave : (s.tipo !== 'arma' && typeof s.ativo === 'boolean' ? s.ativo : undefined);
                        return (
                        <button key={s.chave} type="button" aria-label={s.tipo === 'arma' && s.ativo ? `${s.nome} (equipada)` : s.nome} aria-describedby={chaveDoCartao === s.chave ? 'mapa-3d-hotbar-cartao' : undefined} aria-pressed={pressionado}
                            aria-disabled={acao.bloqueado || undefined} title={acao.dica}
                            className={`mapa-3d-hotbar-slot slot-${s.icone}${s.ativo === false ? ' desligado' : ''}${fixadoValido === s.chave ? ' fixado' : ''}${acao.bloqueado ? ' travado' : ''}${escolhendo && escolhendo.chave === s.chave ? ' escolhendo' : ''}`}
                            onMouseEnter={() => setFocado(s.chave)} onMouseLeave={() => setFocado(f => (f === s.chave ? null : f))}
                            onFocus={() => setFocado(s.chave)} onBlur={() => setFocado(f => (f === s.chave ? null : f))}
                            onClick={(e) => executar(s, e.shiftKey)}>
                            <span className="mapa-3d-hotbar-tecla" aria-hidden="true">{TECLAS_HOTBAR[i]}</span>
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONES_HOTBAR[s.icone] || ICONES_HOTBAR.espada} /></svg>
                            <span className="mapa-3d-hotbar-nome">{s.nome}</span>
                            {s.aviso && <span className="mapa-3d-hotbar-alerta" aria-hidden="true">!</span>}
                        </button>
                        );
                    })() : (
                        <span key={'vazio' + i} className="mapa-3d-hotbar-slot vazio" aria-hidden="true">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={ICONES_HOTBAR.vazio} /></svg>
                        </span>
                    ))}
                </div>
                {total > 1 && <button type="button" className="mapa-3d-hotbar-pagina" onClick={() => irParaPagina(paginaAtual + 1)} disabled={paginaAtual >= total - 1} aria-label="Próxima página">▶</button>}
            </div>
            {total > 1 && <span className="mapa-3d-hotbar-paginas">Página {paginaAtual + 1} de {total}</span>}
        </section>
    );
}
