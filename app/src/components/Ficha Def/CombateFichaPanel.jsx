import React, { useState, useEffect, useMemo } from 'react';
import useStore from '../../stores/useStore';
import TestesPanel from '../combate/TestesPanel';
import AcertoPanel from '../combate/AcertoPanel';
import AtaquePanel from '../combate/AtaquePanel';
import DefesaPanel from '../combate/DefesaPanel';
import CombosPanel from '../combos/CombosPanel';
import FeedCombate from '../feed/FeedCombate';
import { useFichaAtiva } from './FichaAlvoContext';
import ForcaPainel from '../forca/ForcaPainel';
import { conexaoDaForca } from '../../core/forca';

// ⚔️ Página de Combate da Ficha Definitiva: Testes, Acerto, Ataque e Defesa (antes eram abas separadas), em capítulos, na ordem em
// que um golpe acontece. Cada tela age sobre a ficha em foco (a do jogador, ou a que o Mestre está vendo).
export const CAPITULOS_COMBATE = [
    { id: 'testes', label: 'Testes', icon: '🎲', Painel: TestesPanel },
    { id: 'acerto', label: 'Acerto', icon: '🎯', Painel: AcertoPanel },
    { id: 'ataque', label: 'Ataque', icon: '🗡️', Painel: AtaquePanel },
    { id: 'defesa', label: 'Defesa', icon: '🛡️', Painel: DefesaPanel },
    { id: 'combos', label: 'Combos', icon: '🥋', Painel: CombosPanel }
];
// 🌌 Capítulo extra só para quem tem conexão com a Força (ou o Mestre): usar as técnicas na luta.
const PainelForcaCombate = () => <ForcaPainel modo="combate" />;
export const CAPITULO_FORCA = { id: 'forca', label: 'Força', icon: '🌌', Painel: PainelForcaCombate };

export default function CombateFichaPanel() {
    // Quem manda abrir já num capítulo (ex.: "conjurar" leva ao Ataque) deixa o pedido no store; aqui ele é consumido.
    const { ficha } = useFichaAtiva();
    const isMestre = useStore(s => s.isMestre);
    const temForca = !!ficha && (isMestre || conexaoDaForca(ficha).acesso);
    const capitulos = useMemo(() => (temForca ? [...CAPITULOS_COMBATE, CAPITULO_FORCA] : CAPITULOS_COMBATE), [temForca]);
    const setCombateNaTela = useStore(s => s.setCombateNaTela);
    // Enquanto esta página está aberta, rolar não pula pro Feed (ele está aqui embaixo).
    useEffect(() => { setCombateNaTela(true); return () => setCombateNaTela(false); }, [setCombateNaTela]);
    const pedido = useStore(s => s.fichaPaginaPedida);
    const limparPedido = useStore(s => s.limparFichaPaginaPedida);
    const [capitulo, setCapitulo] = useState(() => {
        const pedido0 = pedido;
        return pedido0 && [...CAPITULOS_COMBATE, CAPITULO_FORCA].some(c => c.id === pedido0.capitulo) ? pedido0.capitulo : 'acerto';
    });

    useEffect(() => {
        if (!pedido) return;
        if ([...CAPITULOS_COMBATE, CAPITULO_FORCA].some(c => c.id === pedido.capitulo)) setCapitulo(pedido.capitulo);
        limparPedido();
    }, [pedido, limparPedido]);

    // Ficha de outro personagem que o Mestre abriu e ainda não chegou: espera em vez de quebrar os painéis.
    if (!ficha) return <div className="ficha-papel combate-ficha"><p>Abrindo a ficha...</p></div>;

    // Capítulo pedido que esta ficha não tem (ex.: a Força sem acesso, ou o Mestre tirou o acesso agora): volta para o Acerto.
    const capituloAtual = capitulos.some(c => c.id === capitulo) ? capitulo : 'acerto';
    const indice = Math.max(0, capitulos.findIndex(c => c.id === capituloAtual));
    const atual = capitulos[indice];
    const { Painel } = atual;
    const irPara = (i) => { if (i >= 0 && i < capitulos.length) setCapitulo(capitulos[i].id); };

    return (
        <div className="ficha-papel combate-ficha">
            <div className="combate-ficha-nav">
                <button type="button" className="combate-ficha-folhear" onClick={() => irPara(indice - 1)} disabled={indice === 0}>⮜ FOLHEAR</button>
                <div className="combate-ficha-capitulos" role="tablist" aria-label="Capítulos de Combate">
                    {capitulos.map(c => (
                        <button key={c.id} type="button" role="tab" aria-selected={c.id === capituloAtual} className={`combate-ficha-capitulo${c.id === capituloAtual ? ' ativo' : ''}`} onClick={() => setCapitulo(c.id)}>{c.icon} {c.label}</button>
                    ))}
                </div>
                <button type="button" className="combate-ficha-folhear" onClick={() => irPara(indice + 1)} disabled={indice === capitulos.length - 1}>FOLHEAR ⮞</button>
            </div>
            <h2 className="combate-ficha-titulo">{atual.icon} {atual.label}</h2>
            <Painel />
            {/* Os resultados aparecem aqui mesmo: rolar não tira você da Ficha. */}
            <section className="combate-ficha-feed">
                <h3 className="combate-ficha-feed-titulo">📜 Feed ao vivo</h3>
                <div className="combate-ficha-feed-corpo"><FeedCombate /></div>
            </section>
        </div>
    );
}
