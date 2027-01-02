import React, { useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import useAcaoDeItem from '../../hooks/useAcaoDeItem';
import { listarTaxas, taxasSugeridas, LIMITES_ITENS, resumoDoItem, quantidadeValida } from '../../core/catalogoItens';
import { itensQuePodemSair, quantidadeDe, quantosTem, descreverItens, descreverFalta, retirarItens } from '../../core/mochilaItens';
import { RARIDADES_PADRAO, ROTULO_RARIDADE, chaveDaRaridade } from '../../core/danoRaridade';
import { trocasVisiveis, LIMITES_PEDIDOS, novoId } from '../../core/pedidosItens';
import { oferecerTroca, aceitarTroca, encerrarTroca, salvarTaxas, apagarTaxa, converterMaterial } from '../../services/itensMesa';

// 🔄 Troca entre jogadores (o oferecido fica guardado até o outro responder) e de material por material, na taxa do Mestre.
const comRaridade = (nome, r) => (r ? `${nome} (${ROTULO_RARIDADE[chaveDaRaridade(r)] || r})` : nome);
const pediuTexto = pede => descreverItens(pede.map(p => ({ nome: comRaridade(p.nome, p.raridade), quantidade: p.qtd })));

function CartaoTroca({ troca, meuNome, inventario }) {
    const [retorno, fazer] = useAcaoDeItem();
    const comigo = troca.para === meuNome;
    const conta = comigo && troca.pede.length ? retirarItens(inventario, troca.pede) : null;
    // Mostra exatamente o que sai da ficha antes de aceitar (pode haver dois itens com o mesmo nome).
    return (
        <div className="registro-item">
            <div className="registro-item-topo">
                <strong>{troca.de}</strong><span>oferece a</span><strong>{troca.para}</strong>
                {troca.oferta.map((i, n) => <span key={`${i.id}-${n}`} className="itens-numero" title={resumoDoItem(i).join(' · ')}>{descreverItens([i])}</span>)}
            </div>
            <p className="registro-desc">{troca.pede.length ? `Em troca de ${pediuTexto(troca.pede)}.` : 'Sem pedir nada em troca.'}{troca.recado ? ` 💬 ${troca.recado}` : ''}</p>
            {conta && !conta.ok && <p className="registro-explica">Você ainda não tem: {descreverFalta(conta.falta)}.</p>}
            {conta && conta.ok && <p className="registro-explica">Ao aceitar, sai da sua ficha: {descreverItens(conta.saiu.map(i => ({ ...i, nome: comRaridade(i.nome, i.raridade || 'comum') })))}.</p>}
            <div className="itens-acoes">
                {comigo && <button type="button" className="btn-neon btn-green registro-botao" disabled={!!conta && !conta.ok} onClick={() => fazer(() => aceitarTroca(troca))}>Aceitar</button>}
                <button type="button" className="registro-botao" onClick={() => fazer(() => encerrarTroca(troca))}>{comigo ? 'Recusar' : troca.de === meuNome ? 'Desistir (os itens voltam)' : 'Desfazer'}</button>
            </div>
            {retorno && <p className="conceder-resultado" role="status">{retorno}</p>}
        </div>
    );
}

function NovaTroca({ mesa, catalogo, meuNome, jogadores, inventario }) {
    const disponiveis = useMemo(() => itensQuePodemSair(inventario), [inventario]);
    const [para, setPara] = useState('');
    const [oferta, setOferta] = useState({});
    const [pede, setPede] = useState([{ nome: '', qtd: 1 }]);
    const [recado, setRecado] = useState('');
    const [retorno, fazer, setRetorno] = useAcaoDeItem();
    const mudarPedido = (i, parte) => setPede(l => l.map((p, n) => (n === i ? { ...p, ...parte } : p)));
    const enviar = () => {
        const lista = disponiveis.map(i => ({ id: i.id, nome: i.nome, qtd: oferta[String(i.id)] })).filter(o => Number(o.qtd) > 0);
        if (!para) { setRetorno('Escolha com quem trocar.'); return; }
        if (!lista.length) { setRetorno('Escolha o que você oferece.'); return; }
        const quer = pede.filter(p => p.nome.trim());
        const semQtd = quer.find(p => !(Number(p.qtd) > 0));
        if (semQtd) { setRetorno(`Diga quantos você quer de ${semQtd.nome.trim()}.`); return; }
        fazer(() => oferecerTroca({ para, oferta: lista, pede: quer, recado }, mesa), '✔ Oferta enviada. Os itens ficam guardados até a resposta.', () => { setOferta({}); setPede([{ nome: '', qtd: 1 }]); setRecado(''); });
    };
    return (
        <div className="itens-editor">
            <label className="itens-campo itens-campo-largo">Trocar com
                <select className="input-neon" value={para} onChange={e => setPara(e.target.value)}>
                    <option value="">Escolher jogador…</option>
                    {jogadores.filter(n => n !== meuNome).map(n => <option key={n} value={n}>{n}</option>)}
                </select>
            </label>
            <span className="itens-rotulo">Você dá (item equipado não aparece)</span>
            {disponiveis.length === 0 && <p className="registro-vazio">Você não tem nada guardado para trocar.</p>}
            <div className="itens-materiais">
                {disponiveis.map(i => (
                    <label key={i.id} className={`itens-material${Number(oferta[String(i.id)]) > 0 ? ' usado' : ''}`}>
                        <span>{i.nome} <small>tem {quantidadeDe(i).toLocaleString('pt-BR')}</small></span>
                        <input className="input-neon" type="number" min="0" max={quantidadeDe(i)} step="any" aria-label={`Oferecer ${i.nome}`} placeholder="0" value={oferta[String(i.id)] ?? ''} onChange={e => setOferta(o => ({ ...o, [String(i.id)]: e.target.value }))} />
                    </label>
                ))}
            </div>
            <span className="itens-rotulo">Você quer (vazio = presente)</span>
            {pede.map((p, i) => (
                <div key={i} className="itens-linha">
                    <input className="input-neon itens-recado" type="text" list="itens-do-catalogo" maxLength={LIMITES_ITENS.nome} aria-label={`Item que você quer ${i + 1}`} placeholder="Nome do item, igual ao da ficha dele" value={p.nome} onChange={e => mudarPedido(i, { nome: e.target.value })} />
                    <select className="input-neon itens-select-raridade" aria-label={`Raridade do item que você quer ${i + 1}`} value={p.raridade || ''} onChange={e => mudarPedido(i, { raridade: e.target.value })}>
                        <option value="">Qualquer raridade</option>{RARIDADES_PADRAO.map(r => <option key={r} value={r}>{ROTULO_RARIDADE[r]}</option>)}
                    </select>
                    <label className="itens-qtd">Qtd <input className="input-neon" type="number" min="1" value={p.qtd} onChange={e => mudarPedido(i, { qtd: e.target.value })} /></label>
                    {i === pede.length - 1 && pede.length < LIMITES_PEDIDOS.itensNaTroca && <button type="button" className="registro-botao" onClick={() => setPede(l => [...l, { nome: '', qtd: 1 }])}>➕ Mais um</button>}
                </div>
            ))}
            <datalist id="itens-do-catalogo">{catalogo.map(e => <option key={e.id} value={e.nome} />)}</datalist>
            <div className="itens-linha">
                <input className="input-neon itens-recado" type="text" maxLength={LIMITES_PEDIDOS.recado} placeholder="Recado (opcional)" value={recado} onChange={e => setRecado(e.target.value)} />
                <button type="button" className="btn-neon btn-green registro-botao" onClick={enviar}>🤝 Oferecer troca</button>
            </div>
            {retorno && <p className="conceder-resultado" role="status">{retorno}</p>}
        </div>
    );
}

function LinhaTaxa({ taxa, isMestre, inventario, catalogo }) {
    const [vezes, setVezes] = useState(1);
    const [retorno, fazer] = useAcaoDeItem();
    const n = quantidadeValida(vezes);
    const tem = quantosTem(inventario, taxa.de);
    return (
        <div className="itens-taxa">
            <span><strong>{taxa.deQtd}× {taxa.de}</strong> por <strong>{taxa.paraQtd}× {taxa.para}</strong> <small>você tem {tem.toLocaleString('pt-BR')}</small></span>
            <label className="itens-qtd">Vezes <input className="input-neon" type="number" min="1" max="999" value={vezes} onChange={e => setVezes(e.target.value)} /></label>
            <button type="button" className="registro-botao" disabled={tem < taxa.deQtd * n} onClick={() => fazer(() => converterMaterial(taxa, n, catalogo), `✔ +${taxa.paraQtd * n} ${taxa.para}`)}>Trocar</button>
            {isMestre && <button type="button" className="registro-botao" aria-label={`Apagar a taxa de ${taxa.de} por ${taxa.para}`} onClick={() => fazer(() => apagarTaxa(taxa.id))}>✕</button>}
            {retorno && <small role="status">{retorno}</small>}
        </div>
    );
}

function Taxas({ mesa, catalogo, isMestre, inventario }) {
    const taxas = useMemo(() => listarTaxas(mesa.taxas), [mesa.taxas]);
    const materiais = useMemo(() => catalogo.filter(e => e.grupo === 'metais' || e.grupo === 'materiais'), [catalogo]);
    const [nova, setNova] = useState({ de: 'Ferro', deQtd: 10, para: 'Prata', paraQtd: 1 });
    const [retorno, fazer] = useAcaoDeItem();
    const escolha = (campo, rotulo) => (
        <label className="itens-campo">{rotulo}
            <select className="input-neon" value={nova[campo]} onChange={e => setNova(x => ({ ...x, [campo]: e.target.value }))}>{materiais.map(m => <option key={m.id} value={m.nome}>{m.nome}</option>)}</select>
        </label>
    );
    return (
        <>
            {taxas.length === 0 && <p className="registro-vazio">{isMestre ? 'Nenhuma taxa ainda. Crie as suas ou comece pelas sugeridas.' : 'O Mestre ainda não abriu nenhuma troca de material.'}</p>}
            {taxas.map(t => <LinhaTaxa key={t.id} taxa={t} isMestre={isMestre} inventario={inventario} catalogo={catalogo} />)}
            {isMestre && (
                <div className="itens-editor">
                    <span className="itens-rotulo">Nova taxa</span>
                    <div className="itens-linha">
                        <label className="itens-campo">Dá<input className="input-neon" type="number" min="1" value={nova.deQtd} onChange={e => setNova(x => ({ ...x, deQtd: e.target.value }))} /></label>
                        {escolha('de', 'De')}
                        <label className="itens-campo">Recebe<input className="input-neon" type="number" min="1" value={nova.paraQtd} onChange={e => setNova(x => ({ ...x, paraQtd: e.target.value }))} /></label>
                        {escolha('para', 'Para')}
                    </div>
                    <div className="itens-linha">
                        <button type="button" className="btn-neon btn-green registro-botao" onClick={() => fazer(() => salvarTaxas({ ...nova, id: novoId('taxa') }, mesa), 'Taxa criada.')}>Criar taxa</button>
                        {taxas.length === 0 && <button type="button" className="registro-botao" onClick={() => fazer(() => salvarTaxas(taxasSugeridas(), mesa), 'Taxas sugeridas criadas. Apague as que não quiser.')}>Usar as sugeridas</button>}
                    </div>
                    {retorno && <p className="conceder-resultado" role="status">{retorno}</p>}
                </div>
            )}
        </>
    );
}

export default function TrocaItens({ mesa, catalogo, isMestre, meuNome, jogadores }) {
    const inventario = useStore(s => s.minhaFicha && s.minhaFicha.inventario);
    const trocas = trocasVisiveis(mesa.trocas, meuNome, isMestre);
    return (
        <>
            <h3 className="itens-subtitulo">🤝 Trocas esperando resposta</h3>
            {trocas.length === 0 && <p className="registro-vazio">Nenhuma troca esperando.</p>}
            {trocas.map(t => <CartaoTroca key={t.id} troca={t} meuNome={meuNome} inventario={inventario} />)}
            <h3 className="itens-subtitulo">Oferecer uma troca</h3>
            <NovaTroca mesa={mesa} catalogo={catalogo} meuNome={meuNome} jogadores={jogadores} inventario={inventario} />
            <h3 className="itens-subtitulo">🔄 Material por material</h3>
            <Taxas mesa={mesa} catalogo={catalogo} isMestre={isMestre} inventario={inventario} />
        </>
    );
}
