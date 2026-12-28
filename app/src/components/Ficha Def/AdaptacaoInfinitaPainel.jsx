import React, { useCallback, useState } from 'react';
import {
    REGRAS_ADAPTACAO_INFINITA, TABELA_ADAPTACAO_INFINITA, BONUS_ACERTO_POR_TURNO, BONUS_CA_POR_TURNO, ESTADOS_PARA_RESISTIR, ESTADOS_PARA_IMUNIDADE,
    TURNOS_DANO_CONTINUO, LIMITE_DIFICULDADE_ANALISE, regraLigada, algumaRegraLigada, definirRegra, resumoDaAdaptacaoInfinita,
    analiseDaLuta, comecarAnalise, gastarAcaoNaAnalise, cancelarAnalise, zerarAdaptacaoInfinita,
} from '../../core/adaptacaoInfinita';
import { nomeDoEstado } from '../../core/condicoes';
import { alternarAcao, getAcoesExibicao, getCreditoAcaoSegurada } from '../../core/acoes';
import { enviarParaFeed } from '../../services/firebase-sync';
import { estaNaLuta } from '../../core/golpesNaLuta';

const ROTULO_ESTADO = { imune: 'Imune', resistente: 'Resistente (50%)', contando: 'contando' };

// ♾️ Regras da Adaptação Infinita (core/adaptacaoInfinita.js). O Mestre/Co-Mestre liga cada uma; o jogador vê só as ligadas e o que a luta já rendeu.
export default function AdaptacaoInfinitaPainel({ ficha, updateFicha, salvar, isMestre, nome }) {
    const [dificuldade, setDificuldade] = useState('');
    const mexer = useCallback((fn) => { updateFicha((f) => { fn(f); }); salvar(); }, [updateFicha, salvar]);
    if (!isMestre && !algumaRegraLigada(ficha)) return null;
    const naLuta = estaNaLuta(ficha);
    const resumo = resumoDaAdaptacaoInfinita(ficha, nomeDoEstado);
    const analise = analiseDaLuta(ficha);
    const acoes = getAcoesExibicao(ficha);
    const temAcao = (acoes && acoes.padrao ? acoes.padrao.atual : 0) + getCreditoAcaoSegurada(ficha) > 0;
    const regras = REGRAS_ADAPTACAO_INFINITA.filter(r => isMestre || regraLigada(ficha, r.id));
    const quem = nome || 'Alguém';

    const comecar = () => {
        const d = Math.floor(Number(dificuldade));
        if (!(d >= 1)) return;
        mexer(f => { comecarAnalise(f, d); });
        setDificuldade('');
    };
    const gastar = () => {
        let r = null;
        mexer((f) => { alternarAcao(f, 'padrao', true); r = gastarAcaoNaAnalise(f); });
        if (r && r.concluida) enviarParaFeed({ tipo: 'sistema', nome: quem, texto: `🔎 ${quem} terminou de analisar a luta (${r.dificuldade} ${r.dificuldade === 1 ? 'Ação' : 'Ações'}): o Mestre revela o melhor meio de lutar e de vencer.` });
    };

    return (
        <section className="adaptacao-infinita" aria-label="Regras da Adaptação Infinita">
            <div className="adaptacao-tipo-topo">
                <strong>♾️ Regras da Adaptação Infinita</strong>
                {isMestre && algumaRegraLigada(ficha) && <button type="button" className="btn-neon btn-small" onClick={() => mexer(f => { zerarAdaptacaoInfinita(f); })}>Zerar a luta</button>}
            </div>
            <p className="adaptacao-estado">{isMestre ? 'Ligue as regras que esta Adaptação tem. Tudo vale só na luta e zera quando ela acaba.' : 'O que a sua Adaptação faz nesta luta. Zera quando a luta acaba.'}</p>

            <ul className="adaptacao-infinita-regras">
                {regras.map(r => {
                    const ligada = regraLigada(ficha, r.id);
                    return (
                        <li key={r.id} className={`adaptacao-infinita-regra${ligada ? ' ligada' : ''}`}>
                            {isMestre ? (
                                <label className="adaptacao-interruptor">
                                    <input type="checkbox" checked={ligada} onChange={e => mexer(f => { definirRegra(f, r.id, e.target.checked); })} />
                                    <span>{r.icone} {r.rotulo}</span>
                                </label>
                            ) : <strong className="adaptacao-infinita-nome">{r.icone} {r.rotulo}</strong>}
                            <span className="classif-dica">{r.dica}</span>
                        </li>
                    );
                })}
            </ul>

            {regraLigada(ficha, 'resistencia') && (
                <details className="grim-explicacao adaptacao-infinita-tabela">
                    <summary>Golpes para ficar Resistente e Imune</summary>
                    <ul className="adaptacao-tipo-lista">
                        {TABELA_ADAPTACAO_INFINITA.map(l => <li key={l.id}>{l.rotulo}: {l.resiste} para Resistência{l.imune ? `, ${l.imune} para Imunidade` : ' (sem Imunidade)'}</li>)}
                        <li>Condições: {ESTADOS_PARA_RESISTIR} vezes para vantagem ao resistir, {ESTADOS_PARA_IMUNIDADE} para Imunidade</li>
                    </ul>
                </details>
            )}

            {(regraLigada(ficha, 'acerto') || regraLigada(ficha, 'ca')) && (
                <p className="adaptacao-estado" role="status">
                    {regraLigada(ficha, 'acerto') && <>🎯 Acerto <strong>+{BONUS_ACERTO_POR_TURNO * resumo.turnos}</strong> ({resumo.turnos} {resumo.turnos === 1 ? 'turno' : 'turnos'}) </>}
                    {regraLigada(ficha, 'ca') && <>🧱 Resistência <strong>+{BONUS_CA_POR_TURNO * resumo.atingido}</strong> ({resumo.atingido} {resumo.atingido === 1 ? 'turno atingido' : 'turnos atingido'})</>}
                </p>
            )}

            {(regraLigada(ficha, 'resistencia') || regraLigada(ficha, 'queda')) && (
                resumo.elementos.length === 0 && resumo.estados.length === 0
                    ? <p className="adaptacao-estado">Nenhum golpe contado nesta luta ainda.</p>
                    : (
                        <ul className="adaptacao-tipo-lista adaptacao-infinita-lista">
                            {resumo.elementos.map(e => (
                                <li key={e.chave} className={`adaptacao-infinita-${e.estado}`}>
                                    {e.rotulo}: <strong>{ROTULO_ESTADO[e.estado]}</strong> ({e.golpes} {e.golpes === 1 ? 'golpe' : 'golpes'}{e.faltam ? `, faltam ${e.faltam}` : ''}{!e.linha && e.estado !== 'imune' ? ', sem Resistência por golpes' : ''})
                                </li>
                            ))}
                            {regraLigada(ficha, 'resistencia') && resumo.estados.map(e => (
                                <li key={`estado-${e.id}`}>{e.rotulo}: <strong>{e.vezes >= ESTADOS_PARA_IMUNIDADE ? 'Imune' : e.vezes >= ESTADOS_PARA_RESISTIR ? 'vantagem para resistir' : 'contando'}</strong> ({e.vezes} {e.vezes === 1 ? 'vez' : 'vezes'})</li>
                            ))}
                        </ul>
                    )
            )}
            {regraLigada(ficha, 'queda') && (
                <p className="adaptacao-estado" role="status">{resumo.caido
                    ? '💀 Caiu a 0 de Vida: imune a tudo que já usaram nesta luta.'
                    : resumo.imunesQueda.length > 0 || resumo.elementos.some(e => e.estado === 'imune') ? '💀 Já caiu nesta luta: segue imune ao que usaram até ali.' : '💀 Ao cair a 0 de Vida, fica imune a tudo que já usaram.'}</p>
            )}
            {regraLigada(ficha, 'continuo') && (
                <p className="adaptacao-estado" role="status">⏳ Dano contínuo sai depois de {TURNOS_DANO_CONTINUO} turnos seus.{resumo.imunesDot.length > 0 ? ` Imune a: ${resumo.imunesDot.map(nomeDoEstado).join(', ')}.` : ''}</p>
            )}

            {regraLigada(ficha, 'analise') && (
                <div className="adaptacao-infinita-analise">
                    <strong>🔎 Analisar a luta</strong>
                    {!naLuta && !analise ? (
                        <p className="adaptacao-estado">A análise começa quando você entra na luta (com iniciativa).</p>
                    ) : !analise ? (
                        <div className="adaptacao-infinita-analise-form">
                            <label className="adaptacao-origem-campo">
                                <span>Dificuldade (quantas Ações o Mestre pediu)</span>
                                <input className="input-neon" type="number" min="1" max={LIMITE_DIFICULDADE_ANALISE} value={dificuldade} onChange={e => setDificuldade(e.target.value)} />
                            </label>
                            <button type="button" className="singular-botao" onClick={comecar} disabled={!(Math.floor(Number(dificuldade)) >= 1)}>Começar</button>
                        </div>
                    ) : analise.concluida ? (
                        <p className="adaptacao-estado" role="status">Análise concluída ({analise.dificuldade} {analise.dificuldade === 1 ? 'Ação' : 'Ações'}): o Mestre revela o melhor meio de vencer. <button type="button" className="singular-botao singular-botao--fraco" onClick={() => mexer(f => { cancelarAnalise(f); })}>Nova análise</button></p>
                    ) : (
                        <div className="adaptacao-infinita-analise-form">
                            <span role="status">{analise.gastas} de {analise.dificuldade} {analise.dificuldade === 1 ? 'Ação' : 'Ações'}</span>
                            <button type="button" className="singular-botao" onClick={gastar} disabled={!temAcao} title={temAcao ? undefined : 'Sem Ação sobrando neste turno: continue no próximo.'}>Gastar 1 Ação</button>
                            <button type="button" className="singular-botao singular-botao--fraco" onClick={() => mexer(f => { cancelarAnalise(f); })}>Cancelar</button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
