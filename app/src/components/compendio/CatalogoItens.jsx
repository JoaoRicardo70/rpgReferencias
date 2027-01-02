import React, { useMemo, useState } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import useItensDaMesa from '../../hooks/useItensDaMesa';
import CartaoItemCatalogo from './CartaoItemCatalogo';
import EditorItemCatalogo from './EditorItemCatalogo';
import PedidosItens from './PedidosItens';
import ForjaItens from './ForjaItens';
import TrocaItens from './TrocaItens';
import { montarCatalogo, filtrarItens, contarPorGrupo, ESTILOS_ITENS } from '../../core/catalogoItens';
import { RARIDADES_PADRAO, ROTULO_RARIDADE, resumoDosPadroes } from '../../core/danoRaridade';
import { listarPedidos, pedidosDe, listarTrocas } from '../../core/pedidosItens';
import { salvarEntrada } from '../../services/itensMesa';

// 🎒 CATÁLOGO DE ITENS (Compêndio, abaixo do Grimório Supremo): armas, poções, metais e o resto, com pedido ao Mestre, Forja e troca.
const POR_PAGINA = 40;
const ehNpc = f => !!(f && (f.isNPC || (f.bio && f.bio.mesa === 'npc')));

export default function CatalogoItens() {
    const isMestre = useStore(s => s.isMestre);
    const meuNome = sanitizarNome(useStore(s => s.meuNome));
    const personagens = useStore(s => s.personagens);
    const { mesa, erro } = useItensDaMesa();
    const [parte, setParte] = useState('catalogo');
    const [filtros, setFiltros] = useState({ busca: '', grupo: '', estilo: '', raridade: '' });
    const [comOcultos, setComOcultos] = useState(false);
    const [mostrar, setMostrar] = useState(POR_PAGINA);
    const [editando, setEditando] = useState(null); // null = fechado · 'novo' · entrada

    const catalogo = useMemo(() => montarCatalogo(mesa), [mesa.catalogo, mesa.ocultos]); // eslint-disable-line react-hooks/exhaustive-deps
    const lista = useMemo(() => (isMestre && comOcultos ? montarCatalogo(mesa, { comOcultos: true }) : catalogo), [isMestre, comOcultos, catalogo, mesa.catalogo, mesa.ocultos]); // eslint-disable-line react-hooks/exhaustive-deps
    const visiveis = useMemo(() => filtrarItens(lista, filtros), [lista, filtros]);
    const grupos = useMemo(() => contarPorGrupo(filtrarItens(lista, { ...filtros, grupo: '' })), [lista, filtros]);
    const nomes = useMemo(() => Object.keys(personagens || {}).filter(n => personagens[n]).map(nome => ({ nome, npc: ehNpc(personagens[nome]) })).sort((a, b) => Number(a.npc) - Number(b.npc) || a.nome.localeCompare(b.nome, 'pt-BR')), [personagens]);
    const filtrar = parteDoFiltro => { setFiltros(f => ({ ...f, ...parteDoFiltro })); setMostrar(POR_PAGINA); };

    const pedidos = isMestre ? listarPedidos(mesa.pedidos) : pedidosDe(mesa.pedidos, meuNome);
    const comigo = listarTrocas(mesa.trocas).filter(t => t.para === meuNome).length;
    const partes = [
        ['catalogo', '🎒 Catálogo', 0], ['pedidos', '📨 Pedidos', pedidos.length],
        ['forja', '⚒️ Forja', pedidos.filter(p => p.tipo === 'forja').length], ['troca', '🔄 Troca', comigo],
    ];
    const salvar = async (entrada) => { const r = await salvarEntrada(entrada, mesa); if (r.ok) setEditando(null); return r; };

    return (
        <div className="fade-in registro-capacidades itens-catalogo">
            <div className="itens-topo"><h2>🎒 CATÁLOGO DE ITENS</h2></div>
            <div className="registro-chips itens-partes" role="tablist" aria-label="Partes do Catálogo de Itens">
                {partes.map(([id, rotulo, n]) => <button key={id} type="button" role="tab" aria-selected={parte === id} className={`registro-chip${parte === id ? ' ativo' : ''}`} onClick={() => setParte(id)}>{rotulo}{n > 0 && <span className="itens-contador">{n}</span>}</button>)}
            </div>
            {erro && <div className="registro-aviso" role="alert">{erro}</div>}

            {parte === 'catalogo' && (
                <>
                    <p className="registro-explica">{isMestre ? 'Entregue, edite ou esconda qualquer item, ou crie os seus.' : 'Escolha a raridade, diga quantos e peça. O item cai na sua ficha quando o Mestre aprovar.'} Dano padrão: {resumoDosPadroes()}.</p>
                    {isMestre && (editando
                        ? <EditorItemCatalogo key={editando === 'novo' ? 'novo' : editando.id} inicial={editando === 'novo' ? null : editando} aoSalvar={salvar} aoCancelar={() => setEditando(null)} />
                        : <button type="button" className="btn-neon btn-green registro-botao itens-novo" onClick={() => setEditando('novo')}>➕ Novo item</button>)}
                    <input className="input-neon registro-busca" type="text" placeholder="🔍 Buscar por nome, tipo ou descrição..." aria-label="Buscar item" value={filtros.busca} onChange={e => filtrar({ busca: e.target.value })} />
                    <div className="registro-filtros">
                        <div className="registro-chips" role="group" aria-label="Filtrar por categoria">
                            <button type="button" className={`registro-chip${filtros.grupo === '' ? ' ativo' : ''}`} onClick={() => filtrar({ grupo: '' })}>Tudo</button>
                            {grupos.map(g => <button key={g.id} type="button" className={`registro-chip${filtros.grupo === g.id ? ' ativo' : ''}`} onClick={() => filtrar({ grupo: g.id })}>{g.rotulo} ({g.total})</button>)}
                        </div>
                        <div className="registro-selects">
                            <select className="input-neon" aria-label="Filtrar por raridade" value={filtros.raridade} onChange={e => filtrar({ raridade: e.target.value })}>
                                <option value="">Todas as raridades</option>{RARIDADES_PADRAO.map(r => <option key={r} value={r}>{ROTULO_RARIDADE[r]}</option>)}
                            </select>
                            <select className="input-neon" aria-label="Filtrar por estilo" value={filtros.estilo} onChange={e => filtrar({ estilo: e.target.value })}>
                                <option value="">Todos os estilos</option>{ESTILOS_ITENS.map(e => <option key={e.id} value={e.id}>{e.rotulo}</option>)}
                            </select>
                            {isMestre && <label className="itens-qtd"><input type="checkbox" checked={comOcultos} onChange={e => setComOcultos(e.target.checked)} /> Ver escondidos</label>}
                            <span className="registro-contagem">{visiveis.length} de {lista.length}</span>
                        </div>
                    </div>
                    {visiveis.length === 0 && <p className="registro-vazio">{filtros.grupo === 'armaduras' && !filtros.busca ? (isMestre ? 'Nenhuma armadura ainda: crie em "➕ Novo item", ou copie uma da sua ficha.' : 'O Mestre ainda não pôs armaduras aqui.') : 'Nada com esses filtros.'}</p>}
                    {visiveis.slice(0, mostrar).map(e => <CartaoItemCatalogo key={`${e.id}-${filtros.raridade}`} entrada={e} raridadeInicial={filtros.raridade} isMestre={isMestre} meuNome={meuNome} mesa={mesa} nomes={nomes} aoEditar={(x) => { setEditando(x); }} />)}
                    {visiveis.length > mostrar && <button type="button" className="registro-botao" onClick={() => setMostrar(m => m + POR_PAGINA)}>Mostrar mais ({visiveis.length - mostrar})</button>}
                </>
            )}
            {parte === 'pedidos' && <PedidosItens mesa={mesa} catalogo={catalogo} isMestre={isMestre} meuNome={meuNome} />}
            {parte === 'forja' && <ForjaItens mesa={mesa} catalogo={catalogo} isMestre={isMestre} meuNome={meuNome} />}
            {parte === 'troca' && <TrocaItens mesa={mesa} catalogo={catalogo} isMestre={isMestre} meuNome={meuNome} jogadores={nomes.filter(n => !n.npc).map(n => n.nome)} />}
        </div>
    );
}
