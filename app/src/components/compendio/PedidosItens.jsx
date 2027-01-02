import React, { useCallback, useEffect, useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import VersaoItemCampos from './VersaoItemCampos';
import { itemDoCatalogo, raridadesDaEntrada, resumoDoItem, LIMITES_ITENS, normalizarVersaoAvulsa } from '../../core/catalogoItens';
import { RARIDADES_PADRAO, ROTULO_RARIDADE, dadoPadrao, dadoAoTrocarRaridade } from '../../core/danoRaridade';
import useAcaoDeItem from '../../hooks/useAcaoDeItem';
import { materiaisDaMochila, quantidadeDe, retirarItens, descreverFalta } from '../../core/mochilaItens';
import { TIPOS_FORJA, listarPedidos, pedidosDe } from '../../core/pedidosItens';
import { aprovarItem, aprovarForja, tirarPedido } from '../../services/itensMesa';

// 📨 Pedidos de item e de Forja. O Mestre vê todos e resolve; o jogador vê os seus e pode desistir.
// Rascunho da peça por pedido: aprovar tira o pedido da lista por um instante, e se algo falhar ele volta como o Mestre deixou.
const rascunhos = new Map();

function PedidoDeItem({ pedido, catalogo }) {
    const entrada = catalogo.find(e => e.id === pedido.itemId);
    const raridades = raridadesDaEntrada(entrada);
    const [escolhida, setRaridade] = useState(pedido.raridade);
    const raridade = raridades.includes(escolhida) ? escolhida : raridades[0]; // o Mestre pode ter tirado a raridade pedida
    const [qtd, setQtd] = useState(pedido.qtd);
    const [erro, fazer] = useAcaoDeItem();
    const numeros = resumoDoItem(itemDoCatalogo(entrada, raridade));
    return (
        <div className="registro-item">
            <div className="registro-item-topo">
                <strong>{pedido.de}</strong> <span>quer</span> <strong>{pedido.nome}</strong>
                {numeros.map(n => <span key={n} className="itens-numero">{n}</span>)}
            </div>
            {pedido.recado && <p className="registro-desc">💬 {pedido.recado}</p>}
            {entrada && raridade !== pedido.raridade && escolhida === pedido.raridade && <p className="registro-explica">O pedido era {ROTULO_RARIDADE[pedido.raridade]}, que não existe mais neste item.</p>}
            {!entrada && <p className="registro-aviso">Este item não está mais no catálogo.</p>}
            <div className="itens-acoes">
                {entrada && <label className="itens-qtd">Raridade
                    <select className="input-neon" value={raridade} onChange={e => setRaridade(e.target.value)}>{raridades.map(r => <option key={r} value={r}>{ROTULO_RARIDADE[r]}</option>)}</select>
                </label>}
                {entrada && <label className="itens-qtd">Qtd <input className="input-neon" type="number" min="1" max={LIMITES_ITENS.quantidade} value={qtd} onChange={e => setQtd(e.target.value)} /></label>}
                {entrada && <button type="button" className="btn-neon btn-green registro-botao" onClick={() => fazer(() => aprovarItem(pedido, { entrada, raridade, qtd }))}>Aprovar e entregar</button>}
                <button type="button" className="btn-neon btn-red registro-botao" onClick={() => fazer(() => tirarPedido(pedido))}>Negar</button>
            </div>
            {erro && <p className="registro-aviso" role="alert">{erro}</p>}
        </div>
    );
}

// ⚒️ O Mestre decide quanto gasta de cada material da mochila do jogador e como a peça fica.
function PedidoDeForja({ pedido }) {
    const inventario = useStore(s => { const f = s.personagens && s.personagens[pedido.de]; return f && f.inventario; });
    const mochila = useMemo(() => materiaisDaMochila(inventario), [inventario]);
    const [guardado] = useState(() => rascunhos.get(pedido.id) || {});
    const [gastos, setGastos] = useState(() => guardado.gastos || Object.fromEntries(pedido.materiais.map(m => [String(m.id), m.qtd])));
    const [tipo, setTipo] = useState(guardado.tipo || pedido.tipoItem);
    const [raridade, guardarRaridade] = useState(guardado.raridade || 'comum');
    const [nome, setNome] = useState(guardado.nome ?? pedido.nome);
    const [desc, setDesc] = useState(guardado.desc ?? pedido.ideia);
    const [versao, setVersao] = useState(() => { if (guardado.versao) return guardado.versao; const d = dadoPadrao('comum'); return { armaTipo: 'espada', alcance: 1, dadosQtd: d.qtd, dadosFaces: d.faces }; });
    const [erro, fazer, setErro] = useAcaoDeItem();
    useEffect(() => { rascunhos.set(pedido.id, { gastos, tipo, raridade, nome, desc, versao }); }, [pedido.id, gastos, tipo, raridade, nome, desc, versao]);
    const mudarVersao = useCallback(parte => setVersao(v => ({ ...v, ...parte })), []);
    const setRaridade = (r) => {
        guardarRaridade(r);
        setVersao((v) => { const d = dadoAoTrocarRaridade({ qtd: v.dadosQtd, faces: v.dadosFaces, nova: r }); return { ...v, dadosQtd: d.qtd, dadosFaces: d.faces }; });
    };
    const sumiram = pedido.materiais.filter(m => !mochila.some(i => String(i.id) === String(m.id)));
    const aprovar = () => {
        const item = normalizarVersaoAvulsa(versao, { nome, tipo, raridade, desc });
        if (!item) { setErro('Falta o nome da peça.'); return; }
        const lista = mochila.map(i => ({ id: i.id, nome: i.nome, qtd: gastos[String(i.id)] })).filter(g => Number(g.qtd) > 0);
        const conta = retirarItens(inventario, lista);
        if (!conta.ok) { setErro(`Falta ${descreverFalta(conta.falta)}.`); return; }
        fazer(() => aprovarForja(pedido, { item, gastos: lista }), '', () => rascunhos.delete(pedido.id));
    };
    return (
        <div className="registro-item">
            <div className="registro-item-topo"><strong>⚒️ {pedido.de}</strong> <span>quer forjar</span> <strong>{pedido.nome}</strong></div>
            <p className="registro-desc itens-ideia">{pedido.ideia}</p>
            <span className="itens-rotulo">Quanto gastou de cada material</span>
            {sumiram.length > 0 && <p className="registro-explica">Não está mais na mochila: {sumiram.map(m => m.nome).join(', ')}.</p>}
            {mochila.length === 0 && <p className="registro-vazio">A mochila de {pedido.de} não tem materiais.</p>}
            <div className="itens-materiais">
                {mochila.map(i => (
                    <label key={i.id} className={`itens-material${Number(gastos[String(i.id)]) > 0 ? ' usado' : ''}`}>
                        <span>{i.nome} <small>tem {quantidadeDe(i).toLocaleString('pt-BR')}</small></span>
                        <input className="input-neon" type="number" min="0" max={quantidadeDe(i)} step="any" aria-label={`Gasto de ${i.nome}`} value={gastos[String(i.id)] ?? ''} placeholder="0" onChange={e => setGastos(g => ({ ...g, [String(i.id)]: e.target.value }))} />
                    </label>
                ))}
            </div>
            <span className="itens-rotulo">Como a peça ficou</span>
            <div className="itens-linha">
                <label className="itens-campo itens-campo-largo">Nome<input className="input-neon" type="text" maxLength={LIMITES_ITENS.nome} value={nome} onChange={e => setNome(e.target.value)} /></label>
                <label className="itens-campo">O que é
                    <select className="input-neon" value={tipo} onChange={e => setTipo(e.target.value)}>{TIPOS_FORJA.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}</select>
                </label>
                <label className="itens-campo">Raridade
                    <select className="input-neon" value={raridade} onChange={e => setRaridade(e.target.value)}>{RARIDADES_PADRAO.map(r => <option key={r} value={r}>{ROTULO_RARIDADE[r]}</option>)}</select>
                </label>
            </div>
            <label className="itens-campo itens-campo-largo">Descrição<textarea className="input-neon" rows={2} maxLength={LIMITES_ITENS.desc} value={desc} onChange={e => setDesc(e.target.value)} /></label>
            <VersaoItemCampos tipo={tipo} raridade={raridade} versao={versao} onChange={mudarVersao} />
            <div className="itens-linha">
                <button type="button" className="btn-neon btn-green registro-botao" onClick={aprovar}>⚒️ Aprovar e forjar</button>
                <button type="button" className="btn-neon btn-red registro-botao" onClick={() => fazer(() => tirarPedido(pedido))}>Negar</button>
            </div>
            {erro && <p className="registro-aviso" role="alert">{erro}</p>}
        </div>
    );
}

function MeuPedido({ pedido }) {
    const [erro, fazer] = useAcaoDeItem();
    return (
        <div className="registro-item">
            <div className="registro-item-topo">
                <strong>{pedido.tipo === 'forja' ? '⚒️ ' : ''}{pedido.nome}</strong>
                <span className="registro-tag">{pedido.tipo === 'forja' ? 'Forja' : `${ROTULO_RARIDADE[pedido.raridade]}${pedido.qtd > 1 ? ` · ${pedido.qtd}×` : ''}`}</span>
                <span className="registro-resumo">⏳ esperando o Mestre</span>
                <button type="button" className="registro-botao" onClick={() => fazer(() => tirarPedido(pedido))}>Desistir</button>
            </div>
            {erro && <p className="registro-aviso" role="alert">{erro}</p>}
        </div>
    );
}

// `tipo` filtra ('forja' na aba da Forja); vazio = todos.
export default function PedidosItens({ mesa, catalogo, isMestre, meuNome, tipo = '' }) {
    const lista = (isMestre ? listarPedidos(mesa.pedidos) : pedidosDe(mesa.pedidos, meuNome)).filter(p => !tipo || p.tipo === tipo);
    if (!lista.length) return <p className="registro-vazio">{isMestre ? 'Nenhum pedido esperando.' : 'Você não tem pedidos esperando.'}</p>;
    return lista.map(p => (!isMestre ? <MeuPedido key={p.id} pedido={p} /> : p.tipo === 'forja' ? <PedidoDeForja key={p.id} pedido={p} /> : <PedidoDeItem key={p.id} pedido={p} catalogo={catalogo} />));
}
