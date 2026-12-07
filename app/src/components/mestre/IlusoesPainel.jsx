import React, { useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import { getPoderParaDisputa } from '../../core/disputaPoder';
import {
    ehGenjutsu, normalizarGenjutsu, getDeteccoesIlusao, criarIlusao, normalizarMapaIlusoes, ilusaoMantida, ilusaoAcabou, descreverSentidos,
    resolverTeste, resolverDesconfianca, revelarAlvo, quebrarAlvo, quebrarTodos, chanceManterAoLevarDano, maestriaDa,
    ESTADO_PENDENTE, ESTADO_OCULTA, ESTADO_DETECTADA, ESTADO_QUEBRADA, ESTADO_RESISTIU, LIMITE_ALVOS_ILUSAO
} from '../../core/ilusoes';
import { adicionarIlusao, atualizarIlusao, removerIlusao } from '../../services/ilusoes';

const ROTULO_ESTADO = {
    [ESTADO_PENDENTE]: '⏳ Sabe da tentativa (falta o teste)',
    [ESTADO_OCULTA]: '🙈 Enganado, sem saber',
    [ESTADO_DETECTADA]: '⚠️ Percebeu que há algo errado',
    [ESTADO_QUEBRADA]: '✅ Livre da ilusão',
    [ESTADO_RESISTIU]: '🛡️ Resistiu'
};
const ROTULO_VIA = { instinto: 'por um recurso de detecção', dano: 'ao levar Dano', percepcao: 'no teste de Percepção', mestre: 'por decisão do Mestre' };

// 🌀 Ilusões (Genjutsu) — só o Mestre: aplicar um Genjutsu e acompanhar quem está enganado, quem percebeu e quem se livrou.
export default function IlusoesPainel() {
    const isMestre = useStore(s => s.isMestre);
    const personagens = useStore(s => s.personagens);
    const cenario = useStore(s => s.cenario);
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [usuario, setUsuario] = useState('');
    const [poderId, setPoderId] = useState('');
    const [escolhidos, setEscolhidos] = useState({}); // nome -> { ciente }

    const nomes = useMemo(() => Object.keys(personagens || {}).sort((a, b) => a.localeCompare(b, 'pt-BR')), [personagens]);
    const fichaUsuario = (personagens || {})[usuario] || null;
    const genjutsus = useMemo(() => ((fichaUsuario && fichaUsuario.poderes) || []).filter(p => p && ehGenjutsu(p)), [fichaUsuario]);
    const poder = genjutsus.find(p => String(p.id) === String(poderId)) || null;
    const ilusoes = useMemo(() => Object.values(normalizarMapaIlusoes(cenario && cenario.ilusoes)).sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0)), [cenario]);

    if (!isMestre) return null;

    const alternarAlvo = (nome) => setEscolhidos((e) => { const n = { ...e }; if (n[nome]) delete n[nome]; else if (Object.keys(n).length < LIMITE_ALVOS_ILUSAO) n[nome] = { ciente: false }; return n; });
    const marcarCiente = (nome, ciente) => setEscolhidos(e => (e[nome] ? { ...e, [nome]: { ciente } } : e));

    const aplicar = async () => {
        if (!fichaUsuario || !poder) { adicionarAviso?.('Escolha quem usa e qual Genjutsu.', 'alerta'); return; }
        const alvos = Object.keys(escolhidos).filter(n => n !== usuario).map(nome => ({
            nome, ciente: escolhidos[nome].ciente, poder: getPoderParaDisputa((personagens || {})[nome], divisorPoderMesa), deteccoes: getDeteccoesIlusao((personagens || {})[nome])
        }));
        const il = criarIlusao({ usuario, poder, poderUsuario: getPoderParaDisputa(fichaUsuario, divisorPoderMesa), alvos });
        if (!il) { adicionarAviso?.('Escolha ao menos um alvo (que não seja quem usa).', 'alerta'); return; }
        const ok = await adicionarIlusao(il);
        if (ok === false) { adicionarAviso?.('Não foi possível gravar a ilusão (limite de ilusões ou servidor).', 'alerta'); return; }
        setEscolhidos({});
        adicionarAviso?.(`Genjutsu aplicado em ${il.alvos.length} alvo(s). Só você vê isto.`, 'info');
    };

    const mudar = (il, fn) => atualizarIlusao(il.id, fn);
    const usuarioLevouDano = (il) => {
        const chance = chanceManterAoLevarDano(il.rank, il.maestria);
        const rolou = Math.floor(Math.random() * 100) + 1;
        if (rolou <= chance) { adicionarAviso?.(`${il.usuario} manteve o Genjutsu (rolou ${rolou}, precisava de ${chance} ou menos).`, 'info'); return; }
        adicionarAviso?.(`${il.usuario} perdeu o Genjutsu (rolou ${rolou}, precisava de ${chance} ou menos).`, 'alerta');
        mudar(il, quebrarTodos);
    };

    return (
        <details className="glass-panel ativo ilusoes-painel">
            <summary>🌀 Ilusões (Genjutsu){ilusoes.length > 0 ? ` (${ilusoes.length})` : ''}</summary>
            <p className="ilusoes-nota">Só o Mestre vê esta lista. O alvo só é avisado quando percebe a ilusão (recurso de detecção, Dano ou teste de Percepção) e nunca vê os detalhes. A ilusão dura enquanto o usuário mantém o Poder ligado.</p>

            <div className="ilusoes-aplicar">
                <select className="input-neon" aria-label="Quem usa o Genjutsu" value={usuario} onChange={e => { setUsuario(e.target.value); setPoderId(''); }}>
                    <option value="">Quem usa…</option>
                    {nomes.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
                <select className="input-neon" aria-label="Qual Genjutsu" value={poderId} onChange={e => setPoderId(e.target.value)} disabled={!usuario}>
                    <option value="">{usuario && genjutsus.length === 0 ? 'Sem Genjutsu na ficha' : 'Qual Genjutsu…'}</option>
                    {genjutsus.map(p => <option key={p.id} value={p.id}>{p.nome} (Rank {normalizarGenjutsu(p.genjutsu).rank}{p.ativa === true ? '' : ', desligado'})</option>)}
                </select>
                <div className="ilusoes-alvos" role="group" aria-label="Alvos do Genjutsu">
                    {nomes.filter(n => n !== usuario).map(n => (
                        <span key={n} className="ilusoes-alvo-escolha">
                            <label><input type="checkbox" checked={!!escolhidos[n]} onChange={() => alternarAlvo(n)} /> {n}</label>
                            {escolhidos[n] && <label className="ilusoes-ciente"><input type="checkbox" checked={escolhidos[n].ciente} onChange={e => marcarCiente(n, e.target.checked)} /> sabe da tentativa</label>}
                        </span>
                    ))}
                </div>
                <button type="button" className="btn-neon" onClick={aplicar} disabled={!poder || Object.keys(escolhidos).length === 0}>🌀 Aplicar Genjutsu</button>
                {poder && poder.ativa !== true && <p className="ilusoes-nota">Este Poder está desligado: a ilusão aparece como encerrada até ele ser ligado.</p>}
            </div>

            {ilusoes.map((il) => {
                const mantida = ilusaoMantida(il, (personagens || {})[il.usuario]);
                const acabou = ilusaoAcabou(il);
                return (
                    <div key={il.id} className="ilusoes-item">
                        <div className="ilusoes-cabeca">
                            <strong>🌀 {il.poderNome}</strong> · de {il.usuario} · Rank {il.rank} · Maestria {maestriaDa(il)}% · {descreverSentidos(il.sentidos)}
                            <span className={`ilusoes-selo${mantida ? '' : ' ilusoes-selo--fim'}`}>{acabou ? 'terminou' : (mantida ? 'mantida' : 'Poder desligado: encerrada')}</span>
                        </div>
                        {il.alvos.map((a) => (
                            <div key={a.nome} className="ilusoes-alvo">
                                <span className="ilusoes-alvo-nome">{a.nome}</span>
                                <span className="ilusoes-alvo-estado">{ROTULO_ESTADO[a.estado]}{a.via ? ` (${ROTULO_VIA[a.via] || a.via})` : ''}</span>
                                {a.estado === ESTADO_PENDENTE && (
                                    <span className="ilusoes-acoes">
                                        <span>Teste de Sabedoria, CD {a.cd}:</span>
                                        <button type="button" className="btn-neon" onClick={() => mudar(il, x => resolverTeste(x, a.nome, true))}>Passou</button>
                                        <button type="button" className="btn-neon btn-red" onClick={() => mudar(il, x => resolverTeste(x, a.nome, false))}>Falhou</button>
                                    </span>
                                )}
                                {a.estado === ESTADO_OCULTA && (
                                    <span className="ilusoes-acoes">
                                        <span>Se desconfiar, Percepção (Sabedoria) CD {a.cd}:</span>
                                        <button type="button" className="btn-neon" onClick={() => mudar(il, x => resolverDesconfianca(x, a.nome, true))}>Percebeu</button>
                                        <button type="button" className="btn-neon" onClick={() => mudar(il, x => revelarAlvo(x, a.nome))}>Revelar</button>
                                    </span>
                                )}
                                {(a.estado === ESTADO_OCULTA || a.estado === ESTADO_DETECTADA || a.estado === ESTADO_PENDENTE) && (
                                    <button type="button" className="btn-neon btn-red" aria-label={`Quebrar a ilusão de ${a.nome}`} onClick={() => mudar(il, x => quebrarAlvo(x, a.nome))}>Quebrar</button>
                                )}
                                {a.notaAposDano && a.estado === ESTADO_OCULTA && <span className="ilusoes-dica">percebe ao levar Dano</span>}
                            </div>
                        ))}
                        <div className="ilusoes-rodape">
                            <button type="button" className="btn-neon" onClick={() => usuarioLevouDano(il)}>Usuário levou Dano ({chanceManterAoLevarDano(il.rank, il.maestria)}% de manter)</button>
                            <button type="button" className="btn-neon btn-red" onClick={() => removerIlusao(il.id)}>{acabou ? 'Limpar' : 'Encerrar tudo'}</button>
                        </div>
                    </div>
                );
            })}
        </details>
    );
}
