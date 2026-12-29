import React from 'react';
import { rotuloElemento } from '../../core/vantagemElemental';
import { avisosDeEnergiaVisiveis } from '../../core/vantagemEnergia';
import { descreverTiposDano } from '../../core/tiposDano';
import useStore from '../../stores/useStore';
import { getPercepcaoPoder, enxergaEfetividade, descreverEfetividade } from '../../core/percepcaoPoder';
import { entradaVisivel } from '../../core/dadosMestre';
import { revelarEntradaFeed } from '../../services/firebase-sync';
import useDadosMestrePrivados, { useAcertoOculto } from '../../hooks/useDadosMestre';
import { escaparHtml as esc, sanitizarHtml } from '../../core/escaparHtml';
import { marcaPoderAcerto, marcaNaturalAcerto } from '../../core/disputaPoder';
import { aplicarFeedEnganado } from '../../core/ilusoes';
import { mascararEntradaFeed } from '../../core/percepcaoCega';
import useCegueira, { useNomesEscondidos } from '../shared/useCegueira';

// Toda string HTML do feed passa pela whitelist (entradas antigas/de outros clientes podem trazer HTML malicioso);
// os campos de texto puro (nomes) são escapados antes de entrar nos templates.
const html = (texto) => ({ __html: sanitizarHtml(texto) });

export default function FeedCombate({ className }) {
    const feedCombate = useStore(s => s.feedCombate);
    const isMestre = useStore(s => s.isMestre);
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const ilusoes = useStore(s => s.cenario && s.cenario.ilusoes);
    const cenaAtiva = useStore(s => s.cenario && s.cenario.ativa);
    // Só assina as fichas se há alguma ilusão na mesa (senão o feed renderizaria a cada mudança de qualquer personagem).
    const cegueira = useCegueira();
    const escondidosPorIlusao = useNomesEscondidos();
    const estouCego = cegueira !== null && cegueira < 2;
    const personagens = useStore(s => ((s.cenario && s.cenario.ilusoes) || estouCego ? s.personagens : null));
    const [dadosPrivados, definirDadosPrivados] = useDadosMestrePrivados();
    const [acertoOculto, definirAcertoOculto] = useAcertoOculto();

    // Rolagens privadas do Mestre (core/dadosMestre.js): só ele as vê, com a opção de revelar aos jogadores.
    const visiveisReais = feedCombate.filter(e => entradaVisivel(e, isMestre));
    // 🌀 Quem está sob uma ilusão (core/ilusoes.js) vê linhas falsas e não vê as dos personagens escondidos dele.
    const filtradas = aplicarFeedEnganado(visiveisReais, { ilusoes, meuNome, cenaId: cenaAtiva, personagens, isMestre });
    // 🕶️ Cego que não distingue os outros vê "vulto"; 🌀 enganado não vê o nome de quem a ilusão escondeu ("alguém").
    const nomesDosOutros = estouCego ? Object.keys(personagens || {}) : [];
    const visiveis = (estouCego || escondidosPorIlusao.length > 0)
        ? filtradas.map((d) => {
            let e = estouCego ? mascararEntradaFeed(d, nomesDosOutros, meuNome, 'vulto') : d;
            if (escondidosPorIlusao.length > 0) e = mascararEntradaFeed(e, escondidosPorIlusao, meuNome, 'alguém');
            return e;
        })
        : filtradas;
    const cabecalho = isMestre ? (
        <>
        <label className="feed-privado-toggle" title="Quando ligado, o número do seu Dado de Acerto como Mestre fica escondido dos jogadores; eles continuam vendo se foram atingidos, então Reações e Defesas funcionam normalmente. O Dano continua público.">
            <input type="checkbox" checked={acertoOculto} onChange={e => definirAcertoOculto(e.target.checked)} /> 🎯 Esconder o valor do meu Acerto
        </label>
        <label className="feed-privado-toggle" title="Quando ligado, seus testes, saving throws e defesas como Mestre só aparecem para Mestre/Co-Mestre e você revela aos jogadores quando quiser. Ataques contra jogadores continuam visíveis, pra eles poderem reagir.">
            <input type="checkbox" checked={dadosPrivados} onChange={e => definirDadosPrivados(e.target.checked)} /> 🎲 Dados do Mestre privados
        </label>
        </>
    ) : null;
    // Key estável por entrada (chave do Firebase, senão horário+tipo+autor): o índice da lista invertida muda a cada entrada nova e remontaria tudo.
    const chaveDaEntrada = (d, idx) => d._chave || (d.ts ? `${d.ts}-${d.tipo || ''}-${d.nomeOriginal ?? d.nome ?? ''}` : idx);
    const comBarraPrivada = (d, idx, el) => (d.privado && isMestre ? (
        <div key={`priv-${chaveDaEntrada(d, idx)}`} className="feed-privado">
            <div className="feed-privado-barra">
                <span>{d.rotuloPrivado || '🔒 Rolagem do Mestre: só você vê'}</span>
                <button type="button" className="feed-privado-revelar" disabled={!d._chave} onClick={() => revelarEntradaFeed(d._chave)}>📢 Revelar aos jogadores</button>
            </div>
            {el}
        </div>
    ) : el);

    if (visiveis.length === 0) {
        return (
            <div id="feed-combate" className={className}>
                {cabecalho}
                <p style={{ color: '#888', textAlign: 'center', fontStyle: 'italic' }}>
                    Aguardando acoes de combate...
                </p>
            </div>
        );
    }

    const reversed = [...visiveis].reverse();
    // O dano recalculado pela Disputa de Poder é só do Mestre; o jogador vê a rolagem e, com
    // Percepção de Poder suficiente, se o golpe foi efetivo (core/percepcaoPoder.js).
    // 🔋 Vantagem entre energias: só o Mestre e quem distingue as energias (core/vantagemEnergia.js).
    const avisosDeEnergia = (d) => avisosDeEnergiaVisiveis(d.avisosEnergia, minhaFicha, isMestre).map((t, i) => <div key={i} className="feed-disputa-poder">🔋 {t}</div>);
    const veEfetividade = !isMestre && enxergaEfetividade(getPercepcaoPoder(minhaFicha));

    return (
        <div id="feed-combate" className={className}>
            {cabecalho}
            {reversed.map((d, idx) => comBarraPrivada(d, idx, ((d, idx) => {

                // 🔥 NOVO: TRATAMENTO DE ÁREA DE EFEITO (AoE) 🔥
                const alvosArray = d.alvosArea || (d.alvoNome ? [{ nome: d.alvoNome, defesa: d.alvoDefesa, acertou: d.acertouAlvo }] : []);

                // 🔥 NOVO: TESTE DE HABILIDADE (PERÍCIA)
                if (d.tipo === 'skill') {
                    return (
                        <div key={chaveDaEntrada(d, idx)} className="damage-log" style={{ borderLeftColor: '#0088ff', background: 'rgba(0,136,255,0.1)' }}>
                            <p style={{ color: '#0088ff' }}>
                                <span dangerouslySetInnerHTML={html(`🎯 <strong>${esc(d.nome)}</strong> fez um Teste de <strong>${esc(d.nomeTeste)}</strong>:`)} />
                            </p>
                            <h1 className="damage-number" style={{ color: '#0088ff', textShadow: '0 0 20px rgba(0,136,255,0.8)' }}>
                                {d.total}
                            </h1>
                            <div className="log-details" dangerouslySetInnerHTML={html(d.detalheCalc)} />
                        </div>
                    );
                }

                // 🔥 NOVO: SAVING THROW (RESISTÊNCIA PURA)
                if (d.tipo === 'saving') {
                    return (
                        <div key={chaveDaEntrada(d, idx)} className="damage-log" style={{ borderLeftColor: '#ffcc00', background: 'rgba(255,204,0,0.1)' }}>
                            <p style={{ color: '#ffcc00' }}>
                                <span dangerouslySetInnerHTML={html(`🛡️ <strong>${esc(d.nome)}</strong> rolou um Saving Throw de <strong>${esc(d.nomeTeste)}</strong>:`)} />
                            </p>
                            <h1 className="damage-number" style={{ color: '#ffcc00', textShadow: '0 0 20px rgba(255,204,0,0.8)' }}>
                                {d.total}
                            </h1>
                            <div className="log-details" dangerouslySetInnerHTML={html(d.detalheCalc)} />
                        </div>
                    );
                }

                if (d.tipo === 'acerto') {
                    return (
                        <div key={chaveDaEntrada(d, idx)} className="damage-log" style={{ borderLeftColor: '#f90', background: 'rgba(255,153,0,0.1)' }}>
                            <p style={{ color: '#f90' }}>
                                <span dangerouslySetInnerHTML={html(`&#x1F3AF; <strong>${esc(d.nome)}</strong> rolou Acerto usando <strong>${esc(d.atributosUsados)}</strong>${d.armaStr || ''}:`)} />
                            </p>
                            <h1 className="damage-number" style={{ color: '#f90', textShadow: '0 0 20px rgba(255,153,0,0.8)' }}>
                                {d.valorOculto && !isMestre ? '🎲 ?' : d.acertoTotal}
                            </h1>
                            {d.valorOculto && <p className="feed-acerto-oculto">{isMestre ? '🙈 Valor escondido dos jogadores' : 'Valor do acerto escondido pelo Mestre'}</p>}
                            {!(d.valorOculto && !isMestre) && <p className="lethality" style={{ color: '#fff' }}>{d.profBonusTexto}</p>}
                            {!(d.valorOculto && !isMestre) && <div className="log-details" dangerouslySetInnerHTML={html(`&#x1F3B2; Rolagem Base: ${d.rolagem}`)} />}
                            
                            {/* 🔥 FEEDBACK VISUAL PARA MÚLTIPLOS ALVOS E ÁREA 🔥 */}
                            {alvosArray.length > 0 && (
                                <div style={{ marginTop: 8, padding: 8, background: 'rgba(0,0,0,0.6)', borderRadius: 4, borderLeft: `3px solid ${alvosArray.some(a=>a.acertou) ? '#0f0' : '#f00'}`, textAlign: 'left' }}>
                                    {d.areaEf > 0 && <div style={{ color: '#00ccff', fontSize: '0.85em', marginBottom: 6, fontWeight: 'bold', textTransform: 'uppercase' }}>💥 Explosão em Área ({d.areaEf} Quadrados) atingiu {alvosArray.length} alvo(s):</div>}
                                    {alvosArray.map((a, i) => (
                                        <div key={i} style={{ color: a.acertou ? '#0f0' : '#f00', fontWeight: 'bold', fontSize: '0.9em', marginBottom: 2 }}>
                                            {a.cancelado ? `🚫 Cancelado antes de atingir ${a.nome}` : a.bloqueado ? `🛡️ ${a.nome} bloqueou (Def: ${a.defesa}), mas parte do golpe passou` : a.acertou ? `🎯 Superou ${a.nome} (Def: ${a.defesa})!` : `❌ Falhou vs ${a.nome} (Def: ${a.defesa})!`}{a.defesaElemental ? ` 🌊 defendeu com ${rotuloElemento(a.defesaElemental) || 'um elemento'}` : ''}{(isMestre || veEfetividade) && marcaPoderAcerto(a)}{marcaNaturalAcerto(a)}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                }

                if (d.tipo === 'evasiva') {
                    return (
                        <div key={chaveDaEntrada(d, idx)} className="damage-log" style={{ borderLeftColor: '#0088ff', background: 'rgba(0,136,255,0.1)' }}>
                            <p style={{ color: '#0088ff' }}>
                                <span dangerouslySetInnerHTML={html(`&#x1F4A8; <strong>${esc(d.nome)}</strong> declarou Esquiva${d.armaStr || ''}:`)} />
                            </p>
                            <h1 className="damage-number" style={{ color: '#0088ff', textShadow: '0 0 20px rgba(0,136,255,0.8)' }}>
                                {d.total}
                            </h1>
                            <div className="log-details" dangerouslySetInnerHTML={html(d.baseCalc)} />
                        </div>
                    );
                }

                if (d.tipo === 'resistencia') {
                    return (
                        <div key={chaveDaEntrada(d, idx)} className="damage-log" style={{ borderLeftColor: '#ccc', background: 'rgba(200,200,200,0.1)' }}>
                            <p style={{ color: '#ccc' }}>
                                <span dangerouslySetInnerHTML={html(`&#x1F6E1;&#xFE0F; <strong>${esc(d.nome)}</strong> declarou Bloqueio${d.armaStr || ''}:`)} />
                            </p>
                            <h1 className="damage-number" style={{ color: '#ccc', textShadow: '0 0 20px rgba(200,200,200,0.8)' }}>
                                {d.total}
                            </h1>
                            <div className="log-details" dangerouslySetInnerHTML={html(d.baseCalc)} />
                        </div>
                    );
                }

                if (d.tipo === 'escudo') {
                    const tg = d.vitalidade > 0 ? ` <span style="color:#ffcc00;">(Vit: +${d.vitalidade})</span>` : '';
                    return (
                        <div key={chaveDaEntrada(d, idx)} className="damage-log" style={{ borderLeftColor: '#f0f', background: 'rgba(255,0,255,0.1)' }}>
                            <p style={{ color: '#f0f' }}>
                                <span dangerouslySetInnerHTML={html(`&#x2728; <strong>${esc(d.nome)}</strong> ativou Escudo${d.armaStr || ''}:`)} />
                            </p>
                            <h1 className="damage-number" style={{ color: '#f0f', textShadow: '0 0 20px rgba(255,0,255,0.8)' }}>
                                <span dangerouslySetInnerHTML={html(`${(d.escudoReduzido || 0).toLocaleString('pt-BR')}${tg}`)} />
                            </h1>
                            <div className="log-details" dangerouslySetInnerHTML={html(d.detalhe)} />
                        </div>
                    );
                }

                if (d.tipo === 'sistema') {
                    return (
                        <div key={chaveDaEntrada(d, idx)} className="damage-log" style={{ borderLeftColor: '#ffcc00', background: 'rgba(255,204,0,0.1)', textAlign: 'center' }}>
                            <h3 style={{ color: '#ffcc00', margin: '10px 0', textShadow: '0 0 10px rgba(255,204,0,0.8)' }}>{d.texto}</h3>
                            {isMestre && d.textoMestre && <div className="feed-texto-mestre">🔒 {d.textoMestre}</div>}
                            {avisosDeEnergia(d)}
                        </div>
                    );
                }

                // Default: dano
                return (
                    <div key={chaveDaEntrada(d, idx)} className="damage-log">
                        <p dangerouslySetInnerHTML={html(`&#x1F4A5; <strong>${esc(d.nome)}</strong> atacou usando <strong>${esc(d.atributosUsados)}</strong>${d.armaStr || ''}:`)} />
                        <h1 className="damage-number">
                            {(d.dano || 0).toLocaleString('pt-BR')}
                        </h1>
                        <p className="lethality">
                            LETALIDADE: {d.letalidade > 0 ? '+' + d.letalidade : '0'}
                        </p>
                        {/* 📖 Como o golpe foi executado (descrições do jogador + o que estava ativo) */}
                        {d.narrativa && (
                            <div className="feed-narrativa">
                                <p className="feed-narrativa-texto">📖 {d.narrativa}</p>
                                {d.narrativaComplemento && <small className="feed-narrativa-complemento">{d.narrativaComplemento}</small>}
                            </div>
                        )}
                        <div className="log-details" dangerouslySetInnerHTML={html(
                            `&#x1F3B2; Rolagem de Dados: ${d.rolagem || ''}${d.rolagemMagica || ''}${d.detalheEnergia || ''}${(isMestre || d.nome === meuNome) && d.detalheEnergiaOculta ? `${d.detalheEnergiaOculta} 🫥` : ''}${d.detalheConta || ''}`
                        )} />

                        {/* ⚖️ Dano em área: o recalculo por alvo é do Mestre; o jogador só vê a efetividade, se perceber */}
                        {isMestre && d.detalheDisputa && <div className="feed-disputa-poder">🔒 {d.detalheDisputa}</div>}
                        {veEfetividade && Array.isArray(d.efetividadeAlvos) && d.efetividadeAlvos.map((a, i) => {
                            const ef = descreverEfetividade(a.efetividade);
                            return ef ? <div key={i} className={`feed-efetividade feed-efetividade--${ef.nivel}`}>{a.nome}: {ef.texto}</div> : null;
                        })}

                        {Array.isArray(d.tiposDano) && d.tiposDano.length > 0 && <div className="feed-tipos-dano">{descreverTiposDano(d.tiposDano)}</div>}
                        {isMestre && !!d.ajusteGolpe && <div className="feed-disputa-poder">🔒 Circunstância {d.ajusteGolpe > 0 ? '+' : ''}{d.ajusteGolpe}%</div>}
                        {/* 🔥 FEEDBACK VISUAL DO DANO E DO OVERKILL NO ALVO */}
                        {Array.isArray(d.textoPosGolpe) && d.textoPosGolpe.map((t, i) => <div key={i} className="feed-pos-golpe">{t}</div>)}
                        {avisosDeEnergia(d)}
                        {d.alvoNome && (
                            <div style={{ marginTop: 8, padding: 5, background: 'rgba(0,0,0,0.5)', borderRadius: 4, borderLeft: `3px solid #ff003c` }}>
                                <span style={{ color: '#ff003c', fontWeight: 'bold' }}>
                                    {isMestre
                                        ? `🩸 Causou ${(d.danoAplicado ?? d.dano ?? 0).toLocaleString('pt-BR')} de dano em ${d.alvoNome}!`
                                        : `🩸 Golpe em ${d.alvoNome}!`} {d.alvoSobreviveu ? '' : '(💀 MORTO!)'}
                                </span>
                                {/* ⚖️ Disputa de Poder (core/disputaPoder.js): o Mestre vê o recalculo; o jogador, só a efetividade (se perceber) */}
                                {isMestre && d.textoDisputa && <div className="feed-disputa-poder">{d.textoDisputa}</div>}
                                {/* 🛡️ Reduções do alvo-personagem em sequência (só o Mestre vê os números) */}
                                {isMestre && d.textoReducao && <div className="feed-disputa-poder">🛡️ {d.textoReducao}</div>}
                                {isMestre && d.danoNaBarra !== undefined && (
                                    <div className="feed-disputa-poder">❤️‍🔥 Vida de Combate: {d.danoNaBarra.toLocaleString('pt-BR')} na barra</div>
                                )}
                                {isMestre && d.danoAplicado !== undefined && d.danoAplicado !== d.dano && (
                                    <div className="feed-disputa-poder">🔒 Rolagem {(d.dano || 0).toLocaleString('pt-BR')}{d.fatorVida && d.fatorVida !== 1 ? ` × ${(Math.round(d.fatorVida * 100) / 100).toLocaleString('pt-BR')} (Vida do alvo)` : ''} → aplicado {d.danoAplicado.toLocaleString('pt-BR')}</div>
                                )}
                                {veEfetividade && d.efetividade && (() => {
                                    const ef = descreverEfetividade(d.efetividade);
                                    return ef ? <div className={`feed-efetividade feed-efetividade--${ef.nivel}`}>{ef.texto}</div> : null;
                                })()}
                                {isMestre && d.overkill > 0 && (
                                    <div style={{ color: '#ffcc00', fontSize: '0.9em', marginTop: 4, fontWeight: 'bold', textShadow: '0 0 5px #ffcc00' }}>
                                        💥 OVERKILL: +{d.overkill.toLocaleString('pt-BR')} de dano excedente!
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                );
            })(d, idx)))}
        </div>
    );
}