import React, { useCallback, useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import { resolverAtorCombate } from '../../core/atorCombate';
import { expansoesAbertas, fichaDentro, normalizarExpansao, sanitizar, TIPOS_EXPANSAO, chaveDaExpansao } from '../../core/expansaoDominio';
import { AJUDAS_DA_TENTATIVA } from '../../core/barreiraExpansao';
import { getPosicaoEntidade } from '../../core/alcance';
import { ehNpc } from '../../core/tipoPersonagem';
import { tentarAtravessar, golpearABarreira, liberarNaExpansao, desfazerExpansao, pedirTentativa, resolverTentativa, apagarTentativa, marcarNoPlano, alterarExpansaoAtiva } from '../../services/expansaoAcoes';

// 🌀 O Mestre leva alguém para o plano da Especial ou tira de lá (marca na ficha + lista `isolados` da Expansão).
async function mudarNoPlano(exp, nome, levar, avisar) {
    const plano = exp.ativa.plano;
    // Primeiro a lista da Expansão (é ela que o app do dono reconcilia); depois a marca na ficha.
    const { ok } = await alterarExpansaoAtiva(exp.dono, exp.poder.id, (ativa) => {
        const lista = new Set(ativa.isolados || []);
        if (levar) lista.add(nome); else lista.delete(nome);
        ativa.isolados = [...lista];
    });
    if (!ok) { avisar?.(`Não foi possível ${levar ? 'levar' : 'tirar'} ${nome} ${levar ? 'para o' : 'do'} plano agora. Tente de novo.`, 'alerta'); return; }
    const marcou = await marcarNoPlano(nome, levar ? { chave: plano, dono: exp.dono, nome: exp.poder.nome || '' } : null, plano);
    if (!marcou && !levar) avisar?.(`A marca de plano de ${nome} não foi apagada; tente "Tirar" de novo.`, 'alerta');
}

// Quem está no plano (todos veem) e, para o Mestre, tirar ou levar alguém.
function PlanoDaExpansao({ exp, todas, isMestre }) {
    const [quem, setQuem] = useState('');
    const avisar = useStore(s => s.adicionarAviso);
    const isolados = exp.ativa.isolados || [];
    const fora = Object.keys(todas).filter(n => !isolados.includes(n) && !(todas[n] && todas[n].totemDe));
    return (
        <div className="expansao-painel-plano">
            <div className="expansao-painel-nota">🌀 No plano: {isolados.join(', ') || 'ninguém'}. Só se alcança quem está no mesmo plano.</div>
            {isMestre && (
                <div className="expansao-painel-acoes">
                    {isolados.filter(n => sanitizar(n) !== sanitizar(exp.dono)).map(n => (
                        <button key={n} type="button" className="btn-neon" onClick={() => mudarNoPlano(exp, n, false, avisar)}>Tirar {n}</button>
                    ))}
                    <select className="input-neon" aria-label="Levar para o plano" value={quem} onChange={e => setQuem(e.target.value)}>
                        <option value="">Levar para o plano…</option>
                        {fora.map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <button type="button" className="btn-neon" disabled={!quem} onClick={() => { mudarNoPlano(exp, quem, true, avisar); setQuem(''); }}>Levar</button>
                </div>
            )}
        </div>
    );
}

const fmt = (v) => Math.round(Number(v) || 0).toLocaleString('pt-BR');
const rotuloTipo = (tipo) => (TIPOS_EXPANSAO.find(t => t.id === tipo) || {}).rotulo || 'Fechada';

// Quão longe da borda (em casas, na grade): 0 = na borda.
function distanciaDaBorda(ativa, pos) {
    const d = Math.max(Math.abs(Number(pos.x) - Number(ativa.x)), Math.abs(Number(pos.y) - Number(ativa.y)));
    return Math.abs(d - Number(ativa.raio));
}

// Ações de quem eu controlo (meu personagem ou o NPC que o Mestre controla) numa Expansão aberta.
function AcoesDoPersonagem({ exp, nome, ficha, cenario }) {
    const [dano, setDano] = useState('');
    const [falhou, setFalhou] = useState(false);
    const [texto, setTexto] = useState('');
    const [enviado, setEnviado] = useState(false);
    const config = normalizarExpansao(exp.poder.expansao);
    const pos = getPosicaoEntidade(ficha, exp.ativa.cenaId);
    if (!pos || sanitizar(nome) === sanitizar(exp.dono)) return null;
    const dentro = fichaDentro(exp.ativa, ficha, cenario);
    const liberado = (exp.ativa.liberados || []).map(sanitizar).includes(sanitizar(nome));
    const sentido = dentro ? 'sair' : 'entrar';
    const barra = !liberado && (config.tipo === 'fechada' || (config.tipo === 'aberta' && dentro));
    const naBorda = distanciaDaBorda(exp.ativa, pos) <= 1;
    const podeGolpear = config.tipo === 'fechada' && !!exp.ativa.barreira && naBorda;
    // Atravessar e golpear só na borda (a uma casa dela): quem está no meio da área anda até lá primeiro.
    if (!naBorda || (!barra && !podeGolpear)) return null;
    const lado = dentro ? 'dentro' : 'fora';

    const atravessar = () => { const r = tentarAtravessar({ nomeMover: nome, exp, sentido }); setFalhou(!r.sucesso); setEnviado(false); };
    const golpear = () => { const n = Math.round(Number(String(dano).replace(',', '.'))); if (!(n > 0)) return; golpearABarreira({ nomeAtacante: nome, exp, lado, dano: n }); setDano(''); };
    const descrever = async () => { if (await pedirTentativa({ nomeMover: nome, exp, sentido, texto })) { setEnviado(true); setTexto(''); } };

    return (
        <div className="expansao-painel-acoes">
            {barra && <button type="button" className="btn-neon" onClick={atravessar}>🚪 Tentar {dentro ? 'sair' : 'entrar'}</button>}
            {podeGolpear && (
                <span className="expansao-painel-golpe">
                    <input className="input-neon" type="number" min="1" aria-label="Dano do golpe na barreira" placeholder="Dano" value={dano} onChange={e => setDano(e.target.value)} />
                    <button type="button" className="btn-neon btn-red" disabled={!(Number(dano) > 0)} onClick={golpear}>💥 Golpear a barreira</button>
                </span>
            )}
            {barra && falhou && !ehNpc(ficha) && !enviado && (
                <div className="expansao-painel-tentativa">
                    <textarea className="input-neon" maxLength={500} aria-label="Como você tenta atravessar" placeholder="Descreva como tenta atravessar: o Mestre decide se dá uma chance melhor." value={texto} onChange={e => setTexto(e.target.value)} />
                    <button type="button" className="btn-neon" disabled={!texto.trim()} onClick={descrever}>✍️ Enviar ao Mestre</button>
                </div>
            )}
            {enviado && <span className="expansao-painel-nota">✍️ Tentativa enviada ao Mestre.</span>}
            {podeGolpear && <span className="expansao-painel-nota">Role o dano na aba Ataque e escreva aqui o resultado.</span>}
        </div>
    );
}

// O que só o Mestre vê de uma Expansão: os lados da barreira, o Totem, quem está liberado e os pedidos.
function DetalhesDoMestre({ exp, todas, tentativas }) {
    const [quem, setQuem] = useState('');
    const [resolvendo, setResolvendo] = useState(() => new Set());
    const b = exp.ativa.barreira;
    const totem = exp.ativa.totem ? todas[sanitizar(exp.ativa.totem)] : null;
    const pedidos = Object.entries(tentativas || {}).filter(([, t]) => t && sanitizar(t.dono) === sanitizar(exp.dono) && String(t.poderId) === String(exp.poder.id));
    const nomes = Object.keys(todas).filter(n => n !== exp.dono && !(todas[n] && todas[n].totemDe));
    return (
        <div className="expansao-painel-mestre">
            {b && (
                <div className="expansao-painel-nota">
                    🧱 Dentro {fmt(b.dentro.atual)}/{fmt(b.dentro.max)} · Fora {fmt(b.fora.atual)}/{fmt(b.fora.max)}{b.invertida ? ' · invertida (segredo)' : ''}
                </div>
            )}
            {exp.ativa.totem && <div className="expansao-painel-nota">🗿 {exp.ativa.totem}: {totem ? 'no Mapa' : 'ainda não apareceu'}</div>}
            <div className="expansao-painel-acoes">
                {!exp.ativa.plano && (<>
                <select className="input-neon" aria-label="Personagem a liberar" value={quem} onChange={e => setQuem(e.target.value)}>
                    <option value="">Liberar alguém…</option>
                    {nomes.map(n => <option key={n} value={n}>{(exp.ativa.liberados || []).includes(n) ? `✓ ${n}` : n}</option>)}
                </select>
                <button type="button" className="btn-neon" disabled={!quem} onClick={() => { liberarNaExpansao(exp, quem, !(exp.ativa.liberados || []).includes(quem)); setQuem(''); }}>
                    {quem && (exp.ativa.liberados || []).includes(quem) ? 'Prender de novo' : 'Liberar'}
                </button>
                </>)}
                <button type="button" className="btn-neon btn-red" onClick={() => { if (window.confirm(`Desfazer a Expansão ${exp.poder.nome} de ${exp.dono}?`)) desfazerExpansao(exp); }}>Desfazer</button>
            </div>
            {pedidos.map(([id, t]) => (
                <div key={id} className="expansao-painel-pedido">
                    <div><strong>✍️ {t.nome}</strong> quer {t.sentido === 'sair' ? 'sair' : 'entrar'}: “{t.texto}”</div>
                    <div className="expansao-painel-acoes">
                        {AJUDAS_DA_TENTATIVA.map(a => (
                            <button key={a.id} type="button" className={`btn-neon${a.id === 'recusar' ? ' btn-red' : ''}`} disabled={resolvendo.has(id)} onClick={() => { setResolvendo(s => new Set(s).add(id)); resolverTentativa({ id, pedido: t, exp, ajuda: a.id }); }}>{a.rotulo}</button>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
}

// 🌀 Expansões de Domínio abertas na cena: atravessar, golpear a barreira e, para o Mestre, o estado de cada uma.
export default function ExpansoesPainel() {
    const personagens = useStore(s => s.personagens);
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const cenario = useStore(s => s.cenario);
    const isMestre = useStore(s => s.isMestre);
    const atorCombate = useStore(s => s.atorCombate);
    const cenaId = (cenario && cenario.ativa) || 'default';
    const todas = useMemo(() => ({ ...(personagens || {}), ...(meuNome && minhaFicha ? { [sanitizar(meuNome)]: minhaFicha } : {}) }), [personagens, meuNome, minhaFicha]);
    const lista = useMemo(() => expansoesAbertas(todas, cenaId), [todas, cenaId]);
    const tentativas = (cenario && cenario.expansaoTentativas) || {};
    // 🎭 O NPC que o Mestre controla no Mapa (core/atorCombate.js), ou eu mesmo.
    const ator = useMemo(() => resolverAtorCombate(atorCombate, { personagens, isMestre, cenaId }), [atorCombate, personagens, isMestre, cenaId]);
    const nomeAtor = ator ? ator.nomeFicha : sanitizar(meuNome);
    const fichaAtor = ator ? (todas[ator.nomeFicha] || ator.ficha) : minhaFicha;
    const limparOrfaos = useCallback(() => {
        Object.entries(tentativas).forEach(([id, t]) => { if (!lista.some(e => sanitizar(e.dono) === sanitizar(t && t.dono))) apagarTentativa(id); });
    }, [tentativas, lista]);

    if (lista.length === 0) return null;
    const orfaos = isMestre && Object.values(tentativas).some(t => !lista.some(e => sanitizar(e.dono) === sanitizar(t && t.dono)));

    return (
        <div className="glass-panel ativo expansao-painel">
            <div className="expansao-painel-titulo">🌀 Expansões de Domínio na cena</div>
            {lista.map((exp) => {
                const config = normalizarExpansao(exp.poder.expansao);
                return (
                    <div key={`${exp.dono}-${exp.poder.id}`} className={`expansao-painel-item expansao-painel-item--${config.tipo}`}>
                        <div><strong>{exp.poder.nome}</strong> de {exp.dono} · {rotuloTipo(config.tipo)} · {exp.ativa.raio} casas</div>
                        {(exp.ativa.colisao || []).length > 0 && (
                            <div className="expansao-painel-colisao">⚔️ Fronteiras em colisão com {lista.filter(o => (exp.ativa.colisao || []).includes(chaveDaExpansao(o.poder, o.ativa))).map(o => `${o.poder.nome} (${o.dono})`).join(', ') || 'outra Expansão'}</div>
                        )}
                        {exp.ativa.plano && <PlanoDaExpansao exp={exp} todas={todas} isMestre={isMestre} />}
                        {fichaAtor && <AcoesDoPersonagem exp={exp} nome={nomeAtor} ficha={fichaAtor} cenario={cenario} />}
                        {isMestre && <DetalhesDoMestre exp={exp} todas={todas} tentativas={tentativas} />}
                    </div>
                );
            })}
            {orfaos && <button type="button" className="btn-neon expansao-painel-mini" onClick={limparOrfaos}>Limpar pedidos de Expansões que já acabaram</button>}
        </div>
    );
}
