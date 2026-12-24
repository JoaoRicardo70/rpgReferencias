import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import useStore from '../../stores/useStore';
import useQtdPedidosSexta from '../../hooks/useQtdPedidosSexta';
import { listarDestinos } from '../../core/navegacao';
import { ABAS_BARRA_CELULAR, destinosDoMais, abaEstaNoMais } from '../../core/telaCelular';

// 📱 Navegação do celular (core/telaCelular.js): uma barra fixa embaixo com Ficha, Combate, Mapa, Sexta-Feira e "Mais".
// "Mais" abre uma folha com as outras áreas e o bloco da sessão (sala, conta, Trocar, Sair). Substitui o Orbe/Mesa/Hub/Barra só
// enquanto a tela for de celular; a escolha do computador continua guardada.
export default function BarraCelular({ sessao }) {
    const abaAtiva = useStore(s => s.abaAtiva);
    const setAbaAtiva = useStore(s => s.setAbaAtiva);
    const isMestre = useStore(s => s.isMestre);
    const sextaAberta = useStore(s => s.sextaGavetaAberta);
    const setSextaAberta = useStore(s => s.setSextaGavetaAberta);
    const recados = useStore(s => s.sextaRecados.length);
    const qtdPedidos = useQtdPedidosSexta();
    const [maisAberto, setMaisAberto] = useState(false);
    const botaoMaisRef = useRef(null);
    const fecharMaisRef = useRef(null);
    const maisJaAbriu = useRef(false);
    // Acessibilidade: ao abrir a folha o foco vai para o ✕; ao fechar, volta para o botão "Mais" (se nada mais pegou o foco).
    useEffect(() => {
        if (maisAberto) { maisJaAbriu.current = true; if (fecharMaisRef.current) fecharMaisRef.current.focus(); return; }
        if (!maisJaAbriu.current) return;
        const foco = typeof document !== 'undefined' ? document.activeElement : null;
        if ((!foco || foco === document.body) && botaoMaisRef.current) botaoMaisRef.current.focus();
    }, [maisAberto]);

    const destinos = useMemo(() => listarDestinos({ isMestre }), [isMestre]);
    const doMais = useMemo(() => destinosDoMais(destinos), [destinos]);
    const naAbaOraculo = abaAtiva === 'aba-oraculo';
    const maisAtivo = !sextaAberta && abaEstaNoMais(abaAtiva, destinos) && !naAbaOraculo;

    const irPara = useCallback((id) => {
        if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
        setSextaAberta(false);
        setMaisAberto(false);
        setAbaAtiva(id);
    }, [setAbaAtiva, setSextaAberta]);

    // Na aba Oráculo a conversa inteira já está na tela: o botão da Sexta só marca onde você está.
    const alternarSexta = useCallback(() => {
        setMaisAberto(false);
        if (naAbaOraculo) return;
        setSextaAberta(!sextaAberta);
    }, [naAbaOraculo, sextaAberta, setSextaAberta]);

    useEffect(() => {
        if (!maisAberto) return undefined;
        const tecla = (e) => { if (e.key === 'Escape') { e.preventDefault(); setMaisAberto(false); } };
        window.addEventListener('keydown', tecla);
        return () => window.removeEventListener('keydown', tecla);
    }, [maisAberto]);

    return (
        <>
            <nav className="barra-celular" aria-label="Navegação">
                {ABAS_BARRA_CELULAR.map(a => {
                    const ativa = !sextaAberta && abaAtiva === a.id;
                    return (
                        <button key={a.id} type="button" className={`barra-celular-btn${ativa ? ' ativa' : ''}`}
                            aria-current={ativa ? 'page' : undefined} onClick={() => irPara(a.id)}>
                            <span className="barra-celular-icone" aria-hidden="true">{a.icone}</span>
                            <span className="barra-celular-rotulo">{a.rotulo}</span>
                        </button>
                    );
                })}
                <button type="button" className={`barra-celular-btn sexta${sextaAberta || naAbaOraculo ? ' ativa' : ''}`}
                    aria-expanded={sextaAberta} aria-controls="sexta-gaveta" onClick={alternarSexta}
                    aria-label={recados ? `Sexta-Feira: ${recados} recado(s) novo(s)` : 'Sexta-Feira'}>
                    <span className="barra-celular-icone" aria-hidden="true">✨</span>
                    <span className="barra-celular-rotulo">Sexta</span>
                    {recados > 0 && <span className="barra-celular-selo" aria-hidden="true">{recados > 9 ? '9+' : recados}</span>}
                </button>
                <button ref={botaoMaisRef} type="button" className={`barra-celular-btn${maisAtivo || maisAberto ? ' ativa' : ''}`}
                    aria-expanded={maisAberto} aria-haspopup="dialog" onClick={() => setMaisAberto(m => !m)}
                    aria-label={qtdPedidos > 0 ? `Mais áreas: ${qtdPedidos} pedido(s) aguardando aprovação` : 'Mais áreas'}>
                    <span className="barra-celular-icone" aria-hidden="true">☰</span>
                    <span className="barra-celular-rotulo">Mais</span>
                    {qtdPedidos > 0 && <span className="barra-celular-selo" aria-hidden="true">{qtdPedidos > 9 ? '9+' : qtdPedidos}</span>}
                </button>
            </nav>

            {maisAberto && typeof document !== 'undefined' && createPortal(
                <div className="barra-celular-fundo" onClick={(e) => { if (e.target === e.currentTarget) setMaisAberto(false); }}>
                    <div className="barra-celular-folha" role="dialog" aria-modal="true" aria-label="Mais áreas">
                        <div className="barra-celular-folha-topo">
                            <strong>Mais áreas</strong>
                            <button ref={fecharMaisRef} type="button" className="barra-celular-fechar" onClick={() => setMaisAberto(false)} aria-label="Fechar">✕</button>
                        </div>
                        <div className="barra-celular-grade">
                            {doMais.map(d => (
                                <button key={d.id} type="button" className={`barra-celular-destino nav-grupo-${d.grupo}${d.id === abaAtiva ? ' ativa' : ''}`}
                                    aria-current={d.id === abaAtiva ? 'page' : undefined} onClick={() => irPara(d.id)}>
                                    <span className="barra-celular-destino-icone" aria-hidden="true">{d.icone}</span>
                                    <span className="barra-celular-destino-nome">{d.curto || d.nome}</span>
                                    {d.id === 'aba-mestre' && qtdPedidos > 0 && <span className="barra-celular-selo" aria-hidden="true">{qtdPedidos > 9 ? '9+' : qtdPedidos}</span>}
                                </button>
                            ))}
                        </div>
                        {sessao && <div className="barra-celular-sessao">{sessao}</div>}
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}
