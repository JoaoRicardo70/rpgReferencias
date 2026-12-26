// 🧠 Sistema Nervoso na tela: os comandos de quem tem a Forma, o que o ligado pode fazer e, para o Mestre, contar a próxima ação do alvo.
// Regras em core/sistemaNervoso.js; o Golpe Desviado aparece no próprio golpe (DesvioNervoso.jsx).
import React, { useState } from 'react';
import useStore from '../../stores/useStore';
import { ligacoesDaFicha } from '../../core/nervos';
import { COMANDOS, LIMITE_INTENCAO, ligacoesDoDono, sistemaNervosoDe, temInstintoParaRomper } from '../../core/sistemaNervoso';
import { DIRECOES_DO_AGARRAO } from '../../core/agarrao';
import { estaNaLuta } from '../../core/golpesNaLuta';
import { ehAliado } from '../../core/lados';
import { ehNpc } from '../../core/tipoPersonagem';
import { comandarNervo, contarIntencao, expulsarNervo, motivoDoComandoAgora, oferecerNervo, responderConvite, soltarNervos } from '../../services/sistemaNervoso';
import useNomeVisivel from '../shared/useNomeVisivel';

const DIRECOES = DIRECOES_DO_AGARRAO.filter(d => d.v);
const meuPersonagem = (nome, ficha, { meuNome, isMestre }) => nome === meuNome || (isMestre && ehNpc(ficha));

// Quem este aparelho conduz: os que têm a Forma na luta e os que foram ligados.
function separar(fichas, quem) {
    const meus = Object.entries(fichas).filter(([n, f]) => f && meuPersonagem(n, f, quem));
    const donos = meus.filter(([, f]) => f.combate?.sistemaNervoso && estaNaLuta(f)).map(([n]) => n);
    // O Mestre também conta a próxima ação dos ligados que são de jogadores.
    const ligados = (quem.isMestre ? Object.entries(fichas) : meus).flatMap(([alvo, f]) => (f?.combate?.nervos ? ligacoesDaFicha(f).filter(l => l.n > 0 || l.convite).map(l => ({ ...l, alvo, ficha: f, meu: meuPersonagem(alvo, f, quem) })) : []));
    return { donos, ligados };
}
export function contarNervos(fichas, quem) {
    const { donos, ligados } = separar(fichas, quem);
    return donos.length + ligados.length;
}

function Inimigo({ dono, l }) {
    const { nome: nomeNaTela } = useNomeVisivel({ [l.alvo]: l.ficha });
    const [direcao, setDirecao] = useState('n');
    const [aviso, setAviso] = useState('');
    const comandos = COMANDOS.filter(c => !c.noGolpe && c.grau <= l.n && (!c.soInstinto || temInstintoParaRomper(l.ficha)));
    return (
        <div className="nervos-alvo">
            <span><strong>{nomeNaTela(l.alvo)}</strong> <span role="img" aria-label={`${l.n} de 3 Nervos`}>{'●'.repeat(l.n)}{'○'.repeat(3 - l.n)}</span></span>
            {l.intencao && <span className="nervos-intencao">👁️ Vai: {l.intencao.texto}</span>}
            <div className="tentativa-botoes">
                {comandos.map((c) => {
                    const motivo = motivoDoComandoAgora(dono, l.alvo, c);
                    return <button key={c.id} type="button" className="btn-neon" disabled={!!motivo} title={motivo || c.texto} onClick={() => setAviso(comandarNervo(dono, l.alvo, c.id, { direcao }))}>{c.icone} {c.nome}</button>;
                })}
                <button type="button" className="btn-neon btn-red" title="Desfaz a ligação, sem custo" onClick={() => soltarNervos(dono, l.alvo)}>Soltar</button>
            </div>
            {l.n >= 3 && (
                <label>Direção do Passo Forçado
                    <select className="input-neon" value={direcao} onChange={e => setDirecao(e.target.value)}>{DIRECOES.map(d => <option key={d.id} value={d.id}>{d.rotulo}</option>)}</select>
                </label>
            )}
            {aviso && <span role="status">{aviso}</span>}
        </div>
    );
}

function Dono({ dono, fichas }) {
    const { nome: nomeNaTela, escondido } = useNomeVisivel(fichas);
    const cenario = useStore(s => s.cenario);
    const [aliado, setAliado] = useState('');
    const [aviso, setAviso] = useState('');
    const ficha = fichas[dono];
    const ligacoes = ligacoesDoDono(fichas, dono);
    const inimigos = ligacoes.filter(l => l.n > 0 && !l.aliado);
    const aliados = ligacoes.filter(l => l.aliado && (l.n > 0 || l.convite));
    const podem = Object.keys(fichas).filter(n => n !== dono && fichas[n] && !escondido(n) && estaNaLuta(fichas[n]) && !ligacoes.some(l => l.alvo === n && (l.n > 0 || l.convite)) && ehAliado(cenario, ficha, fichas[n]));
    const escolhido = podem.includes(aliado) ? aliado : podem[0] || '';
    return (
        <div className="agarrao-cartao" role="region" aria-label={`Sistema Nervoso de ${nomeNaTela(dono)}`}>
            <span>🧠 <strong>Sistema Nervoso</strong> de {nomeNaTela(dono)} (até {sistemaNervosoDe(ficha)?.teto || 0} por inimigo)</span>
            {inimigos.length === 0 && <small>Com o combate iniciado, acerte um golpe de Raio para criar o primeiro Nervo.</small>}
            {inimigos.map(l => <Inimigo key={l.alvo} dono={dono} l={l} />)}
            {aliados.map(l => (
                <div key={l.alvo} className="nervos-alvo">
                    <span>🤝 {nomeNaTela(l.alvo)}{l.convite ? ': esperando aceitar' : ': ligado'}</span>
                    <div className="tentativa-botoes"><button type="button" className="btn-neon btn-red" onClick={() => soltarNervos(dono, l.alvo)}>Soltar</button></div>
                </div>
            ))}
            {podem.length > 0 && (
                <div className="tentativa-botoes">
                    <select className="input-neon" aria-label="Aliado para ligar" value={escolhido} onChange={e => setAliado(e.target.value)}>{podem.map(n => <option key={n} value={n}>{nomeNaTela(n)}</option>)}</select>
                    <button type="button" className="btn-neon" title="O aliado precisa aceitar" onClick={() => setAviso(oferecerNervo(dono, escolhido))}>🤝 Oferecer Nervo</button>
                </div>
            )}
            {aviso && <span role="status">{aviso}</span>}
        </div>
    );
}

function Ligado({ l, isMestre }) {
    const { nome: nomeNaTela } = useNomeVisivel({ [l.alvo]: l.ficha });
    const [texto, setTexto] = useState(null);
    const [aviso, setAviso] = useState('');
    if (!l.meu && (!isMestre || l.aliado || l.convite)) return null;
    if (l.convite) {
        return (
            <div className="agarrao-cartao" role="region" aria-label={`Convite de ${nomeNaTela(l.dono)}`}>
                <span>🧠 {nomeNaTela(l.dono)} quer ligar um Nervo em {nomeNaTela(l.alvo)} para poder tirá-lo do caminho dos golpes.</span>
                <div className="tentativa-botoes">
                    <button type="button" className="btn-neon btn-green" onClick={() => responderConvite(l.alvo, l.dono, true)}>Aceitar</button>
                    <button type="button" className="btn-neon btn-red" onClick={() => responderConvite(l.alvo, l.dono, false)}>Recusar</button>
                </div>
            </div>
        );
    }
    return (
        <div className="agarrao-cartao" role="region" aria-label={`Nervos em ${nomeNaTela(l.alvo)}`}>
            <span>🧠 {l.n} Nervo(s) de <strong>{nomeNaTela(l.dono)}</strong> em <strong>{nomeNaTela(l.alvo)}</strong></span>
            {l.meu && (
                <div className="tentativa-botoes">
                    {l.aliado
                        ? <button type="button" className="btn-neon btn-red" onClick={() => soltarNervos(l.dono, l.alvo)}>Cortar a ligação</button>
                        : <button type="button" className="btn-neon" title="Gasta 1 Ação, sem teste" onClick={() => setAviso(expulsarNervo(l.alvo, l.dono))}>Expulsar 1 Nervo (1 Ação)</button>}
                </div>
            )}
            {isMestre && !l.aliado && (
                <div className="tentativa-botoes">
                    <input type="text" className="input-neon" maxLength={LIMITE_INTENCAO} placeholder="Próxima ação do alvo" aria-label={`Próxima ação de ${l.alvo}, para ${l.dono}`} value={texto ?? (l.intencao?.texto || '')} onChange={e => setTexto(e.target.value)} />
                    <button type="button" className="btn-neon" onClick={() => { contarIntencao(l.alvo, l.dono, texto ?? (l.intencao?.texto || '')); setTexto(null); }}>👁️ Contar a {nomeNaTela(l.dono)}</button>
                </div>
            )}
            {aviso && <span role="status">{aviso}</span>}
        </div>
    );
}

export default function SistemaNervoso({ fichas, meuNome, isMestre }) {
    const { donos, ligados } = separar(fichas, { meuNome, isMestre });
    return (
        <>
            {donos.map(d => <Dono key={d} dono={d} fichas={fichas} />)}
            {ligados.map(l => <Ligado key={`${l.dono}>${l.alvo}`} l={l} isMestre={isMestre} />)}
        </>
    );
}
