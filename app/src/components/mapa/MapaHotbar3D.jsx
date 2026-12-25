import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import {
    ID_LUGAR_HOTBAR, ABAS_HOTBAR, TECLAS_HOTBAR, ICONES_HOTBAR, slotsDaAba, contagemPorAba, abaInicial, paginaDeSlots, acaoDoSlot, indiceDaTecla,
    ABA_FIXADOS, slotsDeTodas, buscarSlots, elementosDosSlots, filtrarPorElemento, slotsFixados, alternarFixado, lerFixados, salvarFixados,
} from '../../core/hotbar3D';

const MAX_BOLINHAS = 12; // até isto de páginas, bolinhas clicáveis; mais que isso, "Página X de Y"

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
    const contagemDasAbas = useMemo(() => contagemPorAba(ficha, contexto), [ficha, contexto]);
    // ⭐ Fixados (botão direito num slot), por personagem neste computador. 🔎 Busca em todas as abas.
    const dono = useStore(s => (s.atorCombate && s.atorCombate.nome) || s.meuNome || '');
    // Os salvos de quem está agindo; as mudanças desta tela valem só para o mesmo dono (trocou de NPC: lê os dele).
    const fixadosSalvos = useMemo(() => lerFixados(dono), [dono]);
    const [mudancaFixados, setMudancaFixados] = useState({ dono: null, lista: [] });
    const fixados = mudancaFixados.dono === dono ? mudancaFixados.lista : fixadosSalvos;
    const todos = useMemo(() => slotsDeTodas(ficha, contexto), [ficha, contexto]);
    const listaFixados = useMemo(() => slotsFixados(todos, fixados), [todos, fixados]);
    const contagem = useMemo(() => ({ ...contagemDasAbas, [ABA_FIXADOS]: listaFixados.length }), [contagemDasAbas, listaFixados.length]);
    const alternarFixo = useCallback((chave) => {
        const nova = alternarFixado(fixados, chave);
        salvarFixados(dono, nova);
        setMudancaFixados({ dono, lista: nova });
    }, [dono, fixados]);
    const ultimaRodada = useRef(0);
    const [busca, setBusca] = useState('');
    const buscando = busca.trim().length > 0;
    const [elementoFiltro, setElementoFiltro] = useState(null);

    // Até escolher, abre a primeira aba com algo; depois vale a escolhida, mesmo vazia (mostra os lugares livres).
    const [abaEscolhida, setAbaEscolhida] = useState(null);
    // Quem tem Fixados abre neles; aba Fixados vazia (soltou o último) volta para a primeira com algo.
    const abaPedida = abaEscolhida === ABA_FIXADOS && listaFixados.length === 0 ? null : abaEscolhida;
    const aba = abaPedida || (listaFixados.length > 0 ? ABA_FIXADOS : abaInicial(contagemDasAbas));
    const [pagina, setPagina] = useState(0);
    const [focado, setFocado] = useState(null); // chave do slot com o cartão aberto (mouse em cima ou foco)
    const [fixado, setFixado] = useState(null); // chave do combo clicado: o cartão fica aberto até clicar de novo
    const [escolhendo, setEscolhendo] = useState(null); // ataque com a janelinha de opções (energia, débito, como Poder) aberta
    const opcoesRef = useRef(null);
    const quemAbriuRef = useRef(null);

    const slotsDaAbaAberta = useMemo(() => (aba === ABA_FIXADOS ? listaFixados : slotsDaAba(ficha, aba, contexto)), [ficha, aba, contexto, listaFixados]);
    // 🎨 Elementos do Grimório (o filtro só aparece com mais de um).
    const elementos = useMemo(() => (aba === 'grimorio' ? elementosDosSlots(slotsDaAbaAberta) : []), [aba, slotsDaAbaAberta]);
    const filtroValido = elementoFiltro && elementos.some(el => el.id === elementoFiltro) ? elementoFiltro : null;
    const slots = useMemo(() => {
        if (buscando) return buscarSlots(todos, busca);
        return filtroValido ? filtrarPorElemento(slotsDaAbaAberta, filtroValido) : slotsDaAbaAberta;
    }, [buscando, todos, busca, filtroValido, slotsDaAbaAberta]);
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
    const ehMestre = useStore(s => !!s.isMestre);
    // Usa o ataque salvo / fórmula como o Livro de Combate (mesmo cálculo, alvo e trava de Acerto).
    const usarAtaque = (slot, opcoes = null) => {
        if (!ataqueCtx || !slot) return;
        if (slot.tipo === 'salvo') { ataqueCtx.rolarAtaqueSalvo(slot.item, opcoes); return; }
        const f = slot.item;
        ataqueCtx.rolarDanoCustomizado(f.formula, f.letalidade, opcoes ? opcoes.energiaTipo : f.energiaTipo, opcoes ? opcoes.energiaCusto : f.energiaCusto);
    };
    // Equipar/desequipar: a Arma Espiritual usa o mesmo flag do Altar da Relíquia; as outras, o toggle do Arsenal.
    const alternarEquipada = (slot) => {
        if (slot.espiritual) { if (ataqueCtx && ataqueCtx.alternarArmaEspiritual) ataqueCtx.alternarArmaEspiritual(); return; }
        if (arsenalCtx) arsenalCtx.toggleEquiparItem(slot.item.id);
    };
    const executar = (slot, direto = false) => {
        // Shift na arma equipada desequipa (mesmo toggle do Livro), com ou sem Acerto — menos a Arma Espiritual travada pelo Mestre.
        if (direto && slot && slot.tipo === 'arma' && slot.ativo) {
            if (!(slot.espiritual && slot.trancada && !ehMestre)) alternarEquipada(slot);
            return;
        }
        const acao = acaoDoSlot(slot, { liberado, ehMestre });
        if (acao.bloqueado) return;
        if (acao.tipo === 'opcoes') {
            if (direto) { usarAtaque(slot); return; }
            // Guarda quem abriu a janelinha para devolver o foco ao fechar.
            if (!escolhendo) quemAbriuRef.current = typeof document !== 'undefined' ? document.activeElement : null;
            setEscolhendo(slot);
            return;
        }
        if (acao.tipo === 'memorizar') { if (elemCtx) elemCtx.toggleEquiparElem(slot.item.id); return; }
        if (acao.tipo === 'equipar') { alternarEquipada(slot); return; }
        if (acao.tipo === 'atacarArma') { ataqueCtx.rolarDano(); return; }
        if (acao.tipo === 'ligar') { if (alternarTecnica) alternarTecnica(slot.item); return; }
        if (acao.tipo === 'fixar') setFixado(f => (f === slot.chave ? null : slot.chave));
    };
    // As teclas leem sempre o que está na tela agora (sem refazer o ouvinte a cada render).
    const atualRef = useRef(null);
    atualRef.current = ficha ? { itens, executar, liberado, ehMestre, escolhendo: !!escolhendo } : null;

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
            if (acaoDoSlot(atual.itens[i], { liberado: atual.liberado, ehMestre: atual.ehMestre }).bloqueado) return;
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

    const trocarAba = (id) => { setAbaEscolhida(id); setPagina(0); setFixado(null); setFocado(null); setEscolhendo(null); setBusca(''); setElementoFiltro(null); };
    // Abas visíveis: ⭐ Fixados só quando há algum (sem poluir quem não usa).
    const abasVisiveis = listaFixados.length > 0 ? [{ id: ABA_FIXADOS, nome: '⭐ Fixados' }, ...ABAS_HOTBAR] : ABAS_HOTBAR;
    const mudarBusca = (texto) => { setBusca(texto); setPagina(0); setFixado(null); setFocado(null); setEscolhendo(null); };
    // Na busca: Enter usa o primeiro resultado que dá para usar agora; Esc limpa (e não fecha a tela cheia).
    const aoTeclaNaBusca = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); if (busca) mudarBusca(''); else e.currentTarget.blur(); return; }
        if (e.key === 'Enter') {
            const primeiro = slots.find(sl => !acaoDoSlot(sl, { liberado, ehMestre }).bloqueado);
            if (primeiro) { e.preventDefault(); executar(primeiro, e.shiftKey); }
            return;
        }
        if (e.key === 'ArrowDown') {
            const botao = document.querySelector('#mapa-3d-hotbar-slots .mapa-3d-hotbar-slot:not(.vazio)');
            if (botao) { e.preventDefault(); botao.focus(); }
        }
    };
    // 🖱️ Rodinha em cima dos slots troca de página.
    const aoRodar = (e) => {
        if (total <= 1 || !e.deltaY) return;
        // Freio: o embalo do touchpad não atravessa todas as páginas de uma vez.
        const agora = Date.now();
        if (agora - ultimaRodada.current < 150) return;
        ultimaRodada.current = agora;
        const proxima = paginaAtual + (e.deltaY > 0 ? 1 : -1);
        if (proxima >= 0 && proxima < total) irParaPagina(proxima);
    };
    const irParaPagina = (n) => { setPagina(n); setFixado(null); setFocado(null); setEscolhendo(null); };
    const confirmarOpcoes = (opcoes) => { const slot = escolhendo; setEscolhendo(null); usarAtaque(slot, opcoes); };
    // Setas, Home e End andam entre as abas (padrão de abas: só a aba aberta recebe o Tab).
    const aoTeclaNasAbas = (e) => {
        if (e.target && e.target.getAttribute && e.target.getAttribute('role') !== 'tab') return;
        const i = abasVisiveis.findIndex(a => a.id === aba);
        let proxima = -1;
        if (e.key === 'ArrowRight') proxima = (i + 1) % abasVisiveis.length;
        else if (e.key === 'ArrowLeft') proxima = (i - 1 + abasVisiveis.length) % abasVisiveis.length;
        else if (e.key === 'Home') proxima = 0;
        else if (e.key === 'End') proxima = abasVisiveis.length - 1;
        if (proxima < 0) return;
        e.preventDefault();
        const id = abasVisiveis[proxima].id;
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
    const mostraTrava = buscando || aba === 'ataques' || aba === 'armas' || aba === ABA_FIXADOS;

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
                    <span className="mapa-3d-hotbar-cartao-dica">{acaoDoSlot(doCartao, { liberado, ehMestre }).dica}</span>
                    <span className="mapa-3d-hotbar-cartao-dica">Botão direito: {fixados.includes(doCartao.chave) ? 'soltar dos ⭐ Fixados' : 'fixar nos ⭐ Fixados'}</span>
                </div>
            )}
            {/* 🎯 Quem está mirado (clique num personagem no 3D para mirar) */}
            <AlvoDaMira3D />
            <div className="mapa-3d-hotbar-abas" role="tablist" aria-label="Tipos de ação" onKeyDown={aoTeclaNasAbas}>
                {abasVisiveis.map(a => (
                    <button key={a.id} type="button" role="tab" id={`mapa-3d-hotbar-aba-${a.id}`} aria-selected={!buscando && aba === a.id} tabIndex={aba === a.id ? 0 : -1} aria-controls="mapa-3d-hotbar-slots"
                        className={`mapa-3d-hotbar-aba${!buscando && aba === a.id ? ' ativa' : ''}${a.id === ABA_FIXADOS ? ' aba-fixados' : ''}`} onClick={() => trocarAba(a.id)}>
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
            {/* 🔎 Busca em todas as abas (Enter usa o primeiro, ↓ vai para os resultados, Esc limpa) e 🎨 o filtro por
                elemento do Grimório (só com mais de um elemento), numa linha só. */}
            <div className="mapa-3d-hotbar-ferramentas">
                <input type="search" className="mapa-3d-hotbar-busca" value={busca} placeholder="🔎 Buscar…" aria-label="Buscar em todas as ações (Enter usa o primeiro)"
                    onChange={e => mudarBusca(e.target.value)} onKeyDown={aoTeclaNaBusca} />
                {buscando && <span className="mapa-3d-hotbar-resultados" role="status">{slots.length === 0 ? 'Nada encontrado' : `${slots.length} resultado${slots.length === 1 ? '' : 's'}`}</span>}
                {!buscando && elementos.length > 1 && (
                <div className="mapa-3d-hotbar-elementos" role="group" aria-label="Filtrar técnicas por elemento">
                    <button type="button" className={`mapa-3d-hotbar-elemento${!filtroValido ? ' ativo' : ''}`} aria-pressed={!filtroValido} onClick={() => { setElementoFiltro(null); setPagina(0); }}>Todos</button>
                    {elementos.map(el => (
                        <button key={el.id} type="button" className={`mapa-3d-hotbar-elemento${filtroValido === el.id ? ' ativo' : ''}`} aria-pressed={filtroValido === el.id}
                            style={el.cor ? { '--cor-elemento': el.cor } : undefined} onClick={() => { setElementoFiltro(f => (f === el.id ? null : el.id)); setPagina(0); }}>
                            {el.nome} <small>{el.quantidade}</small>
                        </button>
                    ))}
                </div>
                )}
            </div>
            <div className="mapa-3d-hotbar-corpo">
                {total > 1 && <button type="button" className="mapa-3d-hotbar-pagina" onClick={() => irParaPagina(paginaAtual - 1)} disabled={paginaAtual === 0} aria-label="Página anterior">◀</button>}
                <div className="mapa-3d-hotbar-slots" id="mapa-3d-hotbar-slots" role="tabpanel" aria-labelledby={buscando ? undefined : `mapa-3d-hotbar-aba-${aba}`} aria-label={buscando ? 'Resultados da busca' : undefined} onWheel={aoRodar}>
                    {itens.map((s, i) => s ? (() => {
                        const acao = acaoDoSlot(s, { liberado, ehMestre });
                        // Liga/desliga (técnica, arma, poder) e o combo fixado são botões de alternar; ataque é botão comum.
                        // (A arma não alterna no clique — a equipada ataca —, então "equipada" vai no nome, não em aria-pressed.)
                        const pressionado = s.tipo === 'combo' ? fixadoValido === s.chave : (s.tipo !== 'arma' && typeof s.ativo === 'boolean' ? s.ativo : undefined);
                        return (
                        <button key={s.chave} type="button" aria-label={s.tipo === 'arma' && s.ativo ? `${s.nome} (equipada)` : s.nome} aria-describedby={chaveDoCartao === s.chave ? 'mapa-3d-hotbar-cartao' : undefined} aria-pressed={pressionado}
                            aria-disabled={acao.bloqueado || undefined} title={acao.dica}
                            className={`mapa-3d-hotbar-slot slot-${s.icone}${s.ativo === false ? ' desligado' : ''}${s.ativo === true ? ' ligado' : ''}${fixados.includes(s.chave) ? ' fixo' : ''}${fixadoValido === s.chave ? ' fixado' : ''}${acao.bloqueado ? ' travado' : ''}${escolhendo && escolhendo.chave === s.chave ? ' escolhendo' : ''}`}
                            style={s.cor ? { '--cor-slot': s.cor } : undefined}
                            onContextMenu={(e) => { e.preventDefault(); alternarFixo(s.chave); }}
                            onMouseEnter={() => setFocado(s.chave)} onMouseLeave={() => setFocado(f => (f === s.chave ? null : f))}
                            onFocus={() => setFocado(s.chave)} onBlur={() => setFocado(f => (f === s.chave ? null : f))}
                            onClick={(e) => executar(s, e.shiftKey)}>
                            <span className="mapa-3d-hotbar-tecla" aria-hidden="true">{TECLAS_HOTBAR[i]}</span>
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONES_HOTBAR[s.icone] || ICONES_HOTBAR.espada} /></svg>
                            <span className="mapa-3d-hotbar-nome">{s.nome}</span>
                            {s.aviso && <span className="mapa-3d-hotbar-alerta" aria-hidden="true">!</span>}
                            {fixados.includes(s.chave) && <span className="mapa-3d-hotbar-estrela" aria-hidden="true">★</span>}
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
            {total > 1 && total <= MAX_BOLINHAS && (
                <div className="mapa-3d-hotbar-bolinhas" role="group" aria-label={`Página ${paginaAtual + 1} de ${total}`}>
                    {Array.from({ length: total }, (_, n) => (
                        <button key={n} type="button" className={`mapa-3d-hotbar-bolinha${n === paginaAtual ? ' atual' : ''}`} aria-label={`Página ${n + 1}`} aria-current={n === paginaAtual ? 'page' : undefined} onClick={() => irParaPagina(n)} />
                    ))}
                </div>
            )}
            {total > MAX_BOLINHAS && <span className="mapa-3d-hotbar-paginas">Página {paginaAtual + 1} de {total}</span>}
        </section>
    );
}
