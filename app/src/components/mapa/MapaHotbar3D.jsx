import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import useStore from '../../stores/useStore';
import { useAtaqueForm } from '../combate/AtaqueFormContext';
import { useNomeNaTela } from '../shared/useCegueira';
import { ID_LUGAR_HOTBAR, ABAS_HOTBAR, TECLAS_HOTBAR, ICONES_HOTBAR, slotsDaAba, contagemPorAba, abaInicial, paginaDeSlots } from '../../core/hotbar3D';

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

// 🎮 HUD 3D, etapa (c): barra de ações no estilo BG3 embaixo da tela cheia do 3D. Por enquanto SÓ MOSTRA o que a
// ficha de quem está agindo (o jogador, ou o NPC do "Atuar como" do Mestre) tem pronto: usar continua no Livro de
// Combate (⚔️) até a etapa (d). Fica dentro dos providers do Livro (MapaPanel.jsx) para a etapa (d) reusar o mesmo
// rolarAtaqueSalvo/rolarDanoCustomizado.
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
    const [fixado, setFixado] = useState(null); // chave do slot clicado: o cartão fica aberto até clicar de novo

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

    const temAlgo = ABAS_HOTBAR.some(a => contagem[a.id] > 0);
    if (!ficha || !temAlgo) return null;

    const trocarAba = (id) => { setAbaEscolhida(id); setPagina(0); setFixado(null); setFocado(null); };
    const irParaPagina = (n) => { setPagina(n); setFixado(null); setFocado(null); };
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
    const usaAlvo = doCartao && (doCartao.tipo === 'salvo' || doCartao.tipo === 'formula' || doCartao.tipo === 'tecnica');

    return (
        <section className="mapa-3d-hotbar" aria-label="Barra de ações">
            {doCartao && (
                <div className="mapa-3d-hotbar-cartao" role="tooltip" id="mapa-3d-hotbar-cartao">
                    <strong>{doCartao.nome}</strong>
                    <span className="mapa-3d-hotbar-cartao-tipo">{doCartao.rotuloTipo}{doCartao.ativo === true ? ' · ligada' : ''}</span>
                    {doCartao.detalhes.map((d, i) => <span key={i}>{d}</span>)}
                    {doCartao.aviso && <span className="mapa-3d-hotbar-cartao-aviso">⚠️ {doCartao.aviso}</span>}
                    {usaAlvo && <span className={alvo ? 'mapa-3d-hotbar-cartao-alvo' : 'mapa-3d-hotbar-cartao-sem-alvo'}>{alvo ? `🎯 Alvo: ${nomeNaTela(alvo.nome)}` : 'Sem alvo escolhido'}</span>}
                    <span className="mapa-3d-hotbar-cartao-dica">Para usar agora: Livro de Combate (⚔️).</span>
                </div>
            )}
            <div className="mapa-3d-hotbar-abas" role="tablist" aria-label="Tipos de ação" onKeyDown={aoTeclaNasAbas}>
                {ABAS_HOTBAR.map(a => (
                    <button key={a.id} type="button" role="tab" id={`mapa-3d-hotbar-aba-${a.id}`} aria-selected={aba === a.id} tabIndex={aba === a.id ? 0 : -1} aria-controls="mapa-3d-hotbar-slots"
                        className={`mapa-3d-hotbar-aba${aba === a.id ? ' ativa' : ''}`} onClick={() => trocarAba(a.id)}>
                        {a.nome} <small>{contagem[a.id]}</small>
                    </button>
                ))}
            </div>
            <div className="mapa-3d-hotbar-corpo">
                {total > 1 && <button type="button" className="mapa-3d-hotbar-pagina" onClick={() => irParaPagina(paginaAtual - 1)} disabled={paginaAtual === 0} aria-label="Página anterior">◀</button>}
                <div className="mapa-3d-hotbar-slots" id="mapa-3d-hotbar-slots" role="tabpanel" aria-labelledby={`mapa-3d-hotbar-aba-${aba}`}>
                    {itens.map((s, i) => s ? (
                        <button key={s.chave} type="button" aria-label={s.nome} aria-describedby={chaveDoCartao === s.chave ? 'mapa-3d-hotbar-cartao' : undefined} aria-pressed={fixadoValido === s.chave}
                            className={`mapa-3d-hotbar-slot slot-${s.icone}${s.ativo === false ? ' desligado' : ''}${fixadoValido === s.chave ? ' fixado' : ''}`}
                            onMouseEnter={() => setFocado(s.chave)} onMouseLeave={() => setFocado(f => (f === s.chave ? null : f))}
                            onFocus={() => setFocado(s.chave)} onBlur={() => setFocado(f => (f === s.chave ? null : f))}
                            onClick={() => setFixado(f => (f === s.chave ? null : s.chave))}>
                            <span className="mapa-3d-hotbar-tecla" aria-hidden="true">{TECLAS_HOTBAR[i]}</span>
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONES_HOTBAR[s.icone] || ICONES_HOTBAR.espada} /></svg>
                            <span className="mapa-3d-hotbar-nome">{s.nome}</span>
                            {s.aviso && <span className="mapa-3d-hotbar-alerta" aria-hidden="true">!</span>}
                        </button>
                    ) : (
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
