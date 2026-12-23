import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import useStore from '../../stores/useStore';
import { ehNpc } from '../../core/tipoPersonagem';
import { DEFESAS, mesmoNome } from '../../core/escolhaDefesa';
import { lerPendentes, ouvirPendentes, resolverPendentes, pedidosVisiveis, responderDefesa, cancelarPedido, valoresDeDefesa, opcaoDeRedirecionar, redirecionarDefesa } from '../../services/escolhaDefesa';
import { useNomeNaTela } from '../shared/useCegueira';
import useVisiveisNoMapa from '../shared/useVisiveisNoMapa';

// 🛡️ Quem é atacado escolhe aqui Esquiva ou Bloqueio, SEM ver o Acerto (core/escolhaDefesa.js). O Mestre escolhe pelos NPCs e pode
// resolver por um jogador; o atacante vê o que está esperando (e é o aparelho dele que publica o resultado).
function Opcoes({ alvo, aoEscolher }) {
    const valores = valoresDeDefesa(alvo);
    return (
        <div className="defesa-escolha-botoes">
            {DEFESAS.map(d => (
                <button key={d.id} type="button" className="btn-neon" onClick={() => aoEscolher(d.id)} aria-label={`${d.nome} de ${alvo}`}>
                    {d.rotulo} (CA {Math.floor(valores[d.id]).toLocaleString('pt-BR')})
                </button>
            ))}
        </div>
    );
}

// 🔀 Quem tem a Reação de redirecionar (core/redirecionar.js) pode jogar o golpe em alguém ao lado, no lugar de se defender.
function Redirecionar({ opcao, alvo, aoRedirecionar }) {
    const nomeNaTela = useNomeNaTela();
    const [para, setPara] = useState('');
    const escolhido = opcao.candidatos.includes(para) ? para : opcao.candidatos[0];
    return (
        <div className="defesa-escolha-linha">
            <span>🔀 {opcao.nome} (Reação): jogar o golpe em</span>
            <select className="input-neon defesa-escolha-quem" value={escolhido} onChange={e => setPara(e.target.value)} aria-label={`Em quem ${alvo} joga o golpe`}>
                {opcao.candidatos.map(n => <option key={n} value={n}>{nomeNaTela(n)}</option>)}
            </select>
            <button type="button" className="btn-neon btn-small" onClick={() => aoRedirecionar(escolhido)}>🔀 Redirecionar</button>
        </div>
    );
}

export default function DefesaEscolhaBarra() {
    const visivel = useVisiveisNoMapa();
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const nomeNaTela = useNomeNaTela();
    const feed = useStore(s => s.feedCombate);
    const meuNome = useStore(s => s.meuNome);
    const isMestre = useStore(s => s.isMestre);
    const personagens = useStore(s => s.personagens);
    const [pendentes, setPendentes] = useState(() => lerPendentes());
    const [respondidas, setRespondidas] = useState({});
    const [resolvendoPor, setResolvendoPor] = useState('');

    useEffect(() => ouvirPendentes(() => setPendentes(lerPendentes())), []);
    const mesaId = useStore(s => s.mesaId);
    const minhaFicha = useStore(s => s.minhaFicha);
    useEffect(() => { setPendentes(lerPendentes()); }, [meuNome, mesaId]);
    // Também ao chegarem as fichas: depois de um recarregamento o golpe espera por elas.
    useEffect(() => { resolverPendentes(feed); }, [feed, pendentes, meuNome, mesaId, personagens, minhaFicha]);

    const pedidos = useMemo(() => pedidosVisiveis(feed), [feed, pendentes]);

    const escolher = (pedido, alvo, escolha, porMestre) => {
        const chave = `${pedido.id}|${alvo}`;
        if (respondidas[chave]) return;
        setRespondidas(r => ({ ...r, [chave]: true }));
        setResolvendoPor('');
        responderDefesa(pedido.id, alvo, escolha, { nome: porMestre ? meuNome : alvo, porMestre });
    };

    const redirecionar = (pedido, alvo, para) => {
        const chave = `${pedido.id}|${alvo}`;
        if (respondidas[chave]) return;
        if (!redirecionarDefesa(pedido.id, alvo, para)) { adicionarAviso?.('Não dá mais para redirecionar este golpe (nada foi gasto).', 'alerta'); return; }
        setRespondidas(r => ({ ...r, [chave]: true }));
    };

    const cartoes = pedidos.map((pedido) => {
        const souAtacanteAqui = pendentes.some(p => p.id === pedido.id);
        const faltam = pedido.alvos.filter(a => !pedido.escolhas[a] && !respondidas[`${pedido.id}|${a}`]);
        // Minhas escolhas: eu mesmo e, sendo o Mestre, os NPCs.
        const minhas = faltam.filter(a => mesmoNome(a, meuNome) || (isMestre && ehNpc((personagens || {})[a])));
        const dosOutros = faltam.filter(a => !minhas.includes(a));
        const acompanho = (isMestre || souAtacanteAqui) && dosOutros.length > 0;
        if (minhas.length === 0 && !acompanho && !(souAtacanteAqui || (isMestre && faltam.length === 0))) return null;
        if (faltam.length === 0 && !isMestre && !souAtacanteAqui) return null;
        return (
            <div key={pedido.id} className="defesa-escolha-cartao">
                {minhas.map((alvo) => {
                    const opcao = opcaoDeRedirecionar(pedido, alvo, { visivel });
                    return (<div key={alvo}>
                        <div className="defesa-escolha-titulo">{nomeNaTela(pedido.atacante)} atacou {mesmoNome(alvo, meuNome) ? 'você' : nomeNaTela(alvo)}. Como {mesmoNome(alvo, meuNome) ? 'você se defende' : 'se defende'}?</div>
                        <Opcoes alvo={alvo} aoEscolher={(e) => escolher(pedido, alvo, e, !mesmoNome(alvo, meuNome))} />
                        {opcao && <Redirecionar opcao={opcao} alvo={alvo} aoRedirecionar={(para) => redirecionar(pedido, alvo, para)} />}
                    </div>);
                })}
                {acompanho && dosOutros.map(alvo => (
                    <div key={alvo}>
                        <div className="defesa-escolha-linha">
                            <span>⏳ Ataque de {nomeNaTela(pedido.atacante)}: aguardando a defesa de <strong>{nomeNaTela(alvo)}</strong></span>
                            {isMestre && <button type="button" className="btn-neon btn-small" onClick={() => setResolvendoPor(resolvendoPor === `${pedido.id}|${alvo}` ? '' : `${pedido.id}|${alvo}`)}>Resolver por {alvo}</button>}
                        </div>
                        {isMestre && resolvendoPor === `${pedido.id}|${alvo}` && <Opcoes alvo={alvo} aoEscolher={(e) => escolher(pedido, alvo, e, true)} />}
                    </div>
                ))}
                {(souAtacanteAqui || isMestre) && (
                    <div className="defesa-escolha-linha">
                        <span>{faltam.length === 0 ? `⏳ Ataque de ${nomeNaTela(pedido.atacante)}: escolhas feitas, aguardando o aparelho de quem atacou publicar o resultado.` : ''}</span>
                        <button type="button" className="btn-neon btn-small" onClick={() => cancelarPedido(pedido.id, { nome: meuNome })}>{souAtacanteAqui ? 'Cancelar ataque' : 'Descartar ataque'}</button>
                    </div>
                )}
            </div>
        );
    }).filter(Boolean);

    if (cartoes.length === 0 || typeof document === 'undefined' || !document.body) return null;
    return createPortal(<div className="defesa-escolha" role="region" aria-label="Escolha de defesa">{cartoes}</div>, document.body);
}
