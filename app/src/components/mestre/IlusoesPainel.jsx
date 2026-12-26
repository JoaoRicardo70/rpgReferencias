import React, { useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import { getPoderParaDisputa } from '../../core/disputaPoder';
import {
    listarGenjutsus, normalizarGenjutsu, ORIGEM_FORMA, ORIGEM_TECNICA, duraAteQuebrar, getDeteccoesIlusao, criarIlusao, normalizarMapaIlusoes, ilusaoMantida, ilusaoAcabou, descreverSentidos,
    resolverTeste, resolverDesconfianca, revelarAlvo, quebrarAlvo, quebrarTodos, chanceManterAoLevarDano, maestriaDa,
    ESTADO_PENDENTE, ESTADO_OCULTA, ESTADO_DETECTADA, ESTADO_QUEBRADA, ESTADO_RESISTIU, LIMITE_ALVOS_ILUSAO,
    SENTIDOS, rotuloSentido, listarEfeitosMapa, MARCA_FANTASMA, listarMensagensIlusao, criarEfeitoMapa, criarMensagemIlusao, listarFeedFalso, criarEntradaFeedFalsa,
    REACOES_CLONE, AGUENTA_PADRAO
} from '../../core/ilusoes';
import { fichaSemInstintoContra } from '../../core/nervos';
import { adicionarIlusao, atualizarIlusao, removerIlusao, adicionarEfeitoMapa, removerEfeitoMapa, adicionarMensagemIlusao, removerMensagemIlusao, adicionarFeedFalso, removerFeedFalso } from '../../services/ilusoes';

const ROTULO_ESTADO = {
    [ESTADO_PENDENTE]: '⏳ Sabe da tentativa (falta o teste)',
    [ESTADO_OCULTA]: '🙈 Enganado, sem saber',
    [ESTADO_DETECTADA]: '⚠️ Percebeu que há algo errado',
    [ESTADO_QUEBRADA]: '✅ Livre da ilusão',
    [ESTADO_RESISTIU]: '🛡️ Resistiu'
};
const ROTULO_TIPO_MAPA = { esconder: '🙈 Esconder', deslocar: '↔️ Deslocar', fantasma: '👻 Figura falsa', vida: '❤️ Vida falsa' };

// 🗺️ O que o alvo enganado vê no Mapa e o que ele "vê/ouve/sente" (só a tela dele; o Mestre vê tudo como é).
function EnganosIlusao({ il, nomes, cenaId }) {
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [tipo, setTipo] = useState('fantasma');
    const [quem, setQuem] = useState('');
    const [nome, setNome] = useState('');
    const [imitar, setImitar] = useState('');
    const [x, setX] = useState('');
    const [y, setY] = useState('');
    const [pct, setPct] = useState('');
    const [reacao, setReacao] = useState('mestre');
    const [aguenta, setAguenta] = useState('');
    const [texto, setTexto] = useState('');
    const [sentido, setSentido] = useState('audicao');
    const [textoFeed, setTextoFeed] = useState('');
    const efeitos = listarEfeitosMapa(il);
    const feedFalso = listarFeedFalso(il);
    const mensagens = listarMensagensIlusao(il);
    const alvosNomes = il.alvos.map(a => a.nome);

    // 📍 Em vez de digitar X/Y: monta o efeito aqui e o Mestre clica a casa no Mapa (o efeito é gravado no clique).
    const escolherNoMapa = () => {
        const rascunho = { tipo, quem, nome, imitar, reacao, aguenta };
        const teste = criarEfeitoMapa({ ...rascunho, x: 0, y: 0, cena: cenaId });
        if (tipo === 'esconder' || tipo === 'vida' || !teste) { adicionarAviso?.('Preencha o tipo e os campos do efeito (quem ou nome) antes de escolher a casa no Mapa.', 'alerta'); return; }
        if (alvosNomes.includes(teste.quem)) { adicionarAviso?.('Quem está enganado não pode ser deslocado no próprio Mapa.', 'alerta'); return; }
        const st = useStore.getState();
        st.setEscolhendoCasa({ ilusaoId: il.id, rascunho });
        st.setAbaAtiva('aba-mapa');
    };

    const addEfeito = async () => {
        const ef = criarEfeitoMapa({ tipo, quem, nome, imitar, x, y, pct, reacao, aguenta, cena: cenaId });
        if (!ef) { adicionarAviso?.('Preencha os campos do efeito (quem, nome, a casa X/Y ou a % de Vida, conforme o tipo).', 'alerta'); return; }
        if (ef.tipo !== 'vida' && alvosNomes.includes(ef.quem)) { adicionarAviso?.('Quem está enganado não pode ser escondido nem deslocado no próprio Mapa.', 'alerta'); return; }
        if ((await adicionarEfeitoMapa(il.id, ef)) === false) { adicionarAviso?.('Não foi possível gravar (limite de efeitos ou servidor).', 'alerta'); return; }
        if (tipo === 'vida') setPct('');
    };
    const addMensagem = async () => {
        const m = criarMensagemIlusao({ texto, sentido });
        if (!m) { adicionarAviso?.('Escreva o que o alvo vê, ouve ou sente.', 'alerta'); return; }
        if ((await adicionarMensagemIlusao(il.id, m)) === false) { adicionarAviso?.('Não foi possível gravar a mensagem (limite ou servidor).', 'alerta'); return; }
        setTexto('');
    };
    const addFeed = async () => {
        const f = criarEntradaFeedFalsa({ texto: textoFeed });
        if (!f) { adicionarAviso?.('Escreva a linha que o alvo verá no feed.', 'alerta'); return; }
        if ((await adicionarFeedFalso(il.id, f)) === false) { adicionarAviso?.('Não foi possível gravar a linha (limite ou servidor).', 'alerta'); return; }
        setTextoFeed('');
    };
    return (
        <div className="ilusoes-mapa">
            <div className="ilusoes-nota">🗺️ No Mapa dos enganados (cena atual). Quem ainda não foi enganado, ou já se livrou, vê tudo normal. A ❤️ Vida falsa só muda o que o enganado VÊ: a Vida de outro personagem ou a dele mesmo (Mapa, cartão da call e barras da ficha); a ficha real não muda. Em figura falsa só faz efeito se ela tiver um rosto (rosto de alguém).</div>
            {efeitos.map(e => (
                <div key={e.id} className="ilusoes-mapa-item">
                    <span>{ROTULO_TIPO_MAPA[e.tipo]} {e.tipo === 'fantasma' ? `"${e.nome}"${e.imitar ? ` (rosto de ${e.imitar})` : ''}${e.reacao ? ` · se atacada: ${(REACOES_CLONE.find(r => r.id === e.reacao) || {}).nome || e.reacao}${e.reacao === 'apanha' ? ` (${e.levados || 0}/${e.aguenta})` : ''}` : ''}` : String(e.quem).split(MARCA_FANTASMA).join('')}{e.tipo === 'vida' ? ` com ${e.pct}% da Vida` : (e.tipo !== 'esconder' ? ` em ${e.x},${e.y}` : '')}{e.cena !== cenaId ? ' · outra cena' : ''}</span>
                    <button type="button" className="btn-neon btn-red" aria-label="Remover efeito do Mapa" onClick={() => removerEfeitoMapa(il.id, e.id)}>✖</button>
                </div>
            ))}
            <div className="ilusoes-mapa-linha">
                <select className="input-neon" aria-label="Tipo de efeito no Mapa" value={tipo} onChange={e => { setTipo(e.target.value); setQuem(''); }}>
                    {Object.entries(ROTULO_TIPO_MAPA).map(([id, r]) => <option key={id} value={id}>{r}</option>)}
                </select>
                {tipo === 'fantasma' ? (
                    <>
                        <input className="input-neon" aria-label="Nome da figura falsa" placeholder="Nome exibido" maxLength={40} value={nome} onChange={e => setNome(e.target.value)} />
                        <select className="input-neon" aria-label="Rosto da figura falsa" value={imitar} onChange={e => setImitar(e.target.value)}>
                            <option value="">Sem rosto</option>
                            {nomes.map(n => <option key={n} value={n}>Rosto de {n}</option>)}
                        </select>
                        <select className="input-neon" aria-label="O que acontece se a figura for atacada" value={reacao} onChange={e => setReacao(e.target.value)}>
                            {REACOES_CLONE.map(r => <option key={r.id} value={r.id}>Se atacada: {r.nome}</option>)}
                        </select>
                        {reacao === 'apanha' && <input className="input-neon" type="number" min="1" max="10" aria-label="Quantos golpes a figura aguenta" placeholder={`Golpes (${AGUENTA_PADRAO})`} value={aguenta} onChange={e => setAguenta(e.target.value)} />}
                    </>
                ) : (
                    <select className="input-neon" aria-label="Quem é afetado no Mapa" value={quem} onChange={e => setQuem(e.target.value)}>
                        <option value="">Quem…</option>
                        {nomes.filter(n => tipo === 'vida' || !alvosNomes.includes(n)).map(n => <option key={n} value={n}>{n}{alvosNomes.includes(n) ? ' (a própria Vida do enganado)' : ''}</option>)}
                        {tipo === 'vida' && efeitos.filter(e => e.tipo === 'fantasma').map(e => <option key={`f-${e.id}`} value={`${e.nome}${MARCA_FANTASMA}`}>👻 {e.nome} (figura falsa)</option>)}
                    </select>
                )}
                {tipo === 'vida' && (
                    <input className="input-neon" type="number" min="0" max="100" aria-label="Porcentagem de Vida que o enganado vê" placeholder="% da Vida" value={pct} onChange={e => setPct(e.target.value)} />
                )}
                {(tipo === 'deslocar' || tipo === 'fantasma') && (
                    <>
                        <input className="input-neon" type="number" min="0" max="999" aria-label="Casa X" placeholder="X" value={x} onChange={e => setX(e.target.value)} />
                        <input className="input-neon" type="number" min="0" max="999" aria-label="Casa Y" placeholder="Y" value={y} onChange={e => setY(e.target.value)} />
                    </>
                )}
                {(tipo === 'deslocar' || tipo === 'fantasma') && <button type="button" className="btn-neon" onClick={escolherNoMapa} title="Abre o Mapa: clique na casa onde o efeito deve ficar">📍 Escolher no Mapa</button>}
                <button type="button" className="btn-neon" onClick={addEfeito}>+ Efeito no Mapa</button>
            </div>
            {mensagens.map(m => (
                <div key={m.id} className="ilusoes-mapa-item">
                    <span>{rotuloSentido(m.sentido)}: {m.texto}</span>
                    <button type="button" className="btn-neon btn-red" aria-label="Remover mensagem" onClick={() => removerMensagemIlusao(il.id, m.id)}>✖</button>
                </div>
            ))}
            <div className="ilusoes-mapa-linha">
                <select className="input-neon" aria-label="Sentido da mensagem" value={sentido} onChange={e => setSentido(e.target.value)}>
                    {SENTIDOS.map(s => <option key={s.id} value={s.id}>{s.icone} {s.nome}</option>)}
                </select>
                <input className="input-neon" aria-label="O que o alvo percebe" placeholder="O que o alvo vê, ouve ou sente" maxLength={200} value={texto} onChange={e => setTexto(e.target.value)} />
                <button type="button" className="btn-neon" onClick={addMensagem}>+ Mensagem</button>
            </div>
            <div className="ilusoes-nota">📜 Linhas falsas no feed de combate dos enganados (a Vida e as barras dele não mudam). Quem foi escondido no Mapa também some do feed dele.</div>
            {feedFalso.map(m => (
                <div key={m.id} className="ilusoes-mapa-item">
                    <span>📜 {m.texto}</span>
                    <button type="button" className="btn-neon btn-red" aria-label="Remover linha do feed" onClick={() => removerFeedFalso(il.id, m.id)}>✖</button>
                </div>
            ))}
            <div className="ilusoes-mapa-linha">
                <input className="input-neon" aria-label="Linha falsa do feed" placeholder="Ex.: Kai acertou você! Você sofreu 3.000 de dano." maxLength={160} value={textoFeed} onChange={e => setTextoFeed(e.target.value)} />
                <button type="button" className="btn-neon" onClick={addFeed}>+ Linha no feed</button>
            </div>
        </div>
    );
}

// Como aparece, na lista de escolha, um Genjutsu que não está sendo sustentado.
const rotuloDesligado = (g) => (g.ligado ? '' : (g.origem === ORIGEM_FORMA ? ', Forma desligada' : ', desligado'));
const textoEncerrada = (il) => (il.origem === ORIGEM_FORMA ? 'Forma desligada: encerrada' : (duraAteQuebrar(il.origem) ? 'sem a ficha do usuário' : 'Poder desligado: encerrada'));

const ROTULO_VIA = { instinto: 'por um recurso de detecção', dano: 'ao levar Dano', percepcao: 'no teste de Percepção', concentracao: 'ao se concentrar', mestre: 'por decisão do Mestre' };

// 🌀 Ilusões (Genjutsu) — só o Mestre: aplicar um Genjutsu e acompanhar quem está enganado, quem percebeu e quem se livrou.
export default function IlusoesPainel() {
    const isMestre = useStore(s => s.isMestre);
    const personagens = useStore(s => s.personagens);
    const cenario = useStore(s => s.cenario);
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [usuario, setUsuario] = useState('');
    const [chave, setChave] = useState('');
    const [escolhidos, setEscolhidos] = useState({}); // nome -> { ciente }

    const nomes = useMemo(() => Object.keys(personagens || {}).sort((a, b) => a.localeCompare(b, 'pt-BR')), [personagens]);
    const fichaUsuario = (personagens || {})[usuario] || null;
    const genjutsus = useMemo(() => listarGenjutsus(fichaUsuario), [fichaUsuario]);
    const poder = genjutsus.find(g => g.chave === chave) || null;
    const ilusoes = useMemo(() => Object.values(normalizarMapaIlusoes(cenario && cenario.ilusoes)).sort((a, b) => (b.criadoEm || 0) - (a.criadoEm || 0)), [cenario]);

    if (!isMestre) return null;

    const alternarAlvo = (nome) => setEscolhidos((e) => { const n = { ...e }; if (n[nome]) delete n[nome]; else if (Object.keys(n).length < LIMITE_ALVOS_ILUSAO) n[nome] = { ciente: false }; return n; });
    const marcarCiente = (nome, ciente) => setEscolhidos(e => (e[nome] ? { ...e, [nome]: { ciente } } : e));

    const aplicar = async () => {
        if (!fichaUsuario || !poder) { adicionarAviso?.('Escolha quem usa e qual Genjutsu.', 'alerta'); return; }
        const alvos = Object.keys(escolhidos).filter(n => n !== usuario).map(nome => ({
            nome, ciente: escolhidos[nome].ciente, poder: getPoderParaDisputa((personagens || {})[nome], divisorPoderMesa), deteccoes: getDeteccoesIlusao(fichaSemInstintoContra((personagens || {})[nome], fichaUsuario))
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
            <p className="ilusoes-nota">Só o Mestre vê esta lista. O alvo só é avisado quando percebe a ilusão (recurso de detecção, Dano ou teste de Percepção) e nunca vê os detalhes. A ilusão dura enquanto o usuário mantém o Poder ou a Forma ligada; a de Técnica elemental, até ser quebrada ou você encerrar.</p>

            <div className="ilusoes-aplicar">
                <select className="input-neon" aria-label="Quem usa o Genjutsu" value={usuario} onChange={e => { setUsuario(e.target.value); setChave(''); }}>
                    <option value="">Quem usa…</option>
                    {nomes.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
                <select className="input-neon" aria-label="Qual Genjutsu" value={chave} onChange={e => setChave(e.target.value)} disabled={!usuario}>
                    <option value="">{usuario && genjutsus.length === 0 ? 'Sem Genjutsu na ficha' : 'Qual Genjutsu…'}</option>
                    {genjutsus.map(g => <option key={g.chave} value={g.chave}>{g.nome} (Rank {normalizarGenjutsu(g.genjutsu).rank}{rotuloDesligado(g)})</option>)}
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
                {poder && !poder.ligado && <p className="ilusoes-nota">{poder.origem === ORIGEM_FORMA ? 'Esta Forma está desligada: a ilusão aparece como encerrada até ela ser ligada.' : 'Este Poder está desligado: a ilusão aparece como encerrada até ele ser ligado.'}</p>}
                {poder && duraAteQuebrar(poder.origem) && <p className="ilusoes-nota">{poder.origem === ORIGEM_TECNICA ? 'Técnica elemental' : 'Habilidade sem ativação'}: a ilusão dura até ser quebrada ou você encerrar.</p>}
            </div>

            {ilusoes.map((il) => {
                const mantida = ilusaoMantida(il, (personagens || {})[il.usuario]);
                const acabou = ilusaoAcabou(il);
                return (
                    <div key={il.id} className="ilusoes-item">
                        <div className="ilusoes-cabeca">
                            <strong>🌀 {il.poderNome}</strong> · de {il.usuario} · Rank {il.rank} · Maestria {maestriaDa(il)}% · {descreverSentidos(il.sentidos)}
                            <span className={`ilusoes-selo${mantida ? '' : ' ilusoes-selo--fim'}`}>{acabou ? 'terminou' : (mantida ? 'mantida' : textoEncerrada(il))}</span>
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
                                {il.concentracao && a.estado === ESTADO_OCULTA && getDeteccoesIlusao((personagens || {})[a.nome]).imediata && <span className="ilusoes-dica">sutil: o Instinto só percebe se ele se concentrar</span>}
                            </div>
                        ))}
                        {!acabou && <EnganosIlusao il={il} nomes={nomes} cenaId={(cenario && cenario.ativa) || 'default'} />}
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
