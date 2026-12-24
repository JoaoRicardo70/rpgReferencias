// 📚 Sexta-Feira: Tier List, Registros (Lore, versões, lixeira) e a área central com as abas do Codex. Saiu de AISubComponents.jsx (que reexporta).
import { useEffect, useMemo, useState } from 'react';
import { useAIForm, TODOS_RANKS } from './AIFormContext';
import { buscarNosRegistros } from '../../core/sextaFeira';
import { ModalSexta } from './DialogosSexta';
import { falar } from '../../services/falaSexta';
import { LugarDoGravador } from './GravadorGlobal';
import AIArvoreGenealogica from './AIArvoreGenealogica';
import { FALLBACK } from './fallbackIA';
import { propsDeBotao } from '../shared/propsDeBotao';
import { AICapituladorHeader } from './AICapituladorHeader';
import { AIChat } from './AIChat';
import { AIConfig } from './AIConfig';

export function AITierList() {
    const ctx = useAIForm();
    if (!ctx) return FALLBACK;
    const { tierListAtiva, handleDragOver, handleDrop, handleDragStart, moverPersonagem, poolPersonagens, novoPersonagem, setNovoPersonagem, novoAvatar, setNovoAvatar, adicionarCustomizado, podeEditarRegistros } = ctx;

    return (
        <div className="def-box" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '20px' }}>
            <AICapituladorHeader />
            
            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '5px', paddingRight: '5px', marginBottom: '20px' }}>
                {TODOS_RANKS.map(rank => {
                    const personagensNesteRank = tierListAtiva.filter(p => p.rank === rank.id);
                    const isEmpty = personagensNesteRank.length === 0;

                    return (
                        <div key={rank.id} onDragOver={handleDragOver} onDrop={(e) => handleDrop(e, rank.id)} style={{ display: 'flex', background: 'rgba(0,0,0,0.4)', border: `1px dashed ${rank.cor}80`, borderRadius: '5px', minHeight: isEmpty ? '40px' : '65px', opacity: isEmpty ? 0.5 : 1, transition: 'all 0.2s' }}>
                            <div style={{ width: isEmpty ? '50px' : '80px', background: rank.cor, color: rank.text, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: isEmpty ? '1em' : '1.6em', fontWeight: 'bold', textShadow: '0 0 3px rgba(255,255,255,0.4)', transition: 'all 0.2s' }}>{rank.id}</div>
                            <div style={{ flex: 1, padding: '5px 10px', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                                {personagensNesteRank.map((pers, i) => (
                                    <div key={i} draggable={podeEditarRegistros} onDragStart={(e) => handleDragStart(e, pers)} style={{ cursor: podeEditarRegistros ? 'grab' : 'default', background: 'rgba(0,0,0,0.8)', padding: '5px 12px', borderRadius: '30px', border: `1px solid ${rank.cor}`, color: '#fff', fontSize: '0.9em', display: 'flex', gap: '10px', alignItems: 'center', boxShadow: `0 0 8px ${rank.cor}40` }}>
                                        {pers.avatar && <img src={pers.avatar} alt={pers.nome} style={{ width: '35px', height: '35px', borderRadius: '50%', objectFit: 'cover', border: `2px solid ${rank.cor}`, backgroundColor: '#222' }} onError={(e) => { e.target.style.display = 'none'; }} />}
                                        {pers.nome}
                                        {podeEditarRegistros && <span style={{ cursor: 'pointer', color: '#ff003c', fontSize: '1.4em', lineHeight: '0.5', paddingLeft: '5px' }} {...propsDeBotao(() => moverPersonagem(pers, 'pool'), 'Devolver ao Banco')} title="Devolver ao Banco">×</span>}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )
                })}
            </div>

            {podeEditarRegistros && (
            <div style={{ borderTop: '2px solid #333', paddingTop: '15px' }}>
                <div onDragOver={handleDragOver} onDrop={(e) => handleDrop(e, 'pool')} style={{ minHeight: '80px', background: 'rgba(0,0,0,0.3)', border: '2px dashed #555', borderRadius: '8px', padding: '15px', marginBottom: '15px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <h4 style={{ margin: 0, color: '#aaa' }}>📦 Banco de Entidades Expandido (Arraste para classificar)</h4>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                        {poolPersonagens.length === 0 && <span style={{ color: '#555', fontStyle: 'italic', fontSize: '0.9em' }}>Nenhum avatar ou transformação sobrando.</span>}
                        {poolPersonagens.map((pers, i) => (
                            <div key={i} draggable onDragStart={(e) => handleDragStart(e, pers)} style={{ cursor: 'grab', background: '#222', padding: '5px 15px', borderRadius: '20px', border: '1px solid #555', color: '#ccc', fontSize: '0.85em', display: 'flex', gap: '8px', alignItems: 'center' }}>
                                <img src={pers.avatar} alt={pers.nome} style={{ width: '25px', height: '25px', borderRadius: '50%', objectFit: 'cover' }} onError={(e) => { e.target.style.display = 'none'; }} />
                                {pers.nome}
                            </div>
                        ))}
                    </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <span style={{ color: '#666', fontSize: '0.8em', flex: '1 1 100%' }}>Criar entidade manual (NPCs sem ficha):</span>
                    <input className="input-neon" placeholder="Nome do Inimigo" value={novoPersonagem} onChange={(e) => setNovoPersonagem(e.target.value)} style={{ flex: '1 1 200px', padding: '8px', color: '#fff', borderColor: '#444' }} />
                    <input className="input-neon" placeholder="URL da Foto (opcional)" value={novoAvatar} onChange={(e) => setNovoAvatar(e.target.value)} style={{ flex: '1 1 200px', padding: '8px', color: '#fff', borderColor: '#444' }} />
                    <button className="btn-neon btn-blue" onClick={adicionarCustomizado} style={{ flex: 'none', width: 'auto', padding: '0 20px', height: '40px', margin: 0 }}>+ CRIAR NOVO</button>
                </div>
            </div>
            )}
        </div>
    );
}

function dataCurta(ms) {
    const d = new Date(Number(ms));
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

// 🕘 Versões do arco aberto: lista (mais nova primeiro), prévia e restaurar.
function VersoesArcoModal({ aoFechar }) {
    const ctx = useAIForm();
    const [versoes, setVersoes] = useState(null);
    const [selecionada, setSelecionada] = useState(null);
    const [erro, setErro] = useState('');
    const listar = ctx?.listarVersoesDoArcoAtivo;
    useEffect(() => {
        let ativo = true;
        if (!listar) return undefined;
        listar().then((lista) => { if (ativo) { setVersoes(lista); setSelecionada(lista[0] || null); } })
            .catch(() => { if (ativo) { setVersoes([]); setErro('Não foi possível carregar as versões.'); } });
        return () => { ativo = false; };
    }, [listar]);
    if (!ctx) return null;
    const restaurar = async () => {
        if (!selecionada) return;
        const ok = await ctx.dialogos.confirmar({ titulo: '🕘 Restaurar versão', mensagem: `Trocar o texto de "${ctx.arcoAtivoObj?.titulo}" pela versão de ${dataCurta(selecionada.em)}? O texto atual vira uma versão e pode ser recuperado.`, textoConfirmar: 'Restaurar' });
        if (!ok) return;
        if (ctx.restaurarVersao(selecionada)) { ctx.dialogos.avisar('✅ Versão restaurada.'); aoFechar(); }
    };
    return (
        <ModalSexta titulo={`🕘 Versões de "${ctx.arcoAtivoObj?.titulo || ''}"`} aoFechar={aoFechar} largura="larga"
            rodape={<><button type="button" className="btn-neon sexta-modal-btn" onClick={aoFechar}>Fechar</button><button type="button" className="btn-neon btn-green sexta-modal-btn" onClick={restaurar} disabled={!selecionada}>Restaurar esta versão</button></>}>
            {versoes === null && <p className="sexta-modal-mensagem">Carregando...</p>}
            {erro && <p className="sexta-modal-mensagem">{erro}</p>}
            {versoes && versoes.length === 0 && !erro && <p className="sexta-modal-mensagem">Ainda não há versões guardadas deste arco. Elas são criadas antes de edições, de textos acrescentados pela Sexta-Feira e de restaurações.</p>}
            {versoes && versoes.length > 0 && (
                <div className="sexta-versoes">
                    <ul className="sexta-versoes-lista">
                        {versoes.map(v => (
                            <li key={v.id}>
                                <button type="button" className={`sexta-versao${selecionada?.id === v.id ? ' ativa' : ''}`} onClick={() => setSelecionada(v)}>
                                    <strong>{dataCurta(v.em)}</strong>
                                    <small>{v.autor ? `${v.autor} · ` : ''}{v.motivo || 'versão'} · {v.texto.length.toLocaleString('pt-BR')} caracteres</small>
                                </button>
                            </li>
                        ))}
                    </ul>
                    <pre className="sexta-versao-previa">{selecionada?.texto || ''}</pre>
                </div>
            )}
        </ModalSexta>
    );
}

// ♻️ Lixeira: capítulos e arcos apagados, com restaurar.
function LixeiraModal({ aoFechar }) {
    const ctx = useAIForm();
    const [itens, setItens] = useState(null);
    const carregar = ctx?.carregarLixeira;
    useEffect(() => {
        let ativo = true;
        if (!carregar) return undefined;
        carregar().then((lista) => { if (ativo) setItens(lista); }).catch(() => { if (ativo) setItens([]); });
        return () => { ativo = false; };
    }, [carregar]);
    if (!ctx) return null;
    const restaurar = async (item) => {
        try {
            if (await ctx.restaurarDaLixeira(item)) {
                setItens(prev => (prev || []).filter(i => i.id !== item.id));
                ctx.dialogos.avisar(`✅ ${item.tipo === 'capitulo' ? 'Capítulo' : 'Arco'} "${item.dados?.titulo || ''}" restaurado.`);
            }
        } catch (e) { ctx.dialogos.avisar('Não foi possível restaurar.', 'erro'); }
    };
    return (
        <ModalSexta titulo="♻️ Lixeira dos Registros" aoFechar={aoFechar} largura="larga" rodape={<button type="button" className="btn-neon sexta-modal-btn" onClick={aoFechar}>Fechar</button>}>
            {itens === null && <p className="sexta-modal-mensagem">Carregando...</p>}
            {itens && itens.length === 0 && <p className="sexta-modal-mensagem">A Lixeira está vazia.</p>}
            {itens && itens.length > 0 && (
                <ul className="sexta-memoria-lista">
                    {itens.map(item => (
                        <li key={item.id} className="sexta-memoria-item">
                            <span>
                                {item.tipo === 'capitulo' ? '📖' : '📂'} <strong>{item.dados?.titulo || '(sem título)'}</strong>
                                <small className="sexta-lixeira-info"> · {item.foco === 'futuro' ? 'Futuro' : 'Presente'} · apagado em {dataCurta(item.em)}{item.autor ? ` por ${item.autor}` : ''}</small>
                            </span>
                            <button type="button" className="sexta-chip-btn verde" onClick={() => restaurar(item)}>↩️ Restaurar</button>
                        </li>
                    ))}
                </ul>
            )}
        </ModalSexta>
    );
}

// 🔎 + 🗺️ Coluna dos Registros: busca por termo e linha do tempo (capítulos e arcos em ordem).
function NavegadorRegistros() {
    const ctx = useAIForm();
    const [termo, setTermo] = useState('');
    const resultados = useMemo(() => (ctx ? buscarNosRegistros({
        capitulosPresente: ctx.capitulosPresente, capitulosFuturo: ctx.capitulosFuturo, incluirFuturo: ctx.podeVerFuturo,
    }, termo) : []), [ctx?.capitulosPresente, ctx?.capitulosFuturo, ctx?.podeVerFuturo, termo]);
    if (!ctx) return null;
    const { loreFoco, setLoreFoco, capitulosPresente, capitulosFuturo, capituloAtivoObj, arcoAtivoObj,
        setCapituloAtivoId, setArcoAtivoIdPresente, setCapFuturoAtivoId, setArcoAtivoIdFuturo } = ctx;
    const abrir = (foco, capId, arcId) => {
        setLoreFoco(foco);
        if (foco === 'presente') { setCapituloAtivoId(capId); setArcoAtivoIdPresente(arcId); }
        else { setCapFuturoAtivoId(capId); setArcoAtivoIdFuturo(arcId); }
    };
    const capitulos = loreFoco === 'presente' ? capitulosPresente : capitulosFuturo;
    const buscando = termo.trim().length >= 2;
    return (
        <nav className="sexta-registros-nav" aria-label="Navegar pelos Registros">
            <input className="input-neon sexta-registros-busca" type="search" value={termo} onChange={e => setTermo(e.target.value)} placeholder="🔎 Buscar nos Registros..." aria-label="Buscar nos Registros" />
            {buscando ? (
                <div className="sexta-registros-resultados">
                    <div className="sexta-painel-titulo">{resultados.length} resultado(s)</div>
                    {resultados.length === 0 && <p className="sexta-registros-vazio">Nada encontrado.</p>}
                    {resultados.map(r => (
                        <button key={`${r.foco}-${r.capituloId}-${r.arcoId}`} type="button" className="sexta-registros-resultado" onClick={() => abrir(r.foco, r.capituloId, r.arcoId)}>
                            <strong>{r.foco === 'futuro' ? '🚀 ' : ''}{r.capituloTitulo} › {r.arcoTitulo}</strong>
                            <small>{r.ocorrencias > 0 ? `${r.ocorrencias}× · ` : ''}{r.trecho}</small>
                        </button>
                    ))}
                </div>
            ) : (
                <ol className="sexta-linha-tempo">
                    {capitulos.map((cap, i) => (
                        <li key={cap.id} className={`sexta-linha-tempo-cap${capituloAtivoObj?.id === cap.id ? ' ativo' : ''}`}>
                            <span className="sexta-linha-tempo-marco" aria-hidden="true">{i + 1}</span>
                            <div>
                                <div className="sexta-linha-tempo-titulo">{cap.titulo}</div>
                                <ul>
                                    {(cap.arcos || []).map(arco => (
                                        <li key={arco.id}>
                                            <button type="button" className={`sexta-linha-tempo-arco${capituloAtivoObj?.id === cap.id && arcoAtivoObj?.id === arco.id ? ' ativo' : ''}`} onClick={() => abrir(loreFoco, cap.id, arco.id)}>
                                                {arco.titulo}
                                                <small>{(arco.texto || '').length.toLocaleString('pt-BR')} car.</small>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        </li>
                    ))}
                </ol>
            )}
        </nav>
    );
}

export function AILore() {
    const ctx = useAIForm();
    const [modal, setModal] = useState(null);
    if (!ctx) return FALLBACK;
    const { textoAtivo, atualizarTexto, loreFoco, podeEditarRegistros, historicoDisponivel } = ctx;

    return (
        <div className="def-box sexta-registros">
            <AICapituladorHeader />
            {historicoDisponivel && (
                <div className="sexta-registros-ferramentas">
                    <button type="button" className="sexta-chip-btn" onClick={() => setModal('versoes')}>🕘 Versões deste Arco</button>
                    <button type="button" className="sexta-chip-btn" onClick={() => setModal('lixeira')}>♻️ Lixeira</button>
                </div>
            )}
            <div className="sexta-registros-corpo">
                <NavegadorRegistros />
                <textarea className={`input-neon sexta-registros-texto ${loreFoco === 'presente' ? 'presente' : 'futuro'}`} value={textoAtivo} readOnly={!podeEditarRegistros} onChange={e => atualizarTexto(e.target.value)} placeholder="A história deste Arco será escrita aqui..." aria-label="Texto do Arco" />
            </div>
            {modal === 'versoes' && <VersoesArcoModal aoFechar={() => setModal(null)} />}
            {modal === 'lixeira' && <LixeiraModal aoFechar={() => setModal(null)} />}
        </div>
    );
}

// 📚 CODEX: Registros, Tier List e Árvore ficam juntos numa aba só (são a "enciclopédia" da mesa).
export const ABAS_CODEX = [
    { id: 'lore', rotulo: '📜 Registros' },
    { id: 'tierlist', rotulo: '🏆 Tier List' },
    { id: 'arvore', rotulo: '🌳 Árvore' },
];

function CodexNav() {
    const ctx = useAIForm();
    if (!ctx) return null;
    return (
        <div className="sexta-codex-nav" role="tablist" aria-label="Codex">
            {ABAS_CODEX.map(a => (
                <button key={a.id} type="button" role="tab" aria-selected={ctx.subAba === a.id} className={`sexta-codex-aba${ctx.subAba === a.id ? ' ativa' : ''}`} onClick={() => ctx.setSubAba(a.id)}>{a.rotulo}</button>
            ))}
        </div>
    );
}

export function AIAreaCentral() {
    const ctx = useAIForm();
    if (!ctx) return FALLBACK;
    const { subAba } = ctx;

    if (subAba === 'chat') return <AIChat />;
    if (subAba === 'gravador') return <div style={{ flex: 1, overflowY: 'auto' }}><LugarDoGravador /></div>;
    if (subAba === 'config') return <AIConfig />;
    if (ABAS_CODEX.some(a => a.id === subAba)) {
        return (
            <div className="sexta-codex">
                <CodexNav />
                {subAba === 'lore' && <AILore />}
                {subAba === 'tierlist' && <AITierList />}
                {subAba === 'arvore' && <AIArvoreGenealogica />}
            </div>
        );
    }
    return null;
}

// ⚙️ CONFIGURAÇÃO DA SEXTA-FEIRA (só Mestre/Co-Mestre): chave gratuita do Gemini (Google AI
// Studio) + modelo, gravados na mesa. O projeto está no plano gratuito do Firebase, então o
// navegador de cada jogador usa esta chave pra falar direto com o Gemini.
