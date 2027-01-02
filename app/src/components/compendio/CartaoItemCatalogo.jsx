import React, { useMemo, useRef, useState } from 'react';
import { raridadesDaEntrada, resumoDoItem, rotuloDoGrupo, ESTILOS_ITENS, LIMITES_ITENS } from '../../core/catalogoItens';
import { ROTULO_RARIDADE } from '../../core/danoRaridade';
import { jaPediuItem, LIMITES_PEDIDOS } from '../../core/pedidosItens';
import { pedirItem, entregarItem, apagarEntrada, mostrarEntrada, restaurarEntrada } from '../../services/itensMesa';

// 🎒 Um item do Catálogo: escolhe a raridade e a quantidade; o jogador pede, o Mestre entrega, edita, esconde ou apaga.
export default function CartaoItemCatalogo({ entrada, isMestre, meuNome, mesa, nomes, aoEditar, raridadeInicial = '' }) {
    const raridades = raridadesDaEntrada(entrada);
    const [escolhida, setEscolhida] = useState(raridades.includes(raridadeInicial) ? raridadeInicial : raridades[0]);
    const raridade = raridades.includes(escolhida) ? escolhida : raridades[0];
    const [qtd, setQtd] = useState(1);
    const [aberto, setAberto] = useState('');
    const [recado, setRecado] = useState('');
    const [alvos, setAlvos] = useState([]);
    const [retorno, setRetorno] = useState('');
    const [confirmando, setConfirmando] = useState(false);
    const trava = useRef(false);
    const numeros = useMemo(() => resumoDoItem(entrada.versoes[raridade]), [entrada, raridade]);
    const pediu = jaPediuItem(mesa.pedidos, meuNome, entrada.id, raridade);

    const fazer = async (acao, sucesso) => {
        if (trava.current) return; // duplo clique não pede nem entrega duas vezes
        trava.current = true;
        try {
            const r = await acao();
            setRetorno(r.ok === false ? r.erro : sucesso(r));
            if (r.ok !== false) setAberto('');
        } finally { trava.current = false; }
    };
    const entregar = () => fazer(() => entregarItem({ entrada, raridade, qtd, alvos }), (r) => {
        setAlvos([]);
        return [r.dados.length ? `✔ Entregue a ${r.dados.join(', ')}.` : '', r.falhas.length ? `Não foi: ${r.falhas.map(f => `${f.nome} ${f.erro}`.trim()).join('; ')}` : ''].filter(Boolean).join(' ');
    });

    return (
        <div className={`registro-item itens-cartao${entrada.oculto ? ' itens-oculto' : ''}`} data-raridade={raridade}>
            <div className="registro-item-topo">
                <strong>{entrada.nome}</strong>
                <span className="registro-tag">{rotuloDoGrupo(entrada.grupo)}</span>
                {numeros.map(n => <span key={n} className="itens-numero">{n}</span>)}
                <span className="registro-resumo">{entrada.estilos.map(id => (ESTILOS_ITENS.find(e => e.id === id) || { rotulo: '' }).rotulo.split(' ')[0]).join(' ')}{entrada.peso ? ` · ${String(entrada.peso).replace('.', ',')} kg` : ''}</span>
            </div>
            {entrada.desc && <p className="registro-desc">{entrada.desc}</p>}
            <div className="itens-acoes">
                <div className="registro-chips" role="group" aria-label={`Raridade de ${entrada.nome}`}>
                    {raridades.map(r => <button key={r} type="button" data-raridade={r} aria-pressed={r === raridade} className={`registro-chip itens-raridade${r === raridade ? ' ativo' : ''}`} onClick={() => setEscolhida(r)}>{ROTULO_RARIDADE[r]}</button>)}
                </div>
                <label className="itens-qtd">Qtd <input className="input-neon" type="number" min="1" max={LIMITES_ITENS.quantidade} step="1" value={qtd} onChange={e => setQtd(e.target.value)} /></label>
                {!isMestre && <button type="button" className="registro-botao" disabled={pediu} onClick={() => setAberto(a => (a === 'pedir' ? '' : 'pedir'))}>{pediu ? '⏳ Pedido enviado' : '📨 Pedir'}</button>}
                {isMestre && <button type="button" className="registro-botao" aria-expanded={aberto === 'entregar'} onClick={() => setAberto(a => (a === 'entregar' ? '' : 'entregar'))}>🎁 Entregar</button>}
                {isMestre && <button type="button" className="registro-botao" onClick={() => aoEditar(entrada)}>✏️ Editar</button>}
                {isMestre && entrada.editado && <button type="button" className="registro-botao" title="Volta ao item como veio com o app" onClick={() => fazer(() => restaurarEntrada(entrada.id), () => 'Voltou ao original.')}>↩️ Original</button>}
                {isMestre && (entrada.oculto
                    ? <button type="button" className="registro-botao" onClick={() => fazer(() => mostrarEntrada(entrada.id), () => 'Voltou ao catálogo.')}>👁️ Mostrar</button>
                    : entrada.doApp
                        ? <button type="button" className="registro-botao" onClick={() => fazer(() => apagarEntrada(entrada), () => 'Escondido.')}>🙈 Esconder</button>
                        : <button type="button" className="registro-botao" onClick={() => { if (confirmando) fazer(() => apagarEntrada(entrada), () => 'Apagado.'); setConfirmando(c => !c); }}>{confirmando ? 'Apagar mesmo?' : '🗑️ Apagar'}</button>)}
            </div>
            {aberto === 'pedir' && (
                <div className="itens-linha">
                    <input className="input-neon itens-recado" type="text" maxLength={LIMITES_PEDIDOS.recado} placeholder="Recado para o Mestre (opcional): onde achou, como pagou..." value={recado} onChange={e => setRecado(e.target.value)} />
                    <button type="button" className="btn-neon btn-green registro-botao" onClick={() => fazer(() => pedirItem({ entrada, raridade, qtd, recado }, mesa), () => '✔ Pedido enviado. O Mestre decide.')}>Enviar pedido</button>
                </div>
            )}
            {aberto === 'entregar' && (
                <div className="registro-liberar" role="group" aria-label="Quem vai receber">
                    {nomes.map(({ nome, npc }) => <button key={nome} type="button" aria-pressed={alvos.includes(nome)} className={`registro-chip${alvos.includes(nome) ? ' ativo' : ''}`} onClick={() => setAlvos(a => (a.includes(nome) ? a.filter(x => x !== nome) : [...a, nome]))}>{npc ? '👹 ' : ''}{nome}</button>)}
                    {nomes.length === 0 && <span className="registro-vazio">Ninguém para receber.</span>}
                    <button type="button" className="btn-neon btn-green registro-botao" disabled={!alvos.length} onClick={entregar}>Entregar agora</button>
                </div>
            )}
            {retorno && <p className="conceder-resultado" role="status">{retorno}</p>}
        </div>
    );
}
