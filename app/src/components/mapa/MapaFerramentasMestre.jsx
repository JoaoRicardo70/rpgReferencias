import React, { useState, useMemo, useCallback, useRef } from 'react';
import useStore from '../../stores/useStore';
import { useMapaForm } from './MapaFormContext';
import { TAMANHOS_MAPA, TAMANHO_CENARIO } from '../../core/cenariosGerados';
import { destacarZona } from '../../core/zonas3D';
import { HORAS, CLIMAS, climaDaCena, textoDoClima } from '../../core/clima3D';
import { calcularDisputaPoder, getPoderDeEntidade, formatarPoderDisputa } from '../../core/disputaPoder';
import { getPontosVidaTotal } from '../../core/danoProporcional';
import { calcularDanoRapido } from '../../core/danoRapido';
import TiposDanoSelecao from '../shared/TiposDanoSelecao';
import { fatorVidaCombate } from '../../core/vidaCombate';
import { iconeTipoPersonagem } from '../../core/tipoPersonagem';
import { rotuloComPolaridade } from '../../core/polaridade';
import { agruparNpcsPorFamilia, cenarioComTokensOcultos, posicoesLivres, getVidaMaxBrutaNpc, camposPosicaoNaCena, nomeDaCopia, fichaCopiaDeNpc } from '../../core/gavetaNpc';
import DisputaPoderResumo from '../combate/DisputaPoderResumo';
import { salvarCenarioCompleto, salvarCamposPersonagem, enviarParaFeed } from '../../services/firebase-sync';
import { rolarIniciativaDaFicha, textoDaRolagem } from '../../core/iniciativaRolagem';
import { criarPersonagemNaMesa } from '../../services/midia-sync';
import { ELEMENTOS_OPCOES } from '../poderes/PoderesSubComponents';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';
import { nomeDaCenaNaRegiao, regiaoDaCena } from '../../core/cenasRegiao';
import CenaAcesso from './CenaAcesso';
import CenarioPronto from './CenarioPronto';
import { getPosicaoEntidade } from '../../core/alcance';
import { MapaPainelFichas } from './MapaAcessoFichas';
import { rotuloValorReducao } from '../../core/reducaoDano';

const FALLBACK = <div style={{ color: '#888', padding: 10 }}>Mapa provider não encontrado</div>;

export function MapaFerramentasMestre() {
    const ctx = useMapaForm();
    const [abaMestre, setAbaMestre] = useState('');
    if (!ctx) return FALLBACK;

    const { isMestre, isModoRP, mestreVendoRP } = ctx;

    if (!isMestre) return null;

    return (
        <div className="fade-in" style={{ marginBottom: 15, background: 'rgba(0,0,0,0.4)', borderRadius: 5, border: '1px solid #333', overflow: 'hidden' }}>
            <MapaMestreRPToggle />
            
            {(!isModoRP || mestreVendoRP) && (
                <div style={{ padding: '10px 15px' }}>
                    <MapaMestreCenaVisualizada />
                    
                    <div style={{ display: 'flex', gap: 5, marginBottom: abaMestre ? 15 : 0, overflowX: 'auto', paddingBottom: 5 }}>
                        <button className={`btn-neon ${abaMestre === 'cenas' ? 'btn-gold' : ''}`} onClick={() => setAbaMestre(a => a === 'cenas' ? '' : 'cenas')} style={{ padding: '4px 10px', fontSize: '0.85em', margin: 0, flex: 1, whiteSpace: 'nowrap' }}>🎬 Cenas</button>
                        <button className={`btn-neon ${abaMestre === 'tokens' ? 'btn-gold' : ''}`} onClick={() => setAbaMestre(a => a === 'tokens' ? '' : 'tokens')} style={{ padding: '4px 10px', fontSize: '0.85em', margin: 0, flex: 1, whiteSpace: 'nowrap' }}>📦 Gaveta</button>
                        <button className={`btn-neon ${abaMestre === 'fichas' ? 'btn-gold' : ''}`} onClick={() => setAbaMestre(a => a === 'fichas' ? '' : 'fichas')} style={{ padding: '4px 10px', fontSize: '0.85em', margin: 0, flex: 1, whiteSpace: 'nowrap' }}>📖 Fichas</button>
                        <button className={`btn-neon ${abaMestre === 'zonas' ? 'btn-gold' : ''}`} onClick={() => setAbaMestre(a => a === 'zonas' ? '' : 'zonas')} style={{ padding: '4px 10px', fontSize: '0.85em', margin: 0, flex: 1, whiteSpace: 'nowrap' }}>🌪️ Zonas</button>
                        <button className={`btn-neon ${abaMestre === 'dano' ? 'btn-gold' : ''}`} onClick={() => setAbaMestre(a => a === 'dano' ? '' : 'dano')} style={{ padding: '4px 10px', fontSize: '0.85em', margin: 0, flex: 1, whiteSpace: 'nowrap' }}>⚔️ Dano</button>
                    </div>

                    {abaMestre === 'cenas' && <MapaMestreGerenciadorCenas />}
                    {abaMestre === 'tokens' && <MapaMestreGavetaTokens />}
                    {abaMestre === 'fichas' && <MapaPainelFichas />}
                    {abaMestre === 'zonas' && <MapaMestreGerenciadorZonas />}
                    {abaMestre === 'dano' && <MapaMestreDanoRapido />}
                </div>
            )}
        </div>
    );
}

export function MapaMestreRPToggle() {
    const ctx = useMapaForm();
    if (!ctx) return FALLBACK;
    const { isMestre, isModoRP, mestreVendoRP, setMestreVendoRP, toggleModoRP } = ctx;
    
    if (!isMestre) return null;
    
    return (
        <div style={{ background: isModoRP ? 'rgba(255, 0, 255, 0.15)' : 'rgba(0, 255, 136, 0.15)', padding: '8px 15px', borderBottom: '1px solid #333', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <span style={{ color: isModoRP ? '#ff00ff' : '#00ff88', fontWeight: 'bold', fontSize: '0.9em' }}>
                {isModoRP ? '🍻 MODO TAVERNA (Oculto dos Jogadores)' : '🌍 MODO COMBATE (Mapa Visível)'}
            </span>
            <div style={{ display: 'flex', gap: 10 }}>
                {isModoRP && (
                    <button className={`btn-neon ${mestreVendoRP ? 'btn-blue' : 'btn-gold'}`} onClick={() => setMestreVendoRP(!mestreVendoRP)} style={{ padding: '2px 10px', fontSize: '0.8em', margin: 0 }}>
                        {mestreVendoRP ? '🗺️ OCULTAR MAPA' : '👁️ ESPIAR COMBATE'}
                    </button>
                )}
                <button className={`btn-neon ${isModoRP ? 'btn-green' : 'btn-purple'}`} onClick={toggleModoRP} style={{ padding: '2px 10px', fontSize: '0.8em', margin: 0 }}>
                    {isModoRP ? '🌍 REVELAR MAPA PARA TODOS' : '🍻 ENVIAR TODOS PARA TAVERNA'}
                </button>
            </div>
        </div>
    );
}

export function MapaMestreCenaVisualizada() {
    const ctx = useMapaForm();
    if (!ctx) return FALLBACK;
    const { isMestre, cenaVisualizadaId, cenaAtivaIdGlobal, cenaAtual, cenaRenderId, ativarCena } = ctx;
    if (!isMestre || !cenaVisualizadaId || cenaVisualizadaId === cenaAtivaIdGlobal) return null;
    return (
        <div style={{ background: 'rgba(0, 136, 255, 0.2)', border: '2px dashed #0088ff', padding: '10px 15px', borderRadius: '5px', marginBottom: '15px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <span style={{ color: '#0088ff', fontWeight: 'bold', fontSize: '1.1em' }}>👁️ MODO EDIÇÃO OCULTA: Apenas você vê a cena "{cenaAtual.nome}".</span>
            <button className="btn-neon btn-green" onClick={() => ativarCena(cenaRenderId)} style={{ padding: '5px 15px', margin: 0 }}>
                🌍 PUBLICAR ESTA CENA PARA TODOS
            </button>
        </div>
    );
}

export function MapaMestreGerenciadorCenas() {
    const ctx = useMapaForm();
    // 🏞️ Cena cujo cenário pronto está sendo trocado (a janela abre logo abaixo da lista).
    const [trocandoCenaId, setTrocandoCenaId] = useState(null);
    // 🌦️ Cena cuja hora/clima está aberta para trocar.
    const [climaCenaId, setClimaCenaId] = useState(null);
    if (!ctx) return FALLBACK;
    const { isMestre, souCriador, isModoRP, mestreVendoRP, cenario, cenaAtivaIdGlobal, cenaRenderId, setCenaVisualizadaId, ativarCena, deletarCena, definirAcessoCena, jogadores, novaCenaNome, setNovaCenaNome, novaCenaEscala, setNovaCenaEscala, novaCenaTamanho, setNovaCenaTamanho, novaCenaUnidade, setNovaCenaUnidade, novaCenaApenasCriador, setNovaCenaApenasCriador, uploadingMap, handleUploadNovaCena, criarCenaComCenario, definirFundoDaCena, definirClimaDaCena } = ctx;
    if (!isMestre || (isModoRP && !mestreVendoRP)) return null;
    // 🔥 Cena marcada "apenasCriador" só existe pro Mestre Supremo enquanto não for publicada pra
    // mesa toda — Co-Mestres nem sabem que ela existe até o Criador dar "Publicar para Todos"
    // (a partir daí ela é a Cena ativa de todo mundo, então volta a aparecer normalmente).
    const cenasVisiveis = Object.entries(cenario?.lista || {}).filter(([id, cena]) => !cena.apenasCriador || souCriador || cenaAtivaIdGlobal === id);
    return (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 15, background: 'rgba(0,0,0,0.5)', padding: 15, borderRadius: 5, border: '1px solid #ffcc00' }}>
            <h3 style={{ color: '#ffcc00', margin: 0 }}>🎬 Gerenciador de Cenas</h3>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', background: '#0a0a0a', padding: 10, borderRadius: 5 }}>
                {cenasVisiveis.map(([id, cena]) => {
                    const isAtivaGlobal = cenaAtivaIdGlobal === id;
                    const isVisualizada = cenaRenderId === id;
                    return (
                        <div key={id} style={{ display: 'flex', alignItems: 'center', gap: 5, background: isAtivaGlobal ? 'rgba(0, 255, 136, 0.2)' : isVisualizada ? 'rgba(0, 136, 255, 0.2)' : '#222', border: `1px solid ${isAtivaGlobal ? '#00ff88' : isVisualizada ? '#0088ff' : '#555'}`, padding: '5px 10px', borderRadius: 4, flexWrap: 'wrap' }}>
                            {cena.apenasCriador && <span title="Só o Mestre Supremo vê esta Cena" style={{ fontSize: '0.9em' }}>🔒</span>}
                            <span style={{ color: isAtivaGlobal ? '#00ff88' : isVisualizada ? '#0088ff' : '#fff', fontWeight: 'bold' }}>{nomeDaCenaNaRegiao(cena)}</span>
                            {regiaoDaCena(cena) && <span className="cena-regiao-chip" title="Região do Mapa a que esta Cena pertence">📍 {regiaoDaCena(cena)}</span>}
                            {isAtivaGlobal && <span style={{ fontSize: '0.6em', background: '#00ff88', color: '#000', padding: '2px 4px', borderRadius: 3, fontWeight: 'bold', marginLeft: 4 }}>🌍 PUBLICA</span>}
                            {isVisualizada && !isAtivaGlobal && <span style={{ fontSize: '0.6em', background: '#0088ff', color: '#fff', padding: '2px 4px', borderRadius: 3, fontWeight: 'bold', marginLeft: 4 }}>👁️ VENDO</span>}
                            {definirAcessoCena && <CenaAcesso cena={cena} jogadores={Object.keys(jogadores || {})} onSalvar={(nomes) => definirAcessoCena(id, nomes)} />}
                            {!isVisualizada && <button className="btn-neon btn-blue btn-small" onClick={() => setCenaVisualizadaId(id)} style={{ padding: '2px 8px', fontSize: '0.8em', margin: '0 0 0 5px' }}>Ver Cena Oculta</button>}
                            {!isAtivaGlobal && <button className="btn-neon btn-green btn-small" onClick={() => ativarCena(id)} style={{ padding: '2px 8px', fontSize: '0.8em', margin: '0 0 0 5px' }}>Publicar para Todos</button>}
                            {definirFundoDaCena && <button className="btn-neon btn-small" onClick={() => setTrocandoCenaId(trocandoCenaId === id ? null : id)} title="Trocar o cenário pronto desta cena (ou voltar à imagem)" aria-pressed={trocandoCenaId === id} style={{ padding: '2px 8px', fontSize: '0.8em', margin: '0 0 0 5px' }}>🏞️</button>}
                            {definirClimaDaCena && <button type="button" className={`btn-neon btn-small cena-clima-botao${climaCenaId === id ? ' ativo' : ''}`} onClick={() => setClimaCenaId(climaCenaId === id ? null : id)} title={`Hora e clima no 3D: ${textoDoClima(cena)}`} aria-pressed={climaCenaId === id}>🌦️</button>}
                            <button className="btn-neon btn-red btn-small" onClick={() => deletarCena(id)} style={{ padding: '2px 8px', fontSize: '0.8em', margin: 0 }}>X</button>
                        </div>
                    );
                })}
            </div>
            {/* 🌦️ Hora do dia e clima da cena: valem para todos, só no 3D (céu, luz, chuva, neve, relâmpagos, estrelas). */}
            {climaCenaId && definirClimaDaCena && cenario?.lista?.[climaCenaId] && (() => {
                const atual = climaDaCena(cenario.lista[climaCenaId]);
                return (
                    <div className="cena-clima-painel" role="group" aria-label="Hora e clima da cena no 3D">
                        <strong>🌦️ {nomeDaCenaNaRegiao(cenario.lista[climaCenaId])}: hora e clima (só no 3D)</strong>
                        <label>
                            <span>Hora:</span>
                            <select className="input-neon" value={atual.hora} onChange={e => definirClimaDaCena(climaCenaId, e.target.value, atual.clima)}>
                                {HORAS.map(h => <option key={h.id} value={h.id}>{h.rotulo}</option>)}
                            </select>
                        </label>
                        <label>
                            <span>Clima:</span>
                            <select className="input-neon" value={atual.clima} onChange={e => definirClimaDaCena(climaCenaId, atual.hora, e.target.value)}>
                                {CLIMAS.map(c => <option key={c.id} value={c.id}>{c.rotulo}</option>)}
                            </select>
                        </label>
                        <button type="button" className="btn-neon btn-small" onClick={() => setClimaCenaId(null)}>Fechar</button>
                    </div>
                );
            })()}
            {trocandoCenaId && definirFundoDaCena && cenario?.lista?.[trocandoCenaId] && (
                <CenarioPronto
                    key={trocandoCenaId}
                    abertoInicial
                    rotuloConfirmar="✅ Aplicar na cena"
                    fundoInicial={cenario.lista[trocandoCenaId].fundo}
                    aoCriar={(fundo) => definirFundoDaCena(trocandoCenaId, fundo)}
                    aoRemover={cenario.lista[trocandoCenaId].fundo ? () => definirFundoDaCena(trocandoCenaId, null) : null}
                    aoFechar={() => setTrocandoCenaId(null)}
                />
            )}
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', borderTop: '1px solid #444', paddingTop: 10 }}>
                <span style={{ color: '#ffcc00', fontWeight: 'bold' }}>Nova Cena:</span>
                <input className="input-neon" type="text" placeholder="Nome (Ex: Taverna)" value={novaCenaNome} onChange={e => setNovaCenaNome(e.target.value)} style={{ width: 150, padding: 5 }}/>
                <label className="btn-neon btn-blue" style={{ cursor: 'pointer', padding: '5px 15px', margin: 0, opacity: uploadingMap ? 0.5 : 1 }}>
                    {uploadingMap ? 'Enviando...' : '📁 Anexar Fundo'}
                    <input type="file" accept="image/png, image/jpeg, image/webp" onChange={handleUploadNovaCena} style={{ display: 'none' }} disabled={uploadingMap} />
                </label>
                {criarCenaComCenario && <CenarioPronto aoCriar={criarCenaComCenario} />}
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#111', padding: '3px 8px', borderRadius: 5, border: '1px solid #444' }}>
                    <span style={{ color: '#aaa', fontSize: '0.8em' }}>Escala:</span>
                    <input className="input-neon" type="number" min="0.1" step="0.1" value={novaCenaEscala} onChange={e => setNovaCenaEscala(e.target.value)} style={{ width: 60, padding: 4, margin: 0 }} />
                    <select className="input-neon" value={novaCenaUnidade} onChange={e => setNovaCenaUnidade(e.target.value)} style={{ padding: 4, margin: 0 }}>
                        <option value="m">m</option><option value="km">km</option><option value="milhas">mi</option><option value="anos-luz">Ly</option>
                    </select>
                </div>
                {/* 🗺️ Tamanho do mapa da nova cena: as de 30 são as de sempre; maiores dão mais espaço para andar (2D e 3D). */}
                {setNovaCenaTamanho && (
                    <label className="mapa-tamanho-cena" title="Casas por lado do mapa da nova cena (vale no 2D e no 3D; a cena já criada não muda)">
                        <span>Tamanho:</span>
                        <select className="input-neon" value={novaCenaTamanho || TAMANHO_CENARIO} onChange={e => setNovaCenaTamanho(Number(e.target.value))}>
                            {TAMANHOS_MAPA.map(t => <option key={t} value={t}>{t}×{t}{t === TAMANHO_CENARIO ? ' (padrão)' : ''}</option>)}
                        </select>
                    </label>
                )}
                {souCriador && (
                    <label style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#ffcc00', fontSize: '0.8em', cursor: 'pointer' }} title="Nem os Co-Mestres verão esta Cena até você dar Publicar para Todos">
                        <input type="checkbox" checked={novaCenaApenasCriador} onChange={e => setNovaCenaApenasCriador(e.target.checked)} /> 🔒 Só eu vejo
                    </label>
                )}
            </div>
        </div>
    );
}

// Uma linha da Gaveta: Vida e Poder (cálculos pesados) só recalculam quando a ficha muda.
const GavetaNpcLinha = React.memo(function GavetaNpcLinha({ nome, ficha, divisorPoderMesa, onColocar, onColocarFicha, fichaNaCena }) {
    const vida = useMemo(() => getVidaMaxBrutaNpc(ficha) / FATOR_EXIBICAO_VITAIS, [ficha]);
    const poder = useMemo(() => getPoderDeEntidade({ ficha }, divisorPoderMesa), [ficha, divisorPoderMesa]);
    const colocar = useCallback(() => onColocar(nome, ficha), [onColocar, nome, ficha]);
    const colocarFicha = useCallback(() => onColocarFicha(nome), [onColocarFicha, nome]);
    return (
        <div className="gaveta-npc">
            <div className="gaveta-npc-info">
                <strong>{nome}</strong>
                <span>❤️ {Math.round(vida).toLocaleString('pt-BR')} · ⚡ {formatarPoderDisputa(poder)}{fichaNaCena ? ' · ficha na cena' : ''}</span>
            </div>
            <div className="gaveta-npc-acoes">
                <button type="button" className="btn-neon btn-blue gaveta-npc-btn gaveta-npc-principal" onClick={colocarFicha} disabled={fichaNaCena} title="A PRÓPRIA ficha do NPC entra na cena como um personagem (Combos, Reações, ataques salvos e Poder da ficha). Para agir como ele, use 🎭 Controlar.">{fichaNaCena ? '🧍 Já está lá' : '🧍 Colocar'}</button>
                <button type="button" className="gaveta-npc-copia" onClick={colocar} title="Cria uma CÓPIA da ficha deste NPC (Nome #2, #3...) e já a coloca na cena, com tudo igual ao original. A quantidade vem do campo Qtd.">+ cópia</button>
            </div>
        </div>
    );
});

// 📦 Gaveta de Tokens: os NPCs da mesa (os mesmos do Visor de Entidades > NPCs da aba Mestre)
// entram em combate nesta cena como tokens de entidade, com Vida, Defesa e Poder da própria ficha
// (core/gavetaNpc.js). Depois é só colocar na ordem de turno pelo painel de Iniciativa.
export function MapaMestreGavetaTokens() {
    const ctx = useMapaForm();
    const { isMestre, isModoRP, mestreVendoRP, jogadores, cenaRenderId, tamanhoMapa, combateAtivo } = ctx || {};
    const ladoMapa = tamanhoMapa || TAMANHO_CENARIO; // 🗺️ NPC novo procura casa livre no mapa inteiro da cena
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);
    const [busca, setBusca] = useState('');
    const [quantidade, setQuantidade] = useState(1);
    const [aberta, setAberta] = useState({});
    const copiando = useRef(false);
    const [oculto, setOculto] = useState(false);
    // 🎲 Já entra na ordem de turno com iniciativa rolada (1d20 + bônus). Sem escolha feita, segue o combate: ligado com combate iniciado.
    const [rolarIniciativaEscolha, setRolarIniciativa] = useState(null);
    const rolarIniciativa = rolarIniciativaEscolha === null ? combateAtivo === true : rolarIniciativaEscolha;
    const iniciativaDe = useCallback((ficha) => (rolarIniciativa ? rolarIniciativaDaFicha(ficha) : null), [rolarIniciativa]);
    const anunciarIniciativas = useCallback((linhas) => {
        if (linhas.length > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🎲 Iniciativa ao entrar: ${linhas.join(' · ')}` });
    }, []);
    // Entrar oculto: o nome do personagem vai pra cenario.tokensOcultos (o Mestre vê, os jogadores não); "Revelar" fica no Resumo do token.
    const ocultarNomes = useCallback((nomes) => {
        if (oculto && nomes.length) salvarCenarioCompleto(cenarioComTokensOcultos(useStore.getState().cenario, nomes));
    }, [oculto]);

    const grupos = useMemo(() => agruparNpcsPorFamilia(jogadores, busca), [jogadores, busca]);
    const familias = useMemo(() => Object.keys(grupos).sort((a, b) => a.localeCompare(b, 'pt-BR')), [grupos]);
    const alternarFamilia = useCallback((familia) => setAberta(prev => ({ ...prev, [familia]: !prev[familia] })), []);

    // 👥 Cópias da ficha (Nome #2, #3...): cada uma é um NPC novo, igual ao original, que já entra na cena como personagem.
    const colocarCopias = useCallback(async (nome, ficha) => {
        const qtd = Math.min(10, Math.max(1, parseInt(quantidade, 10) || 1));
        const nomes = Object.keys(jogadores || {});
        const ocupadas = Object.values(jogadores || {}).map(f => getPosicaoEntidade(f, cenaRenderId));
        const livres = posicoesLivres(ocupadas, qtd, ladoMapa);
        if (copiando.current) return;
        copiando.current = true;
        let falhas = 0;
        const criados = [];
        const linhas = [];
        try {
            // Os nomes saem um a um (sem repetir); as fichas são criadas JUNTAS (10 cópias entram de uma vez, sem esperar uma por uma).
            const pedidos = [];
            for (let i = 0; i < qtd; i++) {
                const novoNome = nomeDaCopia(nome, nomes);
                nomes.push(novoNome);
                const rolagem = iniciativaDe(ficha);
                const campos = { ...camposPosicaoNaCena(cenaRenderId, livres[i]), ...(rolagem ? { iniciativa: rolagem.total } : {}) };
                pedidos.push(Promise.resolve(criarPersonagemNaMesa(novoNome, fichaCopiaDeNpc(ficha, campos))).catch(() => false)
                    .then((ok) => { if (ok) { criados.push(novoNome); if (rolagem) linhas.push(textoDaRolagem(novoNome, rolagem)); } else falhas += 1; }));
            }
            await Promise.all(pedidos);
        } finally { copiando.current = false; }
        ocultarNomes(criados);
        // Oculto não aparece no Feed (os jogadores leriam o nome).
        if (!oculto) anunciarIniciativas(linhas);
        if (falhas > 0) window.alert(`${falhas} cópia(s) não puderam ser criadas (o nome já existe ou o servidor recusou).`);
    }, [quantidade, jogadores, cenaRenderId, ocultarNomes, ladoMapa, iniciativaDe, oculto, anunciarIniciativas]);

    // 🧍 A própria ficha do NPC entra na cena (sem cópia), na primeira casa livre.
    const colocarFicha = useCallback((nome) => {
        const ocupadas = Object.values(jogadores || {}).map(f => getPosicaoEntidade(f, cenaRenderId));
        const [pos] = posicoesLivres(ocupadas, 1, ladoMapa);
        const ficha = (jogadores || {})[nome];
        // Quem já está na ordem (iniciativa > 0) não rola de novo.
        const rolagem = ficha && Number(ficha.iniciativa) > 0 ? null : iniciativaDe(ficha);
        salvarCamposPersonagem(nome, { ...camposPosicaoNaCena(cenaRenderId, pos), ...(rolagem ? { iniciativa: rolagem.total } : {}) });
        ocultarNomes([nome]);
        const jaOculto = (useStore.getState().cenario?.tokensOcultos || []).includes(nome);
        if (rolagem && !oculto && !jaOculto) anunciarIniciativas([textoDaRolagem(nome, rolagem)]);
    }, [jogadores, cenaRenderId, ocultarNomes, ladoMapa, iniciativaDe, oculto, anunciarIniciativas]);
    const fichaNaCena = (ficha) => { const p = getPosicaoEntidade(ficha, cenaRenderId); return !!(p && p.x !== undefined && (p.cenaId || 'default') === (cenaRenderId || 'default')); };

    if (!ctx) return FALLBACK;
    if (!isMestre || (isModoRP && !mestreVendoRP)) return null;

    return (
        <div className="fade-in gaveta-tokens">
            <h3 className="gaveta-titulo">📦 Gaveta de Tokens</h3>
            <p className="gaveta-explica">Seus NPCs (os do Visor de Entidades da aba Mestre) entram nesta cena como personagens, com a ficha completa: Combos, Reações, ataques salvos e Poder. Para vários iguais, use + cópia (Nome #2, #3...). Depois é só adicioná-los à ordem de turno.</p>

            <div className="gaveta-opcoes">
                <input className="input-neon gaveta-busca" type="text" placeholder="🔍 Buscar NPC..." value={busca} onChange={e => setBusca(e.target.value)} />
                <label className="gaveta-campo" title="Quantas cópias entram de uma vez (1 a 10)">
                    <span>Qtd.</span>
                    <input className="input-neon" type="number" min="1" max="10" value={quantidade} onChange={e => setQuantidade(e.target.value)} />
                </label>
                <label className="gaveta-check" title="Entra no Mapa escondido dos jogadores. Use 🙈/👁️ no Resumo do token para revelar.">
                    <input type="checkbox" checked={oculto} onChange={e => setOculto(e.target.checked)} /> 👻 Entrar oculto
                </label>
                <label className="gaveta-check" title="Já entra na ordem de turno com iniciativa rolada (1d20 + bônus de Iniciativa da ficha)">
                    <input type="checkbox" checked={rolarIniciativa} onChange={e => setRolarIniciativa(e.target.checked)} /> 🎲 Já rola iniciativa
                </label>
            </div>

            {familias.length === 0 ? (
                <p className="gaveta-vazia">{busca ? 'Nenhum NPC com esse nome.' : 'Nenhum NPC na mesa. Crie NPCs na aba Mestre (ou pela Sexta-Feira) e eles aparecem aqui.'}</p>
            ) : familias.map(familia => (
                <div key={familia} className="gaveta-familia">
                    <button type="button" className="gaveta-familia-topo" onClick={() => alternarFamilia(familia)}>
                        <span>{(aberta[familia] || busca) ? '📂' : '📁'} {familia}</span>
                        <span className="gaveta-contador">{grupos[familia].length}</span>
                    </button>
                    {(aberta[familia] || busca) && grupos[familia].map(({ nome, ficha }) => (
                        <GavetaNpcLinha key={nome} nome={nome} ficha={ficha} divisorPoderMesa={divisorPoderMesa} onColocar={colocarCopias} onColocarFicha={colocarFicha} fichaNaCena={fichaNaCena(ficha)} />
                    ))}
                </div>
            ))}
        </div>
    );
}

// 👁️ Prévia do Dano Rápido: mostra, passo a passo, quanto dano o alvo escolhido vai levar e quanto de Vida sobra.
const fmtNum = (n) => Math.floor(Number(n) || 0).toLocaleString('pt-BR');

function PreviaDanoRapido({ previa, nomeAlvo }) {
    if (!previa) {
        return <div className="dano-previa dano-previa-vazia">👁️ Escolha um alvo para ver a prévia do dano.</div>;
    }
    if (previa.valorDigitado <= 0) {
        return <div className="dano-previa dano-previa-vazia">👁️ Digite um dano maior que zero para ver a prévia.</div>;
    }
    const passos = [];
    passos.push(<li key="dig">Dano digitado: <strong>{fmtNum(previa.valorDigitado)}</strong></li>);
    if (previa.baseDano !== previa.valorDigitado) passos.push(<li key="dado">🎲 Proporcional à Vida do alvo: <strong>{fmtNum(previa.baseDano)}</strong></li>);
    if (previa.disputa && previa.disputa.ativa) passos.push(<li key="disp">⚖️ {previa.textoDisputa} → <strong>{fmtNum(previa.valorBruto)}</strong></li>);
    previa.reduzido.detalhe.forEach((d, i) => (
        passos.push(<li key={`red${i}`}>🛡️ {d.nome} ({rotuloValorReducao(d)}): {fmtNum(d.antes)} → <strong>{fmtNum(d.depois)}</strong></li>)
    ));
    if (previa.atravessou) passos.push(<li key="atr">🗡️ {previa.atravessou}</li>);
    return (
        <div className="dano-previa">
            <strong className="dano-previa-titulo">👁️ Prévia — {nomeAlvo}</strong>
            <ul className="dano-previa-passos">{passos}</ul>
            {previa.anulado ? (
                <div className="dano-previa-final dano-previa-anulado">O golpe não surte efeito (anulado pela Disputa de Poder).</div>
            ) : (
                <div className="dano-previa-final">💥 Dano que entra: <strong>{fmtNum(previa.valor)}</strong></div>
            )}
            {previa.vidaAntes !== null && previa.vidaMax > 0 && (
                <div className="dano-previa-vida">
                    ❤️ Vida: {fmtNum(previa.vidaAntes)} → <strong>{fmtNum(previa.vidaDepois)}</strong> / {fmtNum(previa.vidaMax)}
                    {previa.absorvidoEscudo > 0 && <span> (🛡️ escudo absorve {fmtNum(previa.absorvidoEscudo)})</span>}
                    {previa.fatorVida !== 1 && previa.naBarra > 0 && <span> (❤️‍🔥 Vida de Combate: {fmtNum(previa.naBarra)} na barra)</span>}
                    {previa.vidaDepois <= 0 && <span className="dano-previa-morto"> (💀 cai a 0)</span>}
                </div>
            )}
        </div>
    );
}

export function MapaMestreDanoRapido() {
    const ctx = useMapaForm();
    const { isMestre, isModoRP, mestreVendoRP, jogadores, cenaRenderId, aplicarDanoRapido } = ctx || {};
    const [alvoId, setAlvoId] = useState('');
    const [valorDano, setValorDano] = useState(10);
    // 🛡️ Elemento do dano (opcional): marcar o elemento aqui registra ficha.combate.
    // ultimoElementoRecebido no alvo, e core/fadiga.js > getFatorVidaPerdida/getLimiarSemFadiga
    // descontam/elevam a Fadiga gerada por ESTE dano se o alvo tiver Domínio treinado (página 3)
    // sobre aquele elemento.
    const [elementoDano, setElementoDano] = useState('');
    // 🎚️ Nível de Domínio do ALVO (opcional, 0-10): sobrescreve o Domínio LIDO DA FICHA do alvo
    // pra este golpe específico — em branco usa o Domínio que o próprio personagem tem registrado
    // normalmente (comportamento padrão). Útil pra NPCs sem Domínio próprio na Ficha.
    const [nivelDominioDano, setNivelDominioDano] = useState('');
    // ⚔️ Nível de Domínio de QUEM GOLPEOU (opcional, 0-10, padrão 0): reduz/anula a vantagem de
    // Redução de Dano do alvo — um golpe vindo de um Domínio igual ou maior que o do alvo
    // atravessa sem nenhuma redução. Em branco = ataque comum, sem Domínio nenhum (0).
    const [nivelAtacanteDano, setNivelAtacanteDano] = useState('');
    // ⚖️ Quem desferiu o golpe (opcional): o dano passa pela Disputa de Poder entre ele e o alvo
    // (core/disputaPoder.js). Vazio = sem disputa, o dano entra como digitado.
    const [atacanteId, setAtacanteId] = useState('');
    // 🎲 O número digitado é uma rolagem de dado: vira proporcional à Vida do alvo (core/danoProporcional.js).
    const [ehDado, setEhDado] = useState(false);
    const [danoVerdadeiro, setDanoVerdadeiro] = useState(false);
    const [tiposDano, setTiposDano] = useState([]); // 🗡️ Tipos de Dano deste golpe
    const [ajusteDano, setAjusteDano] = useState(''); // ajuste de circunstância (%)
    const [pontosInput, setPontosInput] = useState('');
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);

    // Mesmo filtro-por-cena de MapaIniciativaTracker (todasEntidades) — só mostra quem está
    // presente na cena que o Mestre está vendo agora, senão a lista ficaria cheia de gente/
    // entidades de outras cenas/mesas antigas.
    const alvos = useMemo(() => {
        const estaNaCena = (f) => {
            const pos = f.posicoes ? f.posicoes[cenaRenderId] : null;
            if (pos) return true;
            return !!(f.posicao && (f.posicao.cenaId || 'default') === cenaRenderId);
        };
        const js = Object.entries(jogadores || {}).filter(([n, f]) => estaNaCena(f)).map(([n, f]) => ({ id: n, nome: n, ficha: f }));
        return js;
    }, [jogadores, cenaRenderId]);

    const minhaFichaCtx = ctx ? ctx.minhaFicha : null;
    const meuNomeCtx = ctx ? ctx.meuNome : null;
    const cenarioCtx = ctx ? ctx.cenario : null;

    // 👁️ Prévia do dano: roda o MESMO cálculo do botão "Aplicar Dano" (core/danoRapido.js), sem gravar nada.
    const previaDano = useMemo(() => {
        const alvoPrev = alvos.find(a => a.id === alvoId) || null;
        if (!alvoPrev) return null;
        const atacantePrev = alvos.find(a => a.id === atacanteId && a.id !== alvoId) || null;
        const fichaDoAlvo = alvoPrev.nome === meuNomeCtx ? minhaFichaCtx : alvoPrev.ficha;
        return calcularDanoRapido({
            alvo: alvoPrev, fichaDoAlvo, dano: valorDano, elemento: elementoDano || null,
            nivelDominioOverride: nivelDominioDano === '' ? null : nivelDominioDano,
            nivelDominioAtacante: nivelAtacanteDano === '' ? 0 : nivelAtacanteDano,
            atacante: atacantePrev, danoDeDado: ehDado, verdadeiro: danoVerdadeiro, divisorMesa: divisorPoderMesa, pontosVida: getPontosVidaTotal(cenarioCtx),
            fatorVida: fatorVidaCombate(fichaDoAlvo, cenarioCtx),
            tiposDano, ajuste: parseFloat(ajusteDano) || 0, cenario: cenarioCtx
        });
    }, [alvos, alvoId, atacanteId, valorDano, elementoDano, nivelDominioDano, nivelAtacanteDano, ehDado, danoVerdadeiro, tiposDano, ajusteDano, divisorPoderMesa, minhaFichaCtx, meuNomeCtx, cenarioCtx]);

    // Os returns ficam DEPOIS de todos os hooks: o Mestre alterna o modo RP com o painel aberto,
    // e um hook a menos entre renders derruba a tela.
    if (!ctx) return FALLBACK;
    if (!isMestre || (isModoRP && !mestreVendoRP)) return null;

    const alvoAtual = alvos.find(a => a.id === alvoId) || null;
    const atacanteAtual = alvos.find(a => a.id === atacanteId && a.id !== alvoId) || null;
    const disputaPrevia = (alvoAtual && atacanteAtual)
        ? calcularDisputaPoder(getPoderDeEntidade(atacanteAtual, divisorPoderMesa), getPoderDeEntidade(alvoAtual, divisorPoderMesa))
        : null;

    const aplicar = () => {
        if (!alvoAtual) return alert('Escolha um alvo primeiro.');
        aplicarDanoRapido(alvoAtual, valorDano, elementoDano || null, nivelDominioDano === '' ? null : nivelDominioDano, nivelAtacanteDano === '' ? 0 : nivelAtacanteDano, atacanteAtual, ehDado, danoVerdadeiro, { tiposDano, ajuste: parseFloat(ajusteDano) || 0 });
        setDanoVerdadeiro(false); setTiposDano([]); setAjusteDano('');
    };

    // Escala da mesa: quantos pontos de dado equivalem à Vida inteira (padrão 200). Fica no cenário.
    const pontosAtuais = getPontosVidaTotal(ctx && ctx.cenario);
    const salvarPontos = () => {
        const v = parseFloat(pontosInput);
        setPontosInput('');
        // Número finito e razoável (Firebase não aceita Infinity): de 1 a 1.000.000 pontos.
        if (!Number.isFinite(v) || !(v >= 1) || v === pontosAtuais) return;
        const novo = JSON.parse(JSON.stringify((ctx && ctx.cenario) || {}));
        novo.pontosDanoVida = Math.min(v, 1000000);
        salvarCenarioCompleto(novo);
    };

    return (
        <div className="fade-in" style={{ background: 'rgba(255, 0, 60, 0.1)', padding: 15, borderRadius: 5, border: '1px solid #ff003c' }}>
            <h3 style={{ color: '#ff003c', margin: 0 }}>⚔️ Dano Rápido</h3>
            <p style={{ color: '#888', fontStyle: 'italic', margin: '5px 0 15px', fontSize: '0.85em' }}>Aplica dano direto na Vida de um jogador ou entidade nesta cena, sem precisar que o alvo digite nada. Escolher quem golpeou aplica a Disputa de Poder entre ele e o alvo. Marcar o Elemento (opcional) já reduz o próprio dano se o Domínio do alvo superar o de quem golpeou (campo "Golpe"), e desconta a Fadiga gerada por este golpe se o alvo tiver Domínio treinado sobre ele.</p>
            {alvos.length === 0 ? (
                <p style={{ color: '#888', fontSize: '0.85em' }}>Nenhum jogador ou entidade nesta cena.</p>
            ) : (
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <select className="input-neon" value={alvoId} onChange={e => setAlvoId(e.target.value)} style={{ padding: 5, minWidth: 140 }}>
                        <option value="">Escolha o alvo...</option>
                        {alvos.map(a => <option key={a.id} value={a.id}>{`${iconeTipoPersonagem(a.ficha)} `}{a.nome}</option>)}
                    </select>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#111', padding: '3px 8px', borderRadius: 5, border: '1px solid #444' }}>
                        <span style={{ color: '#ff003c', fontSize: '0.8em', fontWeight: 'bold' }}>Dano:</span>
                        <input className="input-neon" type="number" min="1" value={valorDano} onChange={e => setValorDano(e.target.value)} style={{ width: 80, padding: 4, margin: 0 }} />
                    </div>
                    <select className="input-neon" value={elementoDano} onChange={e => { setElementoDano(e.target.value); if (!e.target.value) { setNivelDominioDano(''); setNivelAtacanteDano(''); } }} style={{ padding: 5, minWidth: 140 }}>
                        <option value="">Elemento (Físico/Nenhum)</option>
                        {ELEMENTOS_OPCOES.map(grupo => (
                            <optgroup key={grupo.label} label={grupo.label}>
                                {grupo.opcoes.map(el => <option key={el} value={el}>{rotuloComPolaridade(el)}</option>)}
                            </optgroup>
                        ))}
                    </select>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#111', padding: '3px 8px', borderRadius: 5, border: '1px solid #444' }} title="Sobrescreve o Domínio lido da Ficha do alvo pra este golpe (defesa) — em branco usa o Domínio que o personagem já tem registrado.">
                        <span style={{ color: '#ff003c', fontSize: '0.8em', fontWeight: 'bold' }}>Domínio Alvo:</span>
                        <input className="input-neon" type="number" min="0" max="10" placeholder="auto" value={nivelDominioDano} onChange={e => setNivelDominioDano(e.target.value)} style={{ width: 60, padding: 4, margin: 0 }} disabled={!elementoDano} />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#111', padding: '3px 8px', borderRadius: 5, border: '1px solid #444' }} title="Domínio de QUEM DESFERIU o golpe nesse elemento — reduz ou anula a vantagem de Redução de Dano do alvo. Em branco/0 = ataque comum, sem Domínio.">
                        <span style={{ color: '#ff003c', fontSize: '0.8em', fontWeight: 'bold' }}>Domínio Golpe:</span>
                        <input className="input-neon" type="number" min="0" max="10" placeholder="0" value={nivelAtacanteDano} onChange={e => setNivelAtacanteDano(e.target.value)} style={{ width: 60, padding: 4, margin: 0 }} disabled={!elementoDano} />
                    </div>
                    {/* ⚖️ Quem golpeou: aplica a Disputa de Poder (depois dos campos de Domínio pra não mudar a ordem dos seletores) */}
                    <select className="input-neon" value={atacanteId} onChange={e => setAtacanteId(e.target.value)} style={{ padding: 5, minWidth: 140 }} title="Quem desferiu o golpe: aplica a Disputa de Poder entre ele e o alvo">
                        <option value="">Golpe de: ninguém (sem Disputa)</option>
                        {alvos.filter(a => a.id !== alvoId).map(a => <option key={a.id} value={a.id}>Golpe de {`${iconeTipoPersonagem(a.ficha)} `}{a.nome}</option>)}
                    </select>
                    <button className="btn-neon btn-red" onClick={aplicar} disabled={!alvoAtual} style={{ padding: '5px 15px', margin: 0, opacity: alvoAtual ? 1 : 0.5 }}>💥 Aplicar Dano</button>
                </div>
            )}
            <div className="dano-escala">
                <TiposDanoSelecao valor={tiposDano} aoMudar={setTiposDano} />
                <label className="tipos-dano-ajuste" title="Circunstância do momento: positivo causa mais, negativo causa menos. Vale só para este golpe.">
                    Ajuste de circunstância (%) <input type="number" className="input-neon" value={ajusteDano} onChange={e => setAjusteDano(e.target.value)} placeholder="0" />
                </label>
                <label className="dano-de-dado-check" title="Marcado: o número vira proporcional à Vida máxima do alvo (1 ponto = Vida ÷ pontos da mesa). Desmarcado: entra exatamente como digitado.">
                    <input type="checkbox" checked={ehDado} onChange={e => setEhDado(e.target.checked)} /> 🎲 É rolagem de dado (proporcional à Vida do alvo)
                </label>
                {/* 💀 Dano Verdadeiro: ignora Reduções, Resistências, Imunidades e Domínio */}
                <label className="dano-de-dado-check dano-verdadeiro-check" title="Dano Verdadeiro ignora QUAISQUER resistências e imunidades do alvo.">
                    <input type="checkbox" checked={danoVerdadeiro} onChange={e => setDanoVerdadeiro(e.target.checked)} /> 💀 Dano Verdadeiro
                </label>
                <label className="dano-escala-pontos" title="Quantos pontos de dado valem a Vida inteira de um alvo. Padrão 200: cada ponto = 0,5% da Vida. Vale pra toda a mesa.">
                    <span>Escala da mesa: Vida total =</span>
                    <input
                        type="number" min="1" className="input-neon" placeholder={String(pontosAtuais)} value={pontosInput}
                        onChange={e => setPontosInput(e.target.value)} onBlur={salvarPontos}
                        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                    />
                    <span>pontos de dado (atual: {pontosAtuais})</span>
                </label>
            </div>
            <PreviaDanoRapido previa={previaDano} nomeAlvo={alvoAtual ? alvoAtual.nome : ''} />
            {disputaPrevia && (
                <DisputaPoderResumo
                    disputa={disputaPrevia}
                    nomeAtacante={atacanteAtual.nome}
                    nomeDefensor={alvoAtual.nome}
                    semPoderTexto="Um dos dois não tem Poder definido (entidades: defina o Poder no token): o dano entra como digitado."
                />
            )}
        </div>
    );
}

export function MapaMestreGerenciadorZonas() {
    const ctx = useMapaForm();
    if (!ctx) return FALLBACK;
    const { isMestre, isModoRP, mestreVendoRP, cenario, deletarZona } = ctx;
    if (!isMestre || (isModoRP && !mestreVendoRP)) return null;

    const zonas = cenario?.zonas || [];
    if (zonas.length === 0) return (
        <div className="fade-in" style={{ background: 'rgba(255, 0, 100, 0.1)', padding: 15, borderRadius: 5, border: '1px solid #ff00ff' }}>
            <h3 style={{ color: '#ff00ff', margin: 0 }}>🌪️ Zonas e Anomalias</h3>
            <p style={{ color: '#888', fontStyle: 'italic', margin: '5px 0 0' }}>O mapa está limpo. Nenhuma zona ativa.</p>
        </div>
    );

    return (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 10, background: 'rgba(255, 0, 100, 0.1)', padding: 15, borderRadius: 5, border: '1px solid #ff00ff' }}>
            <h3 style={{ color: '#ff00ff', margin: 0 }}>🌪️ Zonas e Anomalias no Campo</h3>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {zonas.map(z => (
                    <div key={z.id} onMouseEnter={() => destacarZona(z.id)} onMouseLeave={() => destacarZona(null)} onFocus={() => destacarZona(z.id)} onBlur={() => destacarZona(null)} style={{ background: 'rgba(0,0,0,0.6)', border: `1px solid rgba(${z.rgb}, 0.8)`, padding: '5px 10px', borderRadius: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ color: `rgb(${z.rgb})`, fontWeight: 'bold', fontSize: '0.85em' }}>{z.nome} (Raio {z.raio}Q | {z.duracao}T)</span>
                        <button className="btn-neon btn-red btn-small" onClick={() => deletarZona(z.id)} style={{ padding: '2px 8px', fontSize: '0.8em', margin: 0 }}>Dissipar</button>
                    </div>
                ))}
            </div>
        </div>
    );
}