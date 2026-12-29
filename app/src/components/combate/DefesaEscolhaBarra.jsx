import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import useStore from '../../stores/useStore';
import { ehNpc } from '../../core/tipoPersonagem';
import { DEFESAS, mesmoNome } from '../../core/escolhaDefesa';
import { lerPendentes, ouvirPendentes, resolverPendentes, pedidosVisiveis, responderDefesa, opcoesDeElemento, cancelarPedido, valoresDeDefesa, opcaoDeRedirecionar, redirecionarDefesa, opcaoDeContraAtaque, contraAtacarDefesa } from '../../services/escolhaDefesa';
import { escolhaDoAlvo, escolheuContra, situacaoDoContra } from '../../core/contraAtaque';
import { previsaoDaDefesa } from '../../core/defesaElemental';
import { rotuloElemento } from '../../core/vantagemElemental';
import { useNomeNaTela } from '../shared/useCegueira';
import DesvioNervoso, { temDesvioNervoso } from './DesvioNervoso';
import useVisiveisNoMapa from '../shared/useVisiveisNoMapa';

// 🛡️ Quem é atacado escolhe aqui Esquiva ou Bloqueio, SEM ver o Acerto (core/escolhaDefesa.js). O Mestre escolhe pelos NPCs e pode
// resolver por um jogador; o atacante vê o que está esperando (e é o aparelho dele que publica o resultado).
const PREVISAO = { protege: ' ✅ protege', piora: ' ⚠️ piora', neutro: ' (neutro)' };
function Opcoes({ alvo, elementoDoGolpe = '', aoEscolher }) {
    const valores = valoresDeDefesa(alvo);
    const [elemento, setElemento] = useState('');
    const elementos = opcoesDeElemento(alvo);
    const escolhido = elementos.includes(elemento) ? elemento : '';
    const doGolpe = elementoDoGolpe && elementoDoGolpe !== 'fisico' ? rotuloElemento(elementoDoGolpe) : '';
    return (
        <>
        {elementos.length > 0 && (
            <div className="defesa-escolha-linha defesa-escolha-elemento">
                <span>🌊 {doGolpe ? `O golpe é de ${doGolpe}. ` : ''}Defender com um elemento (Reação):</span>
                <select className="input-neon defesa-escolha-quem" value={escolhido} onChange={e => setElemento(e.target.value)} aria-label={`Elemento da defesa de ${alvo}`}>
                    <option value="">Nenhum</option>
                    {elementos.map(id => <option key={id} value={id}>{rotuloElemento(id)}{PREVISAO[previsaoDaDefesa(elementoDoGolpe, id)] || ''}</option>)}
                </select>
            </div>
        )}
        <div className="defesa-escolha-botoes">
            {DEFESAS.map(d => (
                <button key={d.id} type="button" className="btn-neon" onClick={() => aoEscolher(d.id, escolhido)} aria-label={`${d.nome} de ${alvo}`}>
                    {d.rotulo} (CA {Math.floor(valores[d.id]).toLocaleString('pt-BR')})
                </button>
            ))}
        </div>
        </>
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

// ⚔️ Quem tem o efeito pode contra-atacar antes do golpe (core/contraAtaque.js): se acertar, ele é cancelado.
function ContraAtacar({ opcao, aoContraAtacar }) {
    return (
        <div className="defesa-escolha-linha">
            <span>⚔️ {opcao.nome}{opcao.livre ? '' : ' (Reação)'}: contra-atacar antes. Se acertar, o golpe é cancelado.{opcao.motivo && <small className="defesa-escolha-motivo"> {opcao.motivo}</small>}</span>
            <button type="button" className="btn-neon btn-small" disabled={!!opcao.motivo} onClick={aoContraAtacar}>⚔️ Contra-atacar</button>
        </div>
    );
}

// Em que pé está o contra-ataque de quem o escolheu. Só com o Acerto dele esperando a defesa do atacante não dá para desistir.
function ContraAtaqueEmCurso({ situacao, alvo, souEu, atacante, children }) {
    const quem = souEu ? 'você' : alvo;
    if (situacao === 'rolado') return <div className="defesa-escolha-titulo">⚔️ Contra-ataque feito: aguardando a defesa de {atacante}.</div>;
    if (situacao === 'acertou') return <div className="defesa-escolha-titulo">⚔️ O contra-ataque acertou: o golpe de {atacante} está sendo cancelado.</div>;
    if (situacao === 'errou') return <><div className="defesa-escolha-titulo">⚔️ O contra-ataque errou. Como {quem} se defende de {atacante}?</div>{children}</>;
    return (
        <>
            <div className="defesa-escolha-titulo">⚔️ Role agora o Acerto {souEu ? '' : `de ${alvo} `}contra {atacante} (Mapa ou aba Acerto).</div>
            <div className="defesa-escolha-linha"><span>Desistiu? Escolha a defesa:</span></div>
            {children}
        </>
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

    const escolher = (pedido, alvo, escolha, porMestre, elemento = '') => {
        const chave = `${pedido.id}|${alvo}`;
        if (respondidas[chave]) return;
        if (responderDefesa(pedido.id, alvo, escolha, { nome: porMestre ? meuNome : alvo, porMestre, ...(elemento ? { elemento } : {}) }) === false) {
            adicionarAviso?.('Não dá mais para se defender com esse elemento (nada foi gasto). Escolha de novo.', 'alerta');
            return;
        }
        setRespondidas(r => ({ ...r, [chave]: true }));
        setResolvendoPor('');
    };

    const redirecionar = (pedido, alvo, para) => {
        const chave = `${pedido.id}|${alvo}`;
        if (respondidas[chave]) return;
        if (!redirecionarDefesa(pedido.id, alvo, para)) { adicionarAviso?.('Não dá mais para redirecionar este golpe (nada foi gasto).', 'alerta'); return; }
        setRespondidas(r => ({ ...r, [chave]: true }));
    };

    // Um clique por golpe: o segundo, antes de o Feed devolver a escolha, gastaria outra Reação.
    const contrasEnviados = useRef(new Set());
    const contraAtacar = (pedido, alvo) => {
        const chave = `${pedido.id}|${alvo}`;
        if (contrasEnviados.current.has(chave)) return;
        if (!contraAtacarDefesa(pedido.id, alvo)) { adicionarAviso?.('Não dá mais para contra-atacar este golpe (nada foi gasto).', 'alerta'); return; }
        contrasEnviados.current.add(chave);
    };

    const cartoes = pedidos.map((pedido) => {
        const contraAtacou = (a) => escolheuContra(escolhaDoAlvo(pedido, a));
        const souAtacanteAqui = pendentes.some(p => p.id === pedido.id);
        const faltam = pedido.alvos.filter(a => (!pedido.escolhas[a] || contraAtacou(a)) && !respondidas[`${pedido.id}|${a}`]);
        // Minhas escolhas: eu mesmo e, sendo o Mestre, os NPCs.
        const minhas = faltam.filter(a => mesmoNome(a, meuNome) || (isMestre && ehNpc((personagens || {})[a])));
        const dosOutros = faltam.filter(a => !minhas.includes(a));
        const acompanho = (isMestre || souAtacanteAqui) && dosOutros.length > 0;
        const comNervos = temDesvioNervoso(pedido, faltam);
        if (minhas.length === 0 && !acompanho && !comNervos && !(souAtacanteAqui || (isMestre && faltam.length === 0))) return null;
        if (faltam.length === 0 && !isMestre && !souAtacanteAqui && !comNervos) return null;
        return (
            <div key={pedido.id} className="defesa-escolha-cartao">
                {minhas.map((alvo) => {
                    const souEu = mesmoNome(alvo, meuNome);
                    if (contraAtacou(alvo)) {
                        return (
                            <ContraAtaqueEmCurso key={alvo} situacao={situacaoDoContra(feed, pedido, alvo)} alvo={nomeNaTela(alvo)} souEu={souEu} atacante={nomeNaTela(pedido.atacante)}>
                                <Opcoes alvo={alvo} elementoDoGolpe={pedido.elemento} aoEscolher={(e, el) => escolher(pedido, alvo, e, !souEu, el)} />
                            </ContraAtaqueEmCurso>
                        );
                    }
                    const contra = opcaoDeContraAtaque(pedido, alvo, { visivel });
                    const opcao = opcaoDeRedirecionar(pedido, alvo, { visivel });
                    return (<div key={alvo}>
                        <div className="defesa-escolha-titulo">{nomeNaTela(pedido.atacante)} atacou {mesmoNome(alvo, meuNome) ? 'você' : nomeNaTela(alvo)}. Como {mesmoNome(alvo, meuNome) ? 'você se defende' : 'se defende'}?</div>
                        <Opcoes alvo={alvo} elementoDoGolpe={pedido.elemento} aoEscolher={(e, el) => escolher(pedido, alvo, e, !mesmoNome(alvo, meuNome), el)} />
                        {contra && <ContraAtacar opcao={contra} aoContraAtacar={() => contraAtacar(pedido, alvo)} />}
                        {opcao && <Redirecionar opcao={opcao} alvo={alvo} aoRedirecionar={(para) => redirecionar(pedido, alvo, para)} />}
                    </div>);
                })}
                {acompanho && dosOutros.map((alvo) => {
                    // Com o contra-ataque já rolado, ninguém troca a escolha dele: falta só o resultado.
                    const podeResolver = isMestre && !['rolado', 'acertou'].includes(situacaoDoContra(feed, pedido, alvo));
                    return (<div key={alvo}>
                        <div className="defesa-escolha-linha">
                            <span>⏳ Ataque de {nomeNaTela(pedido.atacante)}: aguardando {contraAtacou(alvo) ? 'o contra-ataque' : 'a defesa'} de <strong>{nomeNaTela(alvo)}</strong></span>
                            {podeResolver && <button type="button" className="btn-neon btn-small" onClick={() => setResolvendoPor(resolvendoPor === `${pedido.id}|${alvo}` ? '' : `${pedido.id}|${alvo}`)}>Resolver por {alvo}</button>}
                        </div>
                        {podeResolver && resolvendoPor === `${pedido.id}|${alvo}` && <Opcoes alvo={alvo} elementoDoGolpe={pedido.elemento} aoEscolher={(e, el) => escolher(pedido, alvo, e, true, el)} />}
                    </div>);
                })}
                {comNervos && <DesvioNervoso pedido={pedido} faltam={faltam} visivel={visivel} />}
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
