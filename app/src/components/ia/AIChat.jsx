// 💬 Sexta-Feira: o chat (mensagens, cartões de criação/edição, campo, microfone e contexto). Saiu de AISubComponents.jsx (que reexporta).
import { personaAtiva, dadosDaPersona, PERSONAS, IDS_PERSONAS } from '../../core/personasIA';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { useAIForm, PERIODOS_RESUMO } from './AIFormContext';
import { usoDeHoje, cotaVoltaEm } from '../../services/cotaIA';
import { quandoVolta } from '../../core/usoIA';
import { ATALHOS_JOGADOR, ATALHOS_MESTRE, detectarMencaoAtiva, aplicarMencao, filtrarAlvosMencao } from '../../core/sextaFeira';
import { resumoFichaDetalhado } from '../../core/sextaFeiraFerramentas';
import { falar, temVoz } from '../../services/falaSexta';
import { lerChamada, assinarChamada, registrarConversa, retomarChamada, podeOuvir, comecarAOuvir, pararEEnviar, interromperEOuvir, alternarChamada } from '../../services/chamadaSexta';
import { statusDaChamada } from '../../core/chamadaSexta';
import MarkdownSexta from './MarkdownSexta';
import { montarPromptNpc } from '../../core/npcGuiado';
import { montarPromptCriacao } from '../../core/criacaoGuiada';
import { ROTULO_TIPO, descreverDestinoPedido } from '../../core/sextaFeiraCriacao';
import { regrasSemMecanica, pedidoParaEncaixar } from '../../core/revisaoProposta';
import DetalhesCriacao from './DetalhesCriacao';
import { TIPOS_RASCUNHO } from '../../core/rascunhoSexta';
import MudancasDaEdicao, { EdicaoDoPedido } from './MudancasDaEdicao';
import { verificarPedidoDeEdicao, fichaDoAlvo } from '../../core/pedidoEdicao';
import { FALLBACK } from './fallbackIA';
import { mostrarBarra, percentualProgresso, textoProgresso } from '../../core/progressoSexta';
import { NIVEIS_RACIOCINIO, ROTULOS_RACIOCINIO, DICAS_RACIOCINIO } from '../../core/raciocinioSexta';
import SeletorBlocosTexto from '../shared/SeletorBlocosTexto';
import { MAX_FATO_MEMORIA } from '../../core/fichaReferencia';
import { MAX_CHARS_ANEXO } from './AIFormContext';

function AcoesMensagemIA({ msg }) {
    const ctx = useAIForm();
    const [destino, setDestino] = useState(msg.destinoSugerido || 'novo_capitulo');
    const [memorizado, setMemorizado] = useState('');
    if (!ctx) return null;
    const { salvarNoRegistro, loreFoco, capitulosPresente, capitulosFuturo, podeEditarRegistros, isMestre, memorizarTexto } = ctx;
    // Resumo de sessão sempre vai pro Presente (os destinos sugeridos são de lá).
    const foco = msg.tipo === 'resumo' ? 'presente' : loreFoco;
    const capitulos = foco === 'presente' ? capitulosPresente : capitulosFuturo;

    const memorizar = async (soMestre) => {
        // A memória permanente guarda fatos curtos: um texto longo seria cortado sem ninguém perceber.
        if (msg.texto.length > MAX_FATO_MEMORIA && ctx.dialogos && !(await ctx.dialogos.confirmar({
            titulo: '📌 Texto longo para a memória',
            mensagem: `A memória permanente guarda só ${MAX_FATO_MEMORIA} caracteres por fato (este tem ${msg.texto.length.toLocaleString('pt-BR')}): o resto seria cortado. Para guardar uma ficha inteira, use ⚙️ Config → 📄 Ficha de referência. Memorizar só o começo mesmo assim?`,
            textoConfirmar: 'Memorizar o começo',
        }))) return;
        try {
            await memorizarTexto(msg.texto.substring(0, MAX_FATO_MEMORIA), soMestre);
            setMemorizado(soMestre ? '🔒 Memorizado (só Mestre)' : '📌 Memorizado');
        } catch (e) {
            setMemorizado('❌ Não foi possível memorizar');
        }
    };

    if (!podeEditarRegistros && !isMestre) return null;
    return (
        <div className="sexta-msg-acoes">
            {podeEditarRegistros && (
                <>
                    <span className="sexta-msg-acoes-rotulo">{msg.destinoSugerido ? 'Destino sugerido:' : 'Destino:'}</span>
                    <select className="input-neon sexta-msg-acoes-select" aria-label="Destino nos Registros" value={destino} onChange={e => setDestino(e.target.value)}>
                        <option value="novo_capitulo">➕ Criar Novo Capítulo Inteiro</option>
                        {capitulos.map(cap => (
                            <optgroup key={cap.id} label={`📖 ${cap.titulo}`}>
                                <option value={`novo_arco_${cap.id}`}>➕ Novo Arco aqui dentro</option>
                                {cap.arcos.map(a => <option key={a.id} value={`${cap.id}_${a.id}`}>📂 {a.titulo}</option>)}
                            </optgroup>
                        ))}
                    </select>
                    <button
                        onClick={() => {
                            const quem = dadosDaPersona(msg.persona).nome; // 🎭 quem escreveu (mensagens antigas: Sexta-Feira)
                            const titulo = msg.tipo === 'resumo' ? `Resumo de Sessão da ${quem}` : `Análise da ${quem}`;
                            Promise.resolve(salvarNoRegistro(msg.texto, titulo, destino, foco)).then((ok) => {
                                if (ok) ctx.dialogos.avisar('✅ Texto enviado para o Arco selecionado!');
                            }).catch(() => ctx.dialogos.avisar('Não foi possível enviar para os Registros.', 'erro'));
                        }}
                        className="sexta-chip-btn azul"
                    >
                        📜 Enviar
                    </button>
                </>
            )}
            {isMestre && (
                memorizado ? <span className="sexta-msg-acoes-rotulo">{memorizado}</span> : (
                    <>
                        <button className="sexta-chip-btn" onClick={() => memorizar(false)} title="A Sexta-Feira passa a lembrar disto em todas as conversas da mesa">📌 Memorizar</button>
                        <button className="sexta-chip-btn" onClick={() => memorizar(true)} title="Só aparece para o Mestre">🔒 Só Mestre</button>
                    </>
                )
            )}
        </div>
    );
}

// 📝 Botão do Mestre: resume a sessão (feed de combate + falas transcritas) do período escolhido.
function ResumirSessaoMestre() {
    const ctx = useAIForm();
    const [periodo, setPeriodo] = useState('hoje');
    if (!ctx || !ctx.isMestre) return null;
    return (
        <div className="sexta-resumo-sessao">
            <select className="input-neon sexta-msg-acoes-select" value={periodo} onChange={e => setPeriodo(e.target.value)} aria-label="Período do resumo">
                {Object.entries(PERIODOS_RESUMO).map(([valor, rotulo]) => <option key={valor} value={valor}>Sessão {rotulo}</option>)}
            </select>
            <button className="sexta-chip-btn ouro" onClick={() => ctx.resumirSessao(periodo)} disabled={ctx.carregando} title="Junta o feed de combate e as falas transcritas e escreve uma crônica para os Registros">
                📝 Resumir sessão
            </button>
        </div>
    );
}

// 🔊 Lê uma resposta em voz alta (Web Speech API do navegador). Some se o navegador não tiver voz.
function BotaoOuvir({ texto, persona }) {
    if (!temVoz()) return null;
    const ouvir = () => { falar(texto, { persona: persona || 'sexta' }); };
    return <button type="button" className="sexta-chip-btn" onClick={ouvir} title="Ouvir esta resposta" aria-label="Ouvir esta resposta">🔊</button>;
}

const ESTADO_PROPOSTA = { aplicada: '✅ Aplicada', enviada: '⏳ Enviada ao Mestre', descartada: '🗑️ Descartada', substituida: '✏️ Substituída por uma versão nova (abaixo)' };
const TIPOS_NA_FICHA = ['poder', 'magia', 'item', 'combo', 'followup'];
// Tempo da animação de "montando na ficha" antes de gravar (sem animação, grava na hora).
const MONTAGEM_MS = 1400;
const semAnimacao = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// 📄 Guardar o anexo inteiro (antes do corte de 15 mil) como a ficha de referência de quem fala (core/fichaReferencia.js).
function BotaoGuardarReferencia({ texto, abas, nome, guardar, dialogos }) {
    const [estado, setEstado] = useState('');
    const clicar = useCallback(async () => {
        if (dialogos && !(await dialogos.confirmar({
            titulo: '📄 Guardar como ficha de referência',
            mensagem: `O arquivo inteiro vira a ficha de referência de ${nome} (substitui a que estiver guardada). A Sexta-Feira lê só a parte que precisar quando você pedir algo "da sua ficha".`,
            textoConfirmar: 'Guardar',
        }))) return;
        setEstado('…');
        const r = await guardar(nome, texto, { abas });
        const comAbas = r && r.abasMarcadas ? ` · 📂 ${r.abasMarcadas} abas` : (r && r.abasFalharam ? ' · ⚠️ abas não marcadas' : '');
        setEstado(r && r.ok ? `${r.cortado ? '✅ Guardada (cortada no limite)' : '✅ Guardada'}${comAbas}` : `❌ ${(r && r.erro) || 'Falhou'}`);
    }, [texto, abas, nome, guardar, dialogos]);
    return (
        <button type="button" className="sexta-anexo-referencia" onClick={clicar} disabled={estado === '…'} title="Guardar este arquivo como a ficha de referência do seu personagem">
            {estado || '📄 Guardar como ficha'}
        </button>
    );
}

// ⏳ Barra do que a Sexta-Feira está fazendo (core/progressoSexta.js): etapa, ferramenta, consultas, criações e tempo.
// Aparece quando ela usa ferramentas ou demora alguns segundos; o relógio anda sozinho a cada segundo.
function BarraProgressoSexta({ progresso }) {
    const [agora, setAgora] = useState(() => Date.now());
    useEffect(() => {
        if (!progresso) return undefined;
        setAgora(Date.now());
        const timer = setInterval(() => setAgora(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [progresso]);
    if (!progresso || !mostrarBarra(progresso, agora)) return null;
    const pct = percentualProgresso(progresso, agora);
    const texto = textoProgresso(progresso, agora);
    return (
        <div className="sexta-progresso">
            <div className="sexta-progresso-barra" role="progressbar" aria-label="Progresso da Sexta-Feira" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={texto}>
                <div className="sexta-progresso-preenchida" style={{ width: `${pct}%` }} />
            </div>
            {/* O texto muda a cada segundo (relógio): fora do aria-live da conversa para não ser lido sem parar. */}
            <div className="sexta-progresso-texto" aria-hidden="true">{texto}</div>
        </div>
    );
}

function CartaoProposta({ proposta, msgIdx }) {
    const ctx = useAIForm();
    const [ocupado, setOcupado] = useState(false);
    const [montando, setMontando] = useState(false);
    const montadoRef = useRef(true);
    useEffect(() => { montadoRef.current = true; return () => { montadoRef.current = false; }; }, []);
    if (!ctx) return null;
    // 🔐 Quem pode aplicar direto (core/confiancaSexta.js): o Mestre, e o Natsu na própria ficha.
    const podeAplicar = typeof ctx.podeAplicar === 'function' ? ctx.podeAplicar(proposta) : !!ctx.isMestre;
    const titulo = proposta.tipo === 'tierlist' ? 'Tier List' : (proposta.objeto?.nome || 'Sem nome');
    const executar = async (fn) => { setOcupado(true); try { await fn(msgIdx, proposta.id); } finally { if (montadoRef.current) setOcupado(false); } };
    // 📚 Cartão do Grimório Supremo (core/supremoSexta.js): grava um modelo, não mexe em ficha nenhuma.
    const noSupremo = proposta.destino === 'supremo';
    const podeEnviar = !podeAplicar && !noSupremo && TIPOS_NA_FICHA.includes(proposta.tipo);
    const naFicha = TIPOS_NA_FICHA.includes(proposta.tipo);
    // 🛠️ Montar na ficha: as linhas da criação vão aparecendo uma a uma (como alguém preenchendo) e aí grava.
    const montar = async () => {
        if (!naFicha || semAnimacao()) { await executar(ctx.aplicarProposta); return; }
        setOcupado(true);
        setMontando(true);
        await new Promise(r => setTimeout(r, MONTAGEM_MS));
        if (!montadoRef.current) return;
        setMontando(false);
        await executar(ctx.aplicarProposta);
    };
    const destino = naFicha && !noSupremo ? descreverDestinoPedido(proposta.tipo, proposta.objeto) : null;
    const edicao = naFicha && proposta.edicao ? proposta.edicao : null;
    const regras = naFicha && !edicao ? regrasSemMecanica(proposta.objeto) : [];
    const estado = proposta.estado || 'nova';
    return (
        <div className={`sexta-criacao sexta-criacao-${estado}${montando ? ' sexta-criacao-montando' : ''}`}>
            <div className="sexta-criacao-topo">
                <span className="sexta-criacao-tipo">{edicao ? '✏️ Edição ·' : '🛠️'} {ROTULO_TIPO[proposta.tipo] || proposta.tipo}{proposta.quantidade > 1 ? ` × ${proposta.quantidade}` : ''}</span>
                <strong className="sexta-criacao-nome">{titulo}</strong>
                {proposta.versao > 1 && <span className="sexta-criacao-versao" title="Versão ajustada na conversa">v{proposta.versao}</span>}
                {proposta.alvo && <span className="sexta-criacao-alvo">para {proposta.alvo}</span>}
                {proposta.cenaNome && <span className="sexta-criacao-alvo">na cena "{proposta.cenaNome}"</span>}
                {proposta.tipo === 'tierlist' && proposta.capituloTitulo && <span className="sexta-criacao-alvo">no capítulo "{proposta.capituloTitulo}"</span>}
            </div>
            {Array.isArray(proposta.mudancas) && proposta.mudancas.length > 0 && estado !== 'substituida' && (
                <div className="sexta-criacao-mudancas">
                    <span className="sexta-criacao-mudancas-titulo">✏️ O que mudou desde a v{proposta.versao - 1}</span>
                    <ul>{proposta.mudancas.map((m, i) => <li key={i}>{m}</li>)}</ul>
                </div>
            )}
            {montando && <div className="sexta-criacao-montando-aviso" aria-live="polite">{edicao ? '✏️ Editando' : '🛠️ Montando'} {noSupremo ? 'no Grimório Supremo' : `na ficha${proposta.alvo ? ` de ${proposta.alvo}` : ''}`}…</div>}
            {estado !== 'substituida' && (edicao
                ? <MudancasDaEdicao edicao={edicao} />
                : <DetalhesCriacao tipo={proposta.tipo} objeto={proposta.objeto} avisos={proposta.avisos} />)}
            {estado === 'nova' && regras.length > 0 && (
                <div className="sexta-criacao-regras">
                    <span className="sexta-criacao-regras-titulo">📝 Ainda só em texto (vão como nota no Grimório)</span>
                    <ul>
                        {regras.map(regra => (
                            <li key={regra}>
                                <span className="sexta-criacao-regra-texto">{regra}</span>
                                <span className="sexta-criacao-regra-acoes">
                                    <button type="button" className="sexta-chip-btn" disabled={ocupado || ctx.carregando}
                                        title="Pede para a Sexta-Feira transformar esta regra em mecânica, no mesmo cartão"
                                        onClick={() => ctx.enviarMensagem(pedidoParaEncaixar(proposta, regra))}>🔁 Encaixar</button>
                                    <button type="button" className="sexta-chip-btn" disabled={ocupado}
                                        title="Tira esta regra da criação" aria-label={`Tirar a regra: ${regra}`}
                                        onClick={() => ctx.tirarRegraDaProposta(msgIdx, proposta.id, regra)}>✕</button>
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <div className="sexta-criacao-acoes">
                {estado === 'aplicada' && proposta.gravado ? (
                    <>
                        <span className="sexta-criacao-estado">{proposta.gravado.npc ? '👹 Criado na mesa' : noSupremo ? (edicao ? '📚 Modelo editado no Grimório Supremo' : '📚 Gravado no Grimório Supremo') : edicao ? '✅ Editado na ficha' : '✅ Montada na ficha'}{destino ? ` · ${destino.pagina} › ${destino.local}` : ''}</span>
                        {podeAplicar && <button type="button" className="sexta-chip-btn" disabled={ocupado} onClick={() => executar(ctx.desfazerProposta)} title={proposta.gravado.npc ? 'Apaga o NPC da mesa e deixa o cartão aberto para ajustar' : noSupremo ? (edicao ? 'Devolve o modelo ao que era e deixa o cartão aberto para ajustar' : 'Tira o modelo do Grimório Supremo e deixa o cartão aberto para ajustar') : edicao ? 'Devolve o item ao que era e deixa o cartão aberto para ajustar' : 'Tira da ficha e deixa o cartão aberto para ajustar'}>↩️ Desfazer</button>}
                    </>
                ) : estado !== 'nova' ? (
                    <span className="sexta-criacao-estado">{ESTADO_PROPOSTA[estado] || estado}</span>
                ) : (
                    <>
                        {podeAplicar && <button type="button" className="sexta-chip-btn verde" disabled={ocupado} onClick={montar}>{noSupremo ? (edicao ? '📚 Aplicar no Supremo' : '📚 Gravar no Supremo') : edicao ? '✏️ Aplicar edição' : (naFicha ? '🛠️ Montar na ficha' : proposta.tipo === 'npc' ? '👹 Criar na mesa' : '✅ Aplicar')}</button>}
                        {podeEnviar && <button type="button" className="sexta-chip-btn azul" disabled={ocupado} onClick={() => executar(ctx.enviarPropostaParaAprovacao)}>📨 Enviar para aprovação</button>}
                        {!podeAplicar && !podeEnviar && <span className="sexta-criacao-estado">Só o Mestre pode aplicar isto.</span>}
                        <button type="button" className="sexta-chip-btn" disabled={ocupado} onClick={() => ctx.descartarProposta(msgIdx, proposta.id)}>Descartar</button>
                    </>
                )}
            </div>
        </div>
    );
}

// ✍️ Cartão que a Sexta-Feira acabou de preparar, mostrado enquanto ela ainda escreve a resposta: as linhas entram uma
// a uma. Os botões (Montar, Enviar, Descartar) chegam quando a resposta termina, no cartão de verdade.
function CartaoEscrevendo({ proposta, meuNome }) {
    const titulo = proposta.tipo === 'tierlist' ? 'Tier List' : (proposta.objeto?.nome || 'Sem nome');
    const naMinhaFicha = TIPOS_RASCUNHO.includes(proposta.tipo) && sanitizarNome(proposta.alvo || meuNome || '') === sanitizarNome(meuNome || '');
    return (
        <div className="sexta-criacao sexta-criacao-nova sexta-criacao-montando sexta-criacao-escrevendo">
            <div className="sexta-criacao-topo">
                <span className="sexta-criacao-tipo">{proposta.edicao ? '✏️ Edição ·' : '🛠️'} {ROTULO_TIPO[proposta.tipo] || proposta.tipo}</span>
                <strong className="sexta-criacao-nome">{titulo}</strong>
                {proposta.versao > 1 && <span className="sexta-criacao-versao" title="Versão ajustada na conversa">v{proposta.versao}</span>}
                {proposta.alvo && <span className="sexta-criacao-alvo">para {proposta.alvo}</span>}
            </div>
            <div className="sexta-criacao-montando-aviso" aria-live="polite">{proposta.edicao ? '✏️' : '✍️'} {naMinhaFicha ? (proposta.edicao ? 'Mostrando a edição na sua ficha…' : 'Escrevendo o rascunho na sua ficha…') : 'Preparando o cartão…'}</div>
            {proposta.edicao
                ? <MudancasDaEdicao edicao={proposta.edicao} />
                : <DetalhesCriacao tipo={proposta.tipo} objeto={proposta.objeto} avisos={proposta.avisos} />}
        </div>
    );
}

// 📥 Pedidos de criação dos jogadores esperando o Mestre (painel lateral).
function PendentesMestre() {
    const ctx = useAIForm();
    const [aberto, setAberto] = useState(null);
    const [ocupado, setOcupado] = useState(null);
    // ✏️ Pedido de edição: o antes → depois vem da ficha de verdade, nunca do que o pedido diz (core/pedidoEdicao.js).
    const meuNomeLoja = useStore(s => s.meuNome);
    const minhaFicha = useStore(s => s.minhaFicha);
    const personagens = useStore(s => s.personagens);
    if (!ctx || !ctx.isMestre) return null;
    const edicaoVerificada = (p) => verificarPedidoDeEdicao(p, fichaDoAlvo({ meuNome: meuNomeLoja, minhaFicha, personagens }, p.alvo));
    const pedidos = Object.entries(ctx.sextaFeiraPendentes || {})
        .filter(([, p]) => p && p.objeto)
        .sort(([, a], [, b]) => (Number(a.em) || 0) - (Number(b.em) || 0));
    if (pedidos.length === 0) return null;
    const agir = async (fn, id) => { setOcupado(id); try { await fn(id); } finally { setOcupado(null); } };
    return (
        <div className="sexta-painel-bloco sexta-pendentes">
            <div className="sexta-painel-titulo">📥 Pedidos dos jogadores ({pedidos.length})</div>
            {pedidos.map(([id, p]) => (
                <div key={id} className="sexta-pendente">
                    <button type="button" className="sexta-pendente-cabecalho" onClick={() => setAberto(aberto === id ? null : id)} aria-expanded={aberto === id}>
                        <strong>{p.objeto.nome}</strong>
                        <small>{p.edicao ? '✏️ Edição · ' : ''}{ROTULO_TIPO[p.tipo] || p.tipo} · {p.solicitante}{p.alvo && p.alvo !== p.solicitante ? ` → ${p.alvo}` : ''}</small>
                    </button>
                    {aberto === id && (p.edicao
                        ? <EdicaoDoPedido verificada={edicaoVerificada(p)} />
                        : <DetalhesCriacao tipo={p.tipo} objeto={p.objeto} avisos={p.avisos} />)}
                    <div className="sexta-criacao-acoes">
                        <button type="button" className="sexta-chip-btn verde" disabled={ocupado === id} onClick={() => agir(ctx.aprovarPendente, id)}>✅ Aprovar</button>
                        <button type="button" className="sexta-chip-btn vermelho" disabled={ocupado === id} onClick={() => agir(ctx.recusarPendente, id)}>❌ Recusar</button>
                    </div>
                </div>
            ))}
        </div>
    );
}

// 📦 Vários cartões novos na mesma resposta (lote): um botão para aprovar todos de uma vez. Cada um segue o caminho
// do próprio cartão (monta direto ou vai para o Mestre); o que não pode nem um nem outro fica para o cartão dele.
function AprovarTodos({ propostas, msgIdx }) {
    const ctx = useAIForm();
    const [ocupado, setOcupado] = useState(false);
    const novasLista = propostas.filter(p => p && (p.estado || 'nova') === 'nova');
    const novas = novasLista.length;
    // Jogador sem nada para montar direto: o botão só envia ao Mestre.
    const algumDireto = !!ctx && novasLista.some(p => (typeof ctx.podeAplicar === 'function' ? ctx.podeAplicar(p) : !!ctx.isMestre));
    const aprovar = useCallback(async () => {
        if (!ctx || typeof ctx.aprovarTodasPropostas !== 'function') return;
        setOcupado(true);
        try { await ctx.aprovarTodasPropostas(msgIdx); } finally { setOcupado(false); }
    }, [ctx, msgIdx]);
    if (novas < 2 || !ctx || typeof ctx.aprovarTodasPropostas !== 'function') return null;
    return (
        <div className="sexta-aprovar-todos">
            <button type="button" className="sexta-chip-btn verde" disabled={ocupado || ctx.carregando} onClick={aprovar}>
                {ocupado ? '⏳ Um momento…' : algumDireto ? `✅ Aprovar todos (${novas})` : `📨 Enviar todos ao Mestre (${novas})`}
            </button>
            <small>{algumDireto ? 'Monta na ficha o que você pode aplicar; o resto vai para o Mestre aprovar.' : 'Cada cartão vai para o Mestre aprovar.'}</small>
        </div>
    );
}

// 📋 Instrução para criar o NPC em outra IA (core/npcGuiado.js). Sem acesso à área de transferência, o texto aparece para copiar à mão.
function CopiarInstrucao({ criacao }) {
    const [estado, setEstado] = useState('');
    const texto = useMemo(() => (criacao && criacao.tipo !== 'npc' ? montarPromptCriacao(criacao) : montarPromptNpc(criacao?.dados)), [criacao]);
    const copiar = useCallback(async () => {
        try { await navigator.clipboard.writeText(texto); setEstado('copiado'); } catch (e) { setEstado('manual'); }
    }, [texto]);
    return (
        <>
            <button type="button" className="sexta-chip-btn azul" onClick={copiar}>{estado === 'copiado' ? '✅ Copiada' : '📋 Copiar instrução'}</button>
            {estado === 'manual' && <textarea className="input-neon sexta-msg-instrucao" readOnly aria-label="Instrução para a outra IA" value={texto} onFocus={e => e.target.select()} />}
        </>
    );
}

function MensagemChat({ msg, meuNome, ultima, msgIdx }) {
    const ctx = useAIForm();
    const papel = msg.role === 'user' ? 'user' : msg.role === 'erro' ? 'erro' : 'ai';
    // 🎭 Quem respondeu (core/personasIA.js); mensagens antigas, sem persona, são da Sexta-Feira.
    const nomeIA = dadosDaPersona(msg.persona).rotulo;
    const rotulo = papel === 'user' ? meuNome?.toUpperCase() : papel === 'erro' ? (msg.tipo === 'sem-resposta' ? nomeIA : 'ERRO') : (msg.tipo === 'resumo' ? `${nomeIA} · RESUMO DE SESSÃO` : nomeIA);
    return (
        <div className={`sexta-msg sexta-msg-${papel}`}>
            <div className="sexta-msg-balao">
                <div className="sexta-msg-rotulo">{rotulo}</div>
                {papel === 'ai' ? <MarkdownSexta texto={msg.texto} /> : papel === 'erro' && msg.tipo === 'sem-resposta' ? <MarkdownSexta texto={msg.texto} /> : <div className="sexta-msg-texto">{msg.texto}</div>}
                {papel === 'erro' && msg.tipo === 'sem-chave' && ctx && ctx.abrirConfigDaChave && (
                    <button type="button" className="sexta-chip-btn sexta-msg-chave" onClick={ctx.abrirConfigDaChave}>🔑 Pôr a chave neste aparelho</button>
                )}
                {papel === 'erro' && msg.tipo !== 'sem-chave' && ultima && ctx && (
                    <button type="button" className="sexta-chip-btn vermelho sexta-msg-retry" onClick={ctx.tentarDeNovo} disabled={ctx.carregando}>↻ Tentar de novo</button>
                )}
            </div>
            {(papel === 'ai' || msg.tipo === 'sem-resposta') && ultima && ctx && (msg.copiar || (Array.isArray(msg.opcoes) && msg.opcoes.length > 0)) && (
                <div className="sexta-msg-opcoes" role="group" aria-label="Respostas rápidas">
                    {msg.copiar && <CopiarInstrucao criacao={msg.criacao} />}
                    {(msg.opcoes || []).map(o => <button key={o} type="button" className="sexta-chip-btn" disabled={ctx.carregando} onClick={() => ctx.enviarMensagem(o)}>{o}</button>)}
                </div>
            )}
            {papel === 'ai' && Array.isArray(msg.propostas) && <AprovarTodos propostas={msg.propostas} msgIdx={msgIdx} />}
            {papel === 'ai' && Array.isArray(msg.propostas) && msg.propostas.map(p => (
                <CartaoProposta key={p.id} proposta={p} msgIdx={msgIdx} />
            ))}
            {papel === 'ai' && (
                <div className="sexta-msg-rodape">
                    <BotaoOuvir texto={msg.texto} persona={msg.persona} />
                    {msg.local && <span className="sexta-msg-local" title="Respondida pelo próprio sistema, sem usar a IA">⚡ na hora</span>}
                    {msg.local === 'consulta' && ultima && ctx?.iaConfigurada && !ctx.preferencias?.soLocal && typeof ctx.perguntarAIA === 'function' && (
                        <button type="button" className="sexta-chip-btn" onClick={ctx.perguntarAIA} disabled={ctx.carregando} title="Não era isso? Refaz a pergunta com a IA">🧠 Perguntar à IA</button>
                    )}
                    <AcoesMensagemIA msg={msg} />
                </div>
            )}
        </div>
    );
}

// ⚡ Perguntas prontas (um clique envia). O Mestre tem as dele.
function AtalhosChat() {
    const ctx = useAIForm();
    const faixaRef = useRef(null);
    // Esmaecido só do lado que ainda tem atalho escondido.
    const marcarPontas = useCallback(() => {
        const faixa = faixaRef.current;
        if (!faixa) return;
        const sobra = faixa.scrollWidth - faixa.clientWidth;
        faixa.dataset.maisEsquerda = faixa.scrollLeft > 2 ? '1' : '0';
        faixa.dataset.maisDireita = sobra - faixa.scrollLeft > 2 ? '1' : '0';
    }, []);
    // Uma faixa só, que rola de lado com a roda do mouse. O ouvinte não é passivo para a roda não rolar a gaveta junto.
    useEffect(() => {
        const faixa = faixaRef.current;
        if (!faixa) return undefined;
        const aoRolar = (e) => {
            if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || faixa.scrollWidth <= faixa.clientWidth) return;
            const antes = faixa.scrollLeft;
            faixa.scrollLeft += e.deltaY;
            if (faixa.scrollLeft !== antes) e.preventDefault();
        };
        faixa.addEventListener('wheel', aoRolar, { passive: false });
        marcarPontas();
        const observador = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(marcarPontas) : null;
        if (observador) observador.observe(faixa);
        return () => { faixa.removeEventListener('wheel', aoRolar); if (observador) observador.disconnect(); };
    }, [marcarPontas, ctx?.isMestre]);
    if (!ctx) return null;
    const atalhos = ctx.isMestre ? ATALHOS_MESTRE : ATALHOS_JOGADOR;
    return (
        <div className="sexta-atalhos" role="group" aria-label="Perguntas rápidas" ref={faixaRef} onScroll={marcarPontas}>
            {atalhos.map(a => {
                // "📊 Visão geral da mesa" → ícone e texto separados (o ícone fica num círculo).
                const [icone, ...resto] = a.rotulo.split(' ');
                return (
                    <button key={a.rotulo} type="button" className="sexta-atalho" onClick={() => ctx.enviarMensagem(a.texto)} disabled={ctx.carregando} title={a.texto}>
                        <span className="sexta-atalho-icone" aria-hidden="true">{icone}</span>{' '}
                        <span className="sexta-atalho-texto">{resto.join(' ')}</span>
                    </button>
                );
            })}
        </div>
    );
}

const ALTURA_MAX_CAMPO = 180;
const ROTULO_TIPO_MENCAO = { cena: '🗺️ cena', personagem: '🧑 personagem', npc: '👾 NPC', arco: '📜 arco' };

// Campo de mensagem com menções: "@" abre a lista de personagens, NPCs, arcos e a cena atual.
function CampoMensagem() {
    const ctx = useAIForm();
    const campoRef = useRef(null);
    const [mencao, setMencao] = useState(null);
    const carregandoCtx = !!ctx?.carregando;
    // Depois que a resposta chega, o cursor volta pro campo (ele fica desabilitado enquanto ela escreve).
    useEffect(() => { if (!carregandoCtx && campoRef.current && document.activeElement === document.body) campoRef.current.focus(); }, [carregandoCtx]);
    // O campo cresce com o texto (até ALTURA_MAX_CAMPO) e volta a uma linha quando esvazia.
    const textoAtual = ctx ? ctx.mensagem : '';
    const ajustarAltura = useCallback(() => {
        const el = campoRef.current;
        if (!el) return;
        el.style.height = 'auto';
        // scrollHeight não conta a borda (box-sizing: border-box): soma para o texto não ficar cortado.
        const borda = el.offsetHeight - el.clientHeight;
        el.style.height = `${Math.min(el.scrollHeight + borda, ALTURA_MAX_CAMPO)}px`;
    }, []);
    useEffect(() => { ajustarAltura(); }, [textoAtual, ajustarAltura]);
    // A gaveta abriu ou mudou de largura: a altura certa muda junto.
    useEffect(() => {
        const el = campoRef.current;
        if (!el || typeof ResizeObserver === 'undefined') return undefined;
        let largura = el.clientWidth;
        const observador = new ResizeObserver(() => { if (el.clientWidth !== largura) { largura = el.clientWidth; ajustarAltura(); } });
        observador.observe(el);
        return () => observador.disconnect();
    }, [ajustarAltura]);
    if (!ctx) return null;
    const { mensagem, setMensagem, handleKeyDown, carregando, alvosMencao } = ctx;
    const opcoes = mencao ? filtrarAlvosMencao(alvosMencao, mencao.termo) : [];
    const aberta = !!mencao && opcoes.length > 0;
    const indice = aberta ? Math.min(mencao.indice, opcoes.length - 1) : 0;

    const atualizarMencao = (texto, cursor) => {
        const achada = detectarMencaoAtiva(texto, cursor);
        setMencao(achada ? { ...achada, cursor, indice: 0 } : null);
    };
    const escolher = (alvo) => {
        const { texto, cursor } = aplicarMencao(mensagem, mencao.inicio, mencao.cursor, alvo.rotulo);
        setMensagem(texto);
        setMencao(null);
        requestAnimationFrame(() => {
            const el = campoRef.current;
            if (el) { el.focus(); el.setSelectionRange(cursor, cursor); }
        });
    };
    const aoTeclar = (e) => {
        if (aberta) {
            if (e.key === 'ArrowDown') { e.preventDefault(); setMencao({ ...mencao, indice: (indice + 1) % opcoes.length }); return; }
            if (e.key === 'ArrowUp') { e.preventDefault(); setMencao({ ...mencao, indice: (indice - 1 + opcoes.length) % opcoes.length }); return; }
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); escolher(opcoes[indice]); return; }
            if (e.key === 'Escape') { e.preventDefault(); setMencao(null); return; }
        }
        handleKeyDown(e);
    };

    return (
        <div className="sexta-campo">
            {aberta && (
                <ul id="sexta-lista-mencoes" className="sexta-mencoes" role="listbox" aria-label="Mencionar">
                    {opcoes.map((alvo, i) => (
                        <li key={`${alvo.tipo}-${alvo.rotulo}-${i}`} id={`sexta-mencao-${i}`} role="option" aria-selected={i === indice}
                            className={`sexta-mencao${i === indice ? ' ativa' : ''}`}
                            onMouseDown={(e) => { e.preventDefault(); escolher(alvo); }}>
                            <span>@{alvo.rotulo}</span>
                            <small>{ROTULO_TIPO_MENCAO[alvo.tipo] || alvo.tipo}{alvo.capitulo ? ` · ${alvo.capitulo}` : ''}</small>
                        </li>
                    ))}
                </ul>
            )}
            <textarea
                ref={campoRef}
                className="input-neon sexta-campo-texto"
                placeholder="Fale com a Sexta… (@ menciona)"
                aria-label="Mensagem para a Sexta-Feira"
                aria-expanded={aberta}
                aria-controls={aberta ? 'sexta-lista-mencoes' : undefined}
                aria-activedescendant={aberta ? `sexta-mencao-${indice}` : undefined}
                value={mensagem}
                onChange={e => { setMensagem(e.target.value); atualizarMencao(e.target.value, e.target.selectionStart); }}
                rows={1}
                onKeyDown={aoTeclar}
                onClick={e => atualizarMencao(e.target.value, e.target.selectionStart)}
                onBlur={() => setMencao(null)}
                disabled={carregando}
            />
        </div>
    );
}

// 🎤 Pergunta por voz. Dois jeitos de ouvir (core/ditadoVoz.js):
//   - 'navegador': o reconhecimento de voz do Chrome/Edge (mostra o texto enquanto você fala);
//   - 'gemini': no app desktop (onde o do navegador não existe de verdade) ou se ele falhou com "network":
//     a Sexta grava até você parar de falar e o Gemini transcreve com a chave da mesa.
// Clique para falar; ao terminar a frase (ou clicar de novo) o texto é enviado e a resposta é lida em voz alta.
// Com um arquivo anexado, o texto só vai para o campo (o envio fica com você).
function BotaoMicrofone() {
    const ctx = useAIForm();
    // 📞 A chamada é do app inteiro (services/chamadaSexta.js): este botão só mostra o estado e manda os comandos.
    // Assim ela continua quando a Sexta-Feira troca de aba ou a conversa passa da aba Oráculo para a gaveta.
    const chamada = useSyncExternalStore(assinarChamada, lerChamada, lerChamada);
    const ctxRef = useRef(ctx);
    ctxRef.current = ctx;
    // Este chat é por onde a chamada envia o que foi falado (o último chat na tela vale).
    useEffect(() => registrarConversa(() => ctxRef.current), []);
    // Uma resposta digitada terminou: na chamada, o microfone volta a ouvir.
    const carregandoAgora = !!ctx?.carregando;
    useEffect(() => { if (!carregandoAgora) retomarChamada(); }, [carregandoAgora]);
    if (!ctx || !podeOuvir(ctx.iaConfigurada)) return null;

    const { ouvindo, transcrevendo, falando, emChamada } = chamada;
    const rotulo = transcrevendo ? 'Transcrevendo o que você falou' : ouvindo ? 'Parar de ouvir e enviar' : falando ? 'Interromper a Sexta-Feira e falar' : 'Falar com a Sexta-Feira';
    const statusChamada = emChamada ? statusDaChamada(chamada) : '';
    const rotuloChamada = emChamada ? 'Desligar a chamada com a Sexta-Feira' : 'Modo conversa: falar com a Sexta-Feira como numa call';
    const textoAvulso = transcrevendo ? '✍️ Transcrevendo...' : ouvindo ? `🎤 ${chamada.parcial || 'Ouvindo... (pare de falar para enviar)'}` : '';
    return (
        <div className="sexta-mic">
            {(statusChamada || textoAvulso) && (
                <div className="sexta-mic-parcial" aria-live="polite">{statusChamada || textoAvulso}</div>
            )}
            <button type="button" className={`sexta-ferramenta sexta-mic-btn${ouvindo ? ' ouvindo' : ''}`}
                onClick={ouvindo ? pararEEnviar : falando ? interromperEOuvir : comecarAOuvir} disabled={transcrevendo || (!ouvindo && !falando && ctx.carregando)}
                title={rotulo} aria-label={rotulo}>{falando && !ouvindo ? '🔇' : '🎤'}</button>
            <button type="button" className={`sexta-ferramenta sexta-mic-btn sexta-chamada-btn${emChamada ? ' em-chamada' : ''}`}
                onClick={alternarChamada} aria-pressed={emChamada} title={rotuloChamada} aria-label={rotuloChamada}>📞</button>
        </div>
    );
}

const ESTADOS_SEXTA = {
    pensando: { rotulo: 'Pensando...', icone: '🧠' },
    combate: { rotulo: 'Modo combate', icone: '⚔️' },
    pronta: { rotulo: 'Pronta', icone: '💠' },
    offline: { rotulo: 'Sem chave', icone: '💤' },
};

// 🛰️ Painel ao lado do chat: estado da Sexta-Feira, o que ela está "vendo" e as fontes ligadas.
function PainelContextoSexta() {
    const ctx = useAIForm();
    const minhaFicha = useStore(s => s.minhaFicha);
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);
    const resumoTurno = useStore(s => s.resumoTurnoMapa);
    const cenario = useStore(s => s.cenario);
    const meuNome = ctx?.meuNome;
    const persona = useStore(s => personaAtiva({ isMestre: s.isMestre, escolhida: s.personaIAEscolhida }));
    const setPersona = useStore(s => s.setPersonaIAEscolhida);
    const minhaVisao = useMemo(() => {
        if (!minhaFicha) return null;
        try { return resumoFichaDetalhado(meuNome, minhaFicha, { divisorPoderMesa, meuNome, cenario, isMestre: ctx?.isMestre === true }); } catch (e) { return null; }
    }, [minhaFicha, meuNome, divisorPoderMesa, cenario, ctx?.isMestre]);
    if (!ctx) return null;
    const { isMestre, carregando, iaConfigurada, preferencias, alternarPreferencia, arcoAtivoObj, capituloAtivoObj, sextaFeiraMemoria } = ctx;
    const dadosPersona = dadosDaPersona(persona);

    const ordem = Array.isArray(resumoTurno?.ordem) ? resumoTurno.ordem : [];
    const emCombate = ordem.length > 0;
    const vezDe = emCombate ? ordem[((Number(resumoTurno.turnoAtualIndex) || 0) % ordem.length + ordem.length) % ordem.length]?.nome : null;
    const cena = cenario?.lista?.[cenario?.ativa]?.nome || '';
    const estado = !iaConfigurada ? 'offline' : carregando ? 'pensando' : emCombate ? 'combate' : 'pronta';
    const totalMemoria = Object.values(sextaFeiraMemoria || {}).filter(f => f && f.texto && (isMestre || !f.soMestre)).length;
    const uso = usoDeHoje();
    const semCotaAte = cotaVoltaEm(ctx.sextaFeiraConfig?.chaveGemini);
    const fontes = [
        { chave: 'lore', rotulo: '📜 Lore', dica: 'Trechos dos Registros ligados à pergunta' },
        { chave: 'mesa', rotulo: '🛠️ Dados da mesa', dica: 'Fichas, combate, feed, Árvore e simulações' },
        { chave: 'memoria', rotulo: '📌 Memória', dica: 'Fatos que o Mestre mandou lembrar' },
        { chave: 'voz', rotulo: '🔊 Voz', dica: 'Ler as respostas em voz alta' },
        { chave: 'soLocal', rotulo: '⚡ Só local', dica: 'Responde só com o que está no sistema, na hora e sem usar a IA (não cria nem conversa livre). A voz e o microfone escolhidos continuam como estão' },
        { chave: 'confirmarAcoes', rotulo: '✅ Confirmar ações', dica: 'Pergunta antes de mexer na ficha (ligar poder, gastar energia, dano, cura, estados, turno). Desligado, ela faz na hora; "desfazer" continua valendo' },
    ];

    return (
        <aside className="sexta-painel">
            <div className={`sexta-avatar sexta-avatar-${estado} sexta-avatar-persona-${persona}`}>
                <div className="sexta-avatar-orbe" aria-hidden="true">{estado === 'pronta' ? dadosPersona.icone : ESTADOS_SEXTA[estado].icone}</div>
                <div>
                    <div className="sexta-avatar-nome">{dadosPersona.rotulo}</div>
                    <div className="sexta-avatar-estado">{ESTADOS_SEXTA[estado].rotulo}</div>
                </div>
            </div>
            {isMestre && (
                <div className="sexta-persona-escolha" role="group" aria-label="Com qual IA falar">
                    {IDS_PERSONAS.map(id => (
                        <button key={id} type="button" className={`sexta-fonte${persona === id ? ' ligada' : ''}`} aria-pressed={persona === id} onClick={() => setPersona(id)} disabled={carregando}>
                            {PERSONAS[id].icone} {PERSONAS[id].nome}
                        </button>
                    ))}
                </div>
            )}

            <PendentesMestre />

            <div className="sexta-painel-bloco sexta-painel-visao">
                <div className="sexta-painel-titulo">👁️ O que ela está vendo</div>
                <div className="sexta-painel-linha"><span>Você</span><strong>{meuNome} · {isMestre ? 'Mestre' : 'Jogador'}</strong></div>
                {minhaVisao && (
                    <>
                        <div className="sexta-painel-linha"><span>Poder</span><strong>{Number(minhaVisao.poderCalculado || 0).toLocaleString('pt-BR')}</strong></div>
                        <div className="sexta-painel-linha"><span>Fadiga</span><strong>{minhaVisao.fadigaPorcentagem}%</strong></div>
                        {minhaVisao.vitais?.vida && <div className="sexta-painel-linha"><span>Vida</span><strong>{minhaVisao.vitais.vida.porcentagem}%</strong></div>}
                    </>
                )}
                <div className="sexta-painel-linha"><span>Combate</span><strong>{emCombate ? `vez de ${vezDe}` : 'nenhum'}</strong></div>
                {cena && <div className="sexta-painel-linha"><span>Cena</span><strong>{cena}</strong></div>}
                {arcoAtivoObj && <div className="sexta-painel-linha"><span>Arco</span><strong>{capituloAtivoObj?.titulo ? `${capituloAtivoObj.titulo} › ` : ''}{arcoAtivoObj.titulo}</strong></div>}
                <div className="sexta-painel-linha"><span>Memória</span><strong>{totalMemoria} fato(s)</strong></div>
            </div>

            <div className="sexta-painel-bloco">
                <div className="sexta-painel-titulo">🎚️ Fontes</div>
                <div className="sexta-fontes">
                    {fontes.map(f => (
                        <button key={f.chave} type="button" className={`sexta-fonte${preferencias[f.chave] ? ' ligada' : ''}`} onClick={() => alternarPreferencia(f.chave)} title={f.dica} aria-pressed={!!preferencias[f.chave]}>
                            {f.rotulo}
                        </button>
                    ))}
                </div>
            </div>

            <div className="sexta-painel-bloco" title="Pedidos ao Gemini feitos por este aparelho hoje. Uma pergunta pode gastar mais de um.">
                <div className="sexta-painel-titulo">🧠 IA usada hoje</div>
                {uso.itens.map(i => <div key={i.rotulo} className="sexta-painel-linha"><span>{i.rotulo}</span><strong>{i.n}</strong></div>)}
                {!uso.total && <div className="sexta-painel-linha"><span>Nenhum pedido</span></div>}
                {semCotaAte > 0 && <div className="sexta-painel-linha"><span>⏳ Cota acabou</span><strong>volta {quandoVolta(semCotaAte)}</strong></div>}
            </div>
        </aside>
    );
}

export function AIChat() {
    const ctx = useAIForm();
    const persona = useStore(s => personaAtiva({ isMestre: s.isMestre, escolhida: s.personaIAEscolhida }));
    if (!ctx) return FALLBACK;
    const nomePersona = dadosDaPersona(persona);
    const { chatRef, historico, meuNome, carregando, enviarMensagem, arquivoTexto, nomeArquivo, setArquivoTexto, setNomeArquivo, fileInputRef, handleArquivoSelecionado, limparChat, respostaParcial, propostasParciais, mensagem, verTela, setVerTela, podeVerTela, anexoCompleto, escolherPartesDoAnexo, progressoSexta, guardarReferencia } = ctx;
    // 📑 O anexo inteiro (antes do corte), quando ainda é o mesmo do chip.
    const anexoInteiro = anexoCompleto && anexoCompleto.nome === nomeArquivo ? anexoCompleto : null;
    const comTela = !!(podeVerTela && verTela);
    const podeEnviar = !carregando && (mensagem.trim() || arquivoTexto || comTela);
    // ↻ Um recado que chega depois de um erro não esconde o "Tentar de novo".
    let idxUltimaSemRecado = historico.length - 1;
    while (idxUltimaSemRecado >= 0 && historico[idxUltimaSemRecado]?.tipo === 'recado') idxUltimaSemRecado--;

    return (
        <div className="sexta-chat-layout">
            <div className="sexta-chat-coluna">
                <div className="sexta-chat-topo">
                    <span className="sexta-chat-memoria">📡 Memória Neural Ativa para: {meuNome}</span>
                    <div className="sexta-chat-topo-acoes">
                        {ctx.confianca === 'total' && (
                            <button type="button" className={`sexta-chat-protocolo${ctx.preferencias?.protocoloTotal ? ' ligado' : ''}`}
                                onClick={() => ctx.alternarPreferencia('protocoloTotal')} aria-pressed={!!ctx.preferencias?.protocoloTotal}
                                title="⚡ Protocolo total: o que você pode aplicar entra na ficha sozinho quando ela termina de responder (com ↩️ Desfazer no cartão)">
                                ⚡ Protocolo total
                            </button>
                        )}
                        {typeof ctx.definirRaciocinio === 'function' && (
                            <label className="sexta-chat-raciocinio" title={DICAS_RACIOCINIO[ctx.preferencias?.raciocinio || 'auto']}>
                                <span className="sexta-visualmente-oculto">Raciocínio da Sexta-Feira</span>
                                <select value={ctx.preferencias?.raciocinio || 'auto'} onChange={e => ctx.definirRaciocinio(e.target.value)} disabled={carregando}>
                                    {NIVEIS_RACIOCINIO.map(n => <option key={n} value={n}>{ROTULOS_RACIOCINIO[n]}</option>)}
                                </select>
                            </label>
                        )}
                        <ResumirSessaoMestre />
                        {historico.length > 0 && (
                            <button onClick={limparChat} className="sexta-chat-limpar" title="Zerar a conversa com a IA">🗑️ Limpar Memória</button>
                        )}
                    </div>
                </div>

                <div ref={chatRef} className="def-box sexta-chat-mensagens" aria-live="polite">
                    {historico.length === 0 && respostaParcial === null && <div className="sexta-chat-vazio">{persona === 'bb' ? 'A BB-chan assumiu o terminal, Senpai.' : 'A Sexta-Feira está online e pronta para ajudar.'} Experimente um atalho abaixo ou mencione alguém com @.</div>}
                    {historico.map((msg, i) => (
                        <MensagemChat key={i} msg={msg} meuNome={meuNome} ultima={i === idxUltimaSemRecado} msgIdx={i} />
                    ))}
                    {carregando && (
                        <div className="sexta-msg sexta-msg-ai">
                            <div className="sexta-msg-balao sexta-msg-escrevendo">
                                <div className="sexta-msg-rotulo">{nomePersona.rotulo}</div>
                                <BarraProgressoSexta progresso={progressoSexta} />
                                {respostaParcial ? <MarkdownSexta texto={respostaParcial} /> : <div className="sexta-msg-texto sexta-pensando">Consultando os dados da mesa<span className="sexta-reticencias" /></div>}
                                {(propostasParciais || []).length > 0 && (
                                    <div className="sexta-msg-propostas">
                                        {propostasParciais.map(p => <CartaoEscrevendo key={p.id} proposta={p} meuNome={meuNome} />)}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <AtalhosChat />

                <div className="sexta-envio">
                    {nomeArquivo && (
                        <div className="sexta-anexo">
                            <span>📄 {nomeArquivo}{anexoInteiro && anexoInteiro.escolha ? ` · ✂️ ${anexoInteiro.escolha.escolhidos} de ${anexoInteiro.escolha.total} seções` : ''}{anexoInteiro && arquivoTexto.length > MAX_CHARS_ANEXO ? ' · ainda cortado no limite' : ''}</span>
                            {anexoInteiro && typeof guardarReferencia === 'function' && <BotaoGuardarReferencia key={`${anexoInteiro.nome}:${anexoInteiro.texto.length}`} texto={anexoInteiro.texto} abas={anexoInteiro.abas} nome={meuNome} guardar={guardarReferencia} dialogos={ctx.dialogos} />}
                            <button onClick={() => { setArquivoTexto(''); setNomeArquivo(''); }} className="sexta-anexo-remover" title="Remover arquivo" aria-label="Remover arquivo">✕</button>
                        </div>
                    )}
                    {nomeArquivo && anexoInteiro && typeof escolherPartesDoAnexo === 'function' && (
                        <SeletorBlocosTexto texto={anexoInteiro.texto} onAplicar={escolherPartesDoAnexo} rotuloAplicar="✂️ Mandar só as marcadas" desativado={carregando}
                            aviso={anexoInteiro.texto.length > MAX_CHARS_ANEXO ? `O arquivo inteiro passa de ${MAX_CHARS_ANEXO.toLocaleString('pt-BR')} caracteres: sem escolher, só o começo vai para a Sexta-Feira.` : ''} />
                    )}
                    {comTela && (
                        <div className="sexta-anexo sexta-anexo-tela">
                            <span>👁️ A próxima mensagem leva uma foto da sua tela (sem esta gaveta).</span>
                            <button onClick={() => setVerTela(false)} className="sexta-anexo-remover" title="Não mandar a tela" aria-label="Não mandar a tela">✕</button>
                        </div>
                    )}
                    {/* ✍️ Compositor: o campo ocupa a largura toda; ferramentas e Enviar numa barra embaixo (cabe na gaveta). */}
                    <div className={`sexta-compositor${carregando ? ' ocupado' : ''}`}>
                        <CampoMensagem />
                        <div className="sexta-compositor-barra">
                            <div className="sexta-compositor-ferramentas">
                                <input type="file" ref={fileInputRef} accept=".pdf,.docx,.txt,.md" onChange={handleArquivoSelecionado} className="sexta-arquivo-oculto" tabIndex={-1} aria-hidden="true" />
                                <button type="button" className={`sexta-ferramenta sexta-envio-anexar${nomeArquivo ? ' com-anexo' : ''}`} onClick={() => fileInputRef.current?.click()} title="Anexar PDF, DOCX, TXT ou MD" aria-label="Anexar PDF, DOCX, TXT ou MD">📎</button>
                                {podeVerTela && (
                                    <button type="button" className={`sexta-ferramenta sexta-envio-anexar sexta-envio-tela${comTela ? ' com-anexo' : ''}`} onClick={() => setVerTela(!verTela)}
                                        title="Mostrar a tela para a Sexta-Feira" aria-label="Mostrar a tela para a Sexta-Feira" aria-pressed={comTela}>👁️</button>
                                )}
                                <BotaoMicrofone />
                            </div>
                            <span className="sexta-compositor-dica" aria-hidden="true">Enter envia · Shift+Enter quebra a linha</span>
                            <button type="button" className="sexta-envio-btn" onClick={enviarMensagem} disabled={!podeEnviar}>
                                <span>{carregando ? '...' : 'ENVIAR'}</span>
                                {!carregando && <span className="sexta-envio-seta" aria-hidden="true">➤</span>}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
            <PainelContextoSexta />
        </div>
    );
}
