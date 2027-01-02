import React, { useMemo, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import PedidosItens from './PedidosItens';
import { LIMITES_ITENS } from '../../core/catalogoItens';
import { materiaisDaMochila, quantidadeDe } from '../../core/mochilaItens';
import { TIPOS_FORJA, LIMITES_PEDIDOS } from '../../core/pedidosItens';
import { pedirForja } from '../../services/itensMesa';

// ⚒️ Forja: o jogador conta a ideia e separa os materiais que quer usar; quem decide o gasto de verdade e a peça pronta é o Mestre.
export default function ForjaItens({ mesa, catalogo, isMestre, meuNome }) {
    const inventario = useStore(s => s.minhaFicha && s.minhaFicha.inventario);
    const mochila = useMemo(() => materiaisDaMochila(inventario), [inventario]);
    const [nome, setNome] = useState('');
    const [ideia, setIdeia] = useState('');
    const [tipoItem, setTipoItem] = useState('arma');
    const [separados, setSeparados] = useState({});
    const [retorno, setRetorno] = useState('');
    const trava = useRef(false);

    const enviar = async () => {
        if (trava.current) return;
        if (!nome.trim() || !ideia.trim()) { setRetorno('Dê um nome e conte a ideia.'); return; }
        const materiais = mochila.map(i => ({ id: i.id, nome: i.nome, qtd: separados[String(i.id)] })).filter(m => Number(m.qtd) > 0);
        const demais = mochila.find(i => Number(separados[String(i.id)]) > quantidadeDe(i));
        if (demais) { setRetorno(`Você só tem ${quantidadeDe(demais).toLocaleString('pt-BR')} de ${demais.nome}.`); return; }
        trava.current = true;
        try {
            const r = await pedirForja({ nome, ideia, tipoItem, materiais }, mesa);
            setRetorno(r.ok ? '✔ Ideia enviada. Os materiais só saem da mochila quando o Mestre aprovar.' : r.erro);
            if (r.ok) { setNome(''); setIdeia(''); setSeparados({}); }
        } finally { trava.current = false; }
    };

    return (
        <>
            <p className="registro-explica">{isMestre
                ? 'As ideias dos jogadores chegam aqui. Você diz quanto gastou de cada material e como a peça ficou; o app confere, desconta e entrega.'
                : 'Conte a ideia e separe os materiais. O Mestre diz quanto gastou de cada um e como a peça ficou.'}</p>
            <div className="itens-editor">
                <div className="itens-linha">
                    <label className="itens-campo itens-campo-largo">Nome da peça<input className="input-neon" type="text" maxLength={LIMITES_ITENS.nome} value={nome} onChange={e => setNome(e.target.value)} /></label>
                    <label className="itens-campo">O que é
                        <select className="input-neon" value={tipoItem} onChange={e => setTipoItem(e.target.value)}>{TIPOS_FORJA.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}</select>
                    </label>
                </div>
                <label className="itens-campo itens-campo-largo">A ideia
                    <textarea className="input-neon" rows={3} maxLength={LIMITES_PEDIDOS.ideia} placeholder="Ex.: uma katana de mithril que guarda Raio na lâmina e solta no corte." value={ideia} onChange={e => setIdeia(e.target.value)} />
                </label>
                <span className="itens-rotulo">Materiais da sua mochila</span>
                {mochila.length === 0 && <p className="registro-vazio">Sua mochila não tem materiais. Peça no Catálogo ou troque com alguém.</p>}
                <div className="itens-materiais">
                    {mochila.map(i => (
                        <label key={i.id} className={`itens-material${Number(separados[String(i.id)]) > 0 ? ' usado' : ''}`}>
                            <span>{i.nome} <small>tem {quantidadeDe(i).toLocaleString('pt-BR')}</small></span>
                            <input className="input-neon" type="number" min="0" max={quantidadeDe(i)} step="any" aria-label={`Usar ${i.nome}`} placeholder="0" value={separados[String(i.id)] ?? ''} onChange={e => setSeparados(s => ({ ...s, [String(i.id)]: e.target.value }))} />
                        </label>
                    ))}
                </div>
                <div className="itens-linha"><button type="button" className="btn-neon btn-green registro-botao" onClick={enviar}>⚒️ Enviar ideia ao Mestre</button></div>
                {retorno && <p className="conceder-resultado" role="status">{retorno}</p>}
            </div>
            <h3 className="itens-subtitulo">{isMestre ? 'Ideias esperando' : 'Suas ideias esperando'}</h3>
            <PedidosItens mesa={mesa} catalogo={catalogo} isMestre={isMestre} meuNome={meuNome} tipo="forja" />
        </>
    );
}
