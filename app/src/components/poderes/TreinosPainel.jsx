import React, { useEffect, useMemo, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo, useSalvarImediatoAtivo } from '../Ficha Def/FichaAlvoContext';
import { concederPrestigioEmLote } from '../../services/prestigioMestre';
import {
    LIMITE_DESBLOQUEIOS, LIMITE_NOME_TREINO, LIMITE_NOTA_TREINO, MAX_ITENS_TREINO, adicionarDesbloqueio, alternarDesbloqueio, apagarTreino, avancarTreino,
    criarTreino, itensParaTreinar, listaDeTreinos, marcarPrestigioDado, progressoDoTreino, removerDesbloqueio, temSincronia, treinoConcluido,
} from '../../core/treino';

const fmt = (v) => (Number(v) || 0).toLocaleString('pt-BR');
const dia = (ts) => (ts ? new Date(ts).toLocaleDateString('pt-BR') : '');

function NovoTreino({ ficha, mudar, aoFechar }) {
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [ids, setIds] = useState([]);
    const [nome, setNome] = useState('');
    const [meta, setMeta] = useState('30');
    const [maestriaFinal, setMaestriaFinal] = useState('100');
    const [prestigio, setPrestigio] = useState('');
    const itens = useMemo(() => itensParaTreinar(ficha), [ficha]);
    const criar = () => {
        let r = { ok: false, motivo: 'Não foi possível gravar: o personagem aberto não existe mais.' };
        mudar((f) => { r = criarTreino(f, { nome, ids, meta, maestriaFinal, prestigio }); });
        if (!r.ok) { adicionarAviso?.(r.motivo, 'alerta'); return; }
        aoFechar();
    };
    return (
        <div className="hab-form">
            <div className="hab-form-largo fusao-itens" role="group" aria-label="O que está sendo treinado">
                {itens.map((p) => {
                    const id = String(p.id);
                    const marcado = ids.includes(id);
                    return (
                        <label key={id} className={`fusao-item${marcado ? ' marcado' : ''}`}>
                            <input type="checkbox" checked={marcado} disabled={!marcado && ids.length >= MAX_ITENS_TREINO} onChange={() => setIds(a => (marcado ? a.filter(x => x !== id) : [...a, id]))} />
                            {p.nome || 'Sem nome'} ({fmt(p.maestria)}%)
                        </label>
                    );
                })}
            </div>
            <label>Nome <input className="input-neon" type="text" maxLength={LIMITE_NOME_TREINO} value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex: Manter as duas Formas" /></label>
            <label>Duração (dias da história) <input className="input-neon hab-form-curto" type="number" min="1" value={meta} onChange={e => setMeta(e.target.value)} /></label>
            <label>Maestria ao terminar (%) <input className="input-neon hab-form-curto" type="number" min="0" max="100" value={maestriaFinal} onChange={e => setMaestriaFinal(e.target.value)} /></label>
            <label>Pontos de Prestígio no fim <input className="input-neon hab-form-curto" type="number" min="0" value={prestigio} onChange={e => setPrestigio(e.target.value)} placeholder="0" /></label>
            <div className="hab-form-largo hab-acoes">
                <button type="button" className="btn-neon btn-green" disabled={ids.length === 0} onClick={criar}>Começar treino</button>
                <button type="button" className="btn-neon" onClick={aoFechar}>Cancelar</button>
            </div>
        </div>
    );
}

function ControlesDoMestre({ t, nomeFicha, mudar, sincronia }) {
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const salvarJa = useSalvarImediatoAtivo();
    const naTela = useRef(true);
    useEffect(() => { naTela.current = true; return () => { naTela.current = false; }; }, []);
    const [dias, setDias] = useState('');
    const [nota, setNota] = useState('');
    const [desbloqueio, setDesbloqueio] = useState('');
    const valor = Number(String(dias).replace(',', '.')) || 0;

    const avancar = (sinal) => {
        let r = null;
        mudar((f) => { r = avancarTreino(f, t.id, sinal * valor, { nota }); });
        if (!r) return;
        setDias(''); setNota('');
        if (r.concluiu) adicionarAviso?.(`🏋️ "${t.nome}" concluído!`, 'info');
    };
    // Marca e grava ANTES de dar: recolher o painel, clicar de novo ou recarregar a página não dá duas vezes. Se falhar, desmarca.
    const darPrestigio = async () => {
        if (!window.confirm(`Dar ${fmt(t.prestigio)} Ponto(s) de Prestígio para ${nomeFicha} pelo treino "${t.nome}"?`)) return;
        let marcou = false;
        mudar((f) => { marcou = marcarPrestigioDado(f, t.id); });
        if (!marcou) return;
        Promise.resolve(salvarJa()).catch(() => {});
        let feitos = [];
        try { ({ feitos } = await concederPrestigioEmLote([nomeFicha], t.prestigio, { motivo: 'treino', detalhe: t.nome })); } catch (e) { feitos = []; }
        if (feitos.length > 0) { adicionarAviso?.(`🎖️ +${fmt(t.prestigio)} Prestígio para ${nomeFicha}.`, 'info'); return; }
        // Painel fechado durante a espera: a ficha pode não estar mais sendo acompanhada, então não grava nela.
        if (naTela.current) mudar((f) => { marcarPrestigioDado(f, t.id, false); });
        adicionarAviso?.(`Não foi possível gravar o Prestígio de ${nomeFicha}.${naTela.current ? '' : ' Dê pelo Painel do Mestre.'}`, 'alerta');
    };
    const adicionar = () => { mudar((f) => { adicionarDesbloqueio(f, t.id, desbloqueio); }); setDesbloqueio(''); };
    const apagar = () => {
        if (window.confirm(`Apagar o treino "${t.nome}"?\n\nA Maestria ganha fica${sincronia ? ', mas a Sincronia se perde' : ''}.`)) mudar((f) => { apagarTreino(f, t.id); });
    };
    return (
        <>
            <div className="hab-form">
                <label>Dias que passaram <input className="input-neon hab-form-curto" type="number" min="0" value={dias} onChange={e => setDias(e.target.value)} /></label>
                <label>Anotação (o jogador vê) <input className="input-neon" type="text" maxLength={LIMITE_NOTA_TREINO} value={nota} onChange={e => setNota(e.target.value)} placeholder="opcional" /></label>
                <span className="hab-acoes">
                    <button type="button" className="btn-neon btn-green" disabled={!(valor > 0) || treinoConcluido(t)} onClick={() => avancar(1)}>Avançar</button>
                    <button type="button" className="btn-neon" disabled={!(valor > 0) || t.feito <= 0} onClick={() => avancar(-1)} title="Corrige dias lançados a mais">Voltar</button>
                </span>
            </div>
            <div className="hab-form">
                <label>Desbloqueio (o jogador só vê depois de liberado) <input className="input-neon" type="text" maxLength={LIMITE_NOTA_TREINO} value={desbloqueio} onChange={e => setDesbloqueio(e.target.value)} placeholder="Ex: Fusão Perfeita" /></label>
                <span className="hab-acoes">
                    <button type="button" className="btn-neon" disabled={!desbloqueio.trim() || t.desbloqueios.length >= LIMITE_DESBLOQUEIOS} onClick={adicionar}>Adicionar</button>
                    {t.prestigio > 0 && <button type="button" className="btn-neon btn-gold" disabled={t.prestigioDado || !treinoConcluido(t)} onClick={darPrestigio}>{t.prestigioDado ? '🎖️ Prestígio já dado' : `🎖️ Dar ${fmt(t.prestigio)} de Prestígio`}</button>}
                    <button type="button" className="btn-neon btn-red" onClick={apagar}>Apagar</button>
                </span>
            </div>
        </>
    );
}

function CartaoTreino({ t, ficha, isMestre, nomeFicha, mudar }) {
    const pct = progressoDoTreino(t);
    const sincronia = temSincronia(t, ficha);
    const poderDe = (id) => (ficha.poderes || []).find(p => p && String(p.id) === id);
    const desbloqueios = isMestre ? t.desbloqueios : t.desbloqueios.filter(d => d.liberado);
    return (
        <li className="treino-cartao">
            <div className="treino-topo"><b>{t.nome}</b><span className="hab-selo">{fmt(t.feito)} de {fmt(t.meta)} dias{treinoConcluido(t) ? ' · concluído' : ''}</span></div>
            <div className="treino-barra" role="progressbar" aria-label={`Progresso de ${t.nome}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${pct}%` }} /></div>
            <div className="uso-direto-selos">
                {t.itens.map((i) => { const p = poderDe(i.id); return <span key={i.id} className="hab-selo">🥋 {p ? `${p.nome || i.nome}: ${fmt(p.maestria)}%` : `${i.nome} (saiu da ficha)`}</span>; })}
                {sincronia && <span className="hab-selo" title="Maestria de usar esses itens juntos: com todas as Formas ligadas neste treino, vale a maior entre ela e a média das Maestrias">🔗 Sincronia {pct}%</span>}
                {t.prestigio > 0 && <span className="hab-selo">🎖️ {fmt(t.prestigio)} no fim{t.prestigioDado ? ' (recebido)' : ''}</span>}
            </div>
            {desbloqueios.length > 0 && (
                <ul className="treino-desbloqueios">
                    {desbloqueios.map(d => (
                        <li key={d.id}>
                            {d.liberado ? '🔓' : '🔒'} {d.texto}
                            {isMestre && (
                                <span className="hab-acoes">
                                    <button type="button" className="btn-neon" aria-label={`${d.liberado ? 'Esconder' : 'Liberar'} ${d.texto}`} onClick={() => mudar((f) => { alternarDesbloqueio(f, t.id, d.id); })}>{d.liberado ? 'Esconder' : 'Liberar'}</button>
                                    <button type="button" className="btn-neon" aria-label={`Remover ${d.texto}`} onClick={() => mudar((f) => { removerDesbloqueio(f, t.id, d.id); })}>✕</button>
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
            )}
            {isMestre && <ControlesDoMestre t={t} nomeFicha={nomeFicha} mudar={mudar} sincronia={sincronia} />}
            {t.registros.length > 0 && (
                <details className="treino-registros">
                    <summary>Andamento ({t.registros.length})</summary>
                    <ul>{[...t.registros].reverse().map((r, i) => <li key={`${r.ts}-${i}`}>{dia(r.ts)}: {r.dias > 0 ? '+' : ''}{fmt(r.dias)} dia(s){r.nota ? ` · ${r.nota}` : ''}</li>)}</ul>
                </details>
            )}
        </li>
    );
}

// 🏋️ Treinos do personagem (core/treino.js), no topo do Grimório. O jogador só acompanha; o Mestre cria e avança.
export default function TreinosPainel() {
    const { ficha, updateFicha, nome } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const isMestre = useStore(s => s.isMestre);
    const [aberto, setAberto] = useState(false);
    const [criando, setCriando] = useState(false);
    const treinos = useMemo(() => listaDeTreinos(ficha), [ficha]);
    if (!ficha || (treinos.length === 0 && (!isMestre || itensParaTreinar(ficha).length === 0))) return null;
    const mudar = (fn) => { updateFicha(fn); callSave(); };
    return (
        <div className="fusao-painel">
            <button type="button" className="hab-titulo" aria-expanded={aberto} onClick={() => setAberto(a => !a)}>{aberto ? '▼' : '▶'} 🏋️ Treinos{treinos.length ? ` (${treinos.length})` : ''}</button>
            {aberto && (
                <>
                    {treinos.length > 0 && <ul className="treino-lista">{treinos.map(t => <CartaoTreino key={t.id} t={t} ficha={ficha} isMestre={!!isMestre} nomeFicha={nome} mudar={mudar} />)}</ul>}
                    {isMestre && (criando
                        ? <NovoTreino ficha={ficha} mudar={mudar} aoFechar={() => setCriando(false)} />
                        : <button type="button" className="btn-neon hab-nova" onClick={() => setCriando(true)}>+ Novo treino</button>)}
                </>
            )}
        </div>
    );
}
