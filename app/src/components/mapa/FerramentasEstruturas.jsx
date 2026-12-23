import React, { useEffect, useMemo, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import { useMapaForm } from './MapaFormContext';
import { urlDoFundoDaCena } from './cenarioCanvas';
import { fundoGeradoDaCena, tamanhoDaCena } from '../../core/cenariosGerados';
import { salvarCenarioCompleto } from '../../services/firebase-sync';
import { sugerirObstaculos } from '../../services/detectarObstaculos';
import { removerEmpurrao, gravarNoCenario } from '../../services/empurrao';
import { lerRegistro, reverterArremesso } from '../../services/arremesso';
import { agarrar, soltar, avisarAgarrao } from '../../services/agarrao';
import { listarAgarroes, destinoDoAgarrao } from '../../core/agarrao';
import { arremessoAutomaticoLigado, trajetoriaAutomatica } from '../../core/arremessoAutomatico';
import { VALIDADE_PEDIDO_MS } from './useArremessoAutomatico';
import { listarPedidos, destinoDoEmpurrao } from '../../core/empurrao';
import { MODELO_GEMINI_PADRAO } from '../../core/sextaFeira';
import { CLASSES_OBSTACULO, SEM_OBSTACULO, ESCOMBROS, chaveCasa, obstaculosDaCena, pintarCasa, consertarEscombros, calcularArremesso } from '../../core/obstaculos';

// 🧱💥 Ferramentas do Mestre no Mapa 2D: marcar obstáculos (à mão ou com sugestão da IA) e arremessar um personagem.
// O estado da ferramenta aberta fica em `useStore.ferramentaMapa`.

const posicaoNaCena = (ficha, cenaId) => {
    const p = ficha?.posicoes?.[cenaId] || (ficha?.posicao && (ficha.posicao.cenaId || 'default') === cenaId ? ficha.posicao : null);
    return p && p.x !== undefined ? { x: Number(p.x), y: Number(p.y), z: Number(p.z) || 0 } : null;
};

// A ferramenta aberta nesta cena (ou null) e como mudar os campos dela.
function useFerramenta() {
    const ctx = useMapaForm();
    const bruta = useStore(s => s.ferramentaMapa);
    const definir = useStore(s => s.setFerramentaMapa);
    const ferramenta = ctx?.isMestre && bruta && bruta.cenaId === ctx.cenaRenderId ? bruta : null;
    const mudar = (campos) => {
        const atual = useStore.getState?.()?.ferramentaMapa;
        if (atual) definir?.({ ...atual, ...campos });
    };
    return { ctx, ferramenta, definir, mudar };
}

function useArremesso(ctx, ferramenta) {
    const ficha = ferramenta?.tipo === 'arremesso' && ferramenta.nome ? ctx.jogadores?.[ferramenta.nome] : null;
    const de = ficha ? posicaoNaCena(ficha, ctx.cenaRenderId) : null;
    const obstaculos = useMemo(() => (ferramenta ? obstaculosDaCena(ctx.cenaAtual, ferramenta.tipo === 'obstaculos' ? ferramenta.marcas : undefined) : null),
        [ferramenta, ctx?.cenaAtual]);
    const zFinal = ferramenta?.z === '' || ferramenta?.z === '-' ? 0 : Number(ferramenta?.z) || 0;
    const resultado = de && ferramenta.casa
        ? calcularArremesso({ de, para: { ...ferramenta.casa, z: zFinal }, obstaculos, escala: ctx.cenaAtual?.escala, quebrar: ferramenta.quebrar !== false, lado: tamanhoDaCena(ctx.cenaAtual) })
        : null;
    return { de, obstaculos, resultado };
}

// O que a grade precisa: a aparência de cada casa e o que fazer com cliques. null quando nenhuma ferramenta está aberta.
export function useEstruturasNaGrade() {
    const { ctx, ferramenta, mudar } = useFerramenta();
    const { de, obstaculos, resultado } = useArremesso(ctx, ferramenta);
    if (!ferramenta || ferramenta.tipo === 'registro' || ferramenta.tipo === 'agarrao') return null;
    const rota = new Set((resultado?.casas || []).map(([x, y]) => chaveCasa(x, y)));
    const quebradas = new Set((resultado?.destruidas || []).map(({ x, y }) => chaveCasa(x, y)));
    const pintar = (x, y) => {
        const atual = useStore.getState?.()?.ferramentaMapa;
        if (atual?.tipo !== 'obstaculos') return;
        mudar({ marcas: pintarCasa(atual.marcas, ctx.cenaAtual, x, y, atual.pincel, atual.altura) });
    };
    return {
        pintando: ferramenta.tipo === 'obstaculos',
        classeDaCasa: (x, y) => {
            const chave = chaveCasa(x, y);
            const obs = obstaculos?.get(chave);
            // No arremesso os obstáculos ficam suaves, para a rota se destacar.
            let classe = obs ? ` obst obst-${obs.classe}${ferramenta.tipo === 'arremesso' ? ' obst-fraco' : ''}` : '';
            if (ferramenta.tipo === 'arremesso' && resultado) {
                if (rota.has(chave)) classe += ' arr-rota';
                if (quebradas.has(chave)) classe += ' arr-quebra';
                if (resultado.impacto && resultado.impacto.casa.x === x && resultado.impacto.casa.y === y) classe += ' arr-impacto';
                if (resultado.destino.x === x && resultado.destino.y === y) classe += ' arr-destino';
            }
            if (ferramenta.tipo === 'arremesso' && de && de.x === x && de.y === y) classe += ' arr-origem';
            return classe;
        },
        tituloDaCasa: (x, y) => {
            const obs = obstaculos?.get(chaveCasa(x, y));
            return obs ? `${obs.nome} · ${obs.altura}m de altura` : undefined;
        },
        aoApertar: (x, y) => pintar(x, y),
        aoEntrar: (x, y, e) => { if (e.buttons === 1) pintar(x, y); },
        // Arremesso: o 1º clique num personagem escolhe quem voa; depois, o clique numa casa escolhe para onde.
        aoClicar: (x, y, nomeNoToken) => {
            if (ferramenta.tipo !== 'arremesso') return;
            if (!ferramenta.nome) {
                if (nomeNoToken) mudar({ nome: nomeNoToken, casa: null, pct: null, z: posicaoNaCena(ctx.jogadores?.[nomeNoToken], ctx.cenaRenderId)?.z || 0 });
                return;
            }
            mudar({ casa: { x, y }, pct: null });
        },
    };
}

// Botões na barra do Mapa (só Mestre, só no 2D).
export function BotoesEstruturas() {
    const { ctx, ferramenta, definir } = useFerramenta();
    const alvoSelecionado = useStore(s => s.alvoSelecionado);
    const ligado = useStore(s => arremessoAutomaticoLigado(s.cenario));
    if (!ctx?.isMestre || ctx.modo3D) return null;
    const abrirObstaculos = () => {
        if (ferramenta?.tipo === 'obstaculos') { definir(null); return; }
        definir({ tipo: 'obstaculos', cenaId: ctx.cenaRenderId, marcas: { ...(ctx.cenaAtual?.obstaculos || {}) }, pincel: 'duro', altura: 20 });
    };
    const abrirArremesso = () => {
        if (ferramenta?.tipo === 'arremesso') { definir(null); return; }
        // Já vem escolhido quem o Mestre estava olhando ou mirando, se estiver nesta cena.
        const sugestao = [ctx.inspecao?.id, String(alvoSelecionado || '').replace(/^pj:/, '')].find(n => n && posicaoNaCena(ctx.jogadores?.[n], ctx.cenaRenderId));
        definir({ tipo: 'arremesso', cenaId: ctx.cenaRenderId, nome: sugestao || '', casa: null, z: sugestao ? posicaoNaCena(ctx.jogadores[sugestao], ctx.cenaRenderId).z : 0, pct: null });
    };
    return (
        <div className="mapa-barra-grupo">
            <button type="button" className={`btn-neon estrutura-botao${ferramenta?.tipo === 'obstaculos' ? ' ativo' : ''}`} onClick={abrirObstaculos}>🧱 Obstáculos</button>
            <button type="button" className={`btn-neon estrutura-botao${ferramenta?.tipo === 'arremesso' ? ' ativo' : ''}`} onClick={abrirArremesso}>💥 Arremessar</button>
            <button type="button" className={`btn-neon estrutura-botao${ligado ? ' ativo' : ''}`} aria-pressed={ligado} title="Ligado: golpes fortes, Empurrões e Poder muito superior arremessam sozinhos. Desligado: só os Empurrões, e você confirma." onClick={() => alternarAutomatico(ligado, useStore.getState().cenario)}>💨 Automático: {ligado ? 'ligado' : 'desligado'}</button>
            <button type="button" className={`btn-neon estrutura-botao${ferramenta?.tipo === 'registro' ? ' ativo' : ''}`} onClick={() => definir(ferramenta?.tipo === 'registro' ? null : { tipo: 'registro', cenaId: ctx.cenaRenderId })}>📜 Arremessos</button>
            <button type="button" className={`btn-neon estrutura-botao${ferramenta?.tipo === 'agarrao' ? ' ativo' : ''}`} onClick={() => definir(ferramenta?.tipo === 'agarrao' ? null : { tipo: 'agarrao', cenaId: ctx.cenaRenderId })}>✊ Agarrão</button>
        </div>
    );
}

function PainelObstaculos({ ctx, ferramenta, definir, mudar }) {
    const config = useStore(s => s.sextaFeiraConfig);
    const [lendo, setLendo] = useState(false);
    const [aviso, setAviso] = useState('');
    const pronto = !!fundoGeradoDaCena(ctx.cenaAtual);
    const url = urlDoFundoDaCena(ctx.cenaAtual);

    const detectar = async () => {
        if (!config?.chaveGemini) { setAviso('A Sexta-Feira ainda não foi configurada para você: ponha a sua chave do Gemini em aba Sexta-Feira, ⚙️ Config, 🔑 Sua chave (ou peça ao Mestre para emprestar a da mesa).'); return; }
        setAviso('');
        setLendo(true);
        try {
            const sugeridas = await sugerirObstaculos({ url, chave: config.chaveGemini, modelo: config.modelo || MODELO_GEMINI_PADRAO, lado: tamanhoDaCena(ctx.cenaAtual) });
            const atual = useStore.getState?.()?.ferramentaMapa;
            // Se a ferramenta foi fechada (ou a cena trocada) enquanto a IA lia, a sugestão é descartada.
            if (atual?.tipo !== 'obstaculos' || atual.cenaId !== ferramenta.cenaId) return;
            mudar({ marcas: { ...sugeridas, ...atual.marcas } });
            setAviso(`A IA marcou ${Object.keys(sugeridas).length} casas. Confira, corrija com o pincel e clique em Salvar.`);
        } catch (e) {
            setAviso(e?.message || 'Não consegui ler a imagem.');
        } finally {
            setLendo(false);
        }
    };

    const salvar = async () => {
        const cenario = useStore.getState().cenario || {};
        const cena = cenario.lista?.[ferramenta.cenaId] || ctx.cenaAtual;
        const nova = { ...cena };
        if (Object.keys(ferramenta.marcas || {}).length > 0) nova.obstaculos = ferramenta.marcas;
        else delete nova.obstaculos;
        const ok = await salvarCenarioCompleto({ ...cenario, lista: { ...(cenario.lista || {}), [ferramenta.cenaId]: nova } });
        if (ok === false) { setAviso('Não foi possível salvar no servidor. Verifique sua conexão e tente de novo.'); return; }
        definir(null);
    };

    return (
        <div className="estrutura-painel" role="region" aria-label="Marcar obstáculos">
            <span>🧱 Clique ou arraste sobre as casas:</span>
            {CLASSES_OBSTACULO.map(c => (
                <button key={c.id} type="button" title={c.exemplo} aria-pressed={ferramenta.pincel === c.id} className={`estrutura-pincel obst-${c.id}${ferramenta.pincel === c.id ? ' ativo' : ''}`} onClick={() => mudar({ pincel: c.id, altura: c.altura })}>{c.nome}</button>
            ))}
            <button type="button" aria-pressed={ferramenta.pincel === SEM_OBSTACULO} className={`estrutura-pincel${ferramenta.pincel === SEM_OBSTACULO ? ' ativo' : ''}`} onClick={() => mudar({ pincel: SEM_OBSTACULO })}>🧽 Apagar</button>
            {ferramenta.pincel !== SEM_OBSTACULO && (
                <label className="estrutura-campo">Altura <input type="number" min="1" max="1000" className="input-neon" value={ferramenta.altura} onChange={e => mudar({ altura: e.target.value })} /> m</label>
            )}
            {!pronto && url && <button type="button" className="btn-neon estrutura-botao" onClick={detectar} disabled={lendo}>{lendo ? '✨ Olhando o mapa…' : '✨ Detectar com IA'}</button>}
            {Object.values(ferramenta.marcas || {}).some(m => m?.t === ESCOMBROS) && (
                <button type="button" className="btn-neon estrutura-botao" onClick={() => mudar({ marcas: consertarEscombros(ferramenta.marcas) })} title="Reconstrói o que foi destruído por arremessos">🔧 Consertar escombros</button>
            )}
            <button type="button" className="btn-neon estrutura-botao" onClick={() => mudar({ marcas: {} })} title={pronto ? 'Volta aos obstáculos originais do cenário pronto' : 'Apaga todas as marcas'}>{pronto ? '↺ Restaurar' : '🗑️ Limpar'}</button>
            <button type="button" className="btn-neon btn-green estrutura-botao" onClick={salvar}>💾 Salvar</button>
            <button type="button" className="btn-neon btn-red estrutura-botao" onClick={() => definir(null)}>Cancelar</button>
            {aviso && <span className="estrutura-aviso" role="status">{aviso}</span>}
        </div>
    );
}

function PainelArremesso({ ctx, ferramenta, definir, mudar }) {
    const { resultado } = useArremesso(ctx, ferramenta);
    const nomes = Object.keys(ctx.jogadores || {}).filter(n => posicaoNaCena(ctx.jogadores[n], ctx.cenaRenderId)).sort();
    const impacto = resultado?.impacto || null;
    const atravessou = resultado?.atravessou || [];
    const machuca = !!impacto || atravessou.length > 0;
    const pct = ferramenta.pct ?? resultado?.pctTotal ?? 0;
    const confirmar = () => {
        if (!resultado) return;
        const pedido = ferramenta.pedidoId ? useStore.getState().cenario?.empurroes?.[ferramenta.pedidoId] : null;
        if (pedido?.agarrao && pedido.alvo === ferramenta.nome) ctx.arremessarPersonagem(ferramenta.nome, resultado, machuca ? pct : 0, { atacante: pedido.atacante, fonte: 'Agarrão', motivo: 'agarrao' });
        else ctx.arremessarPersonagem(ferramenta.nome, resultado, machuca ? pct : 0);
        // Veio de um empurrão: o pedido foi atendido.
        if (ferramenta.pedidoId) removerEmpurrao(ferramenta.pedidoId);
        definir(null);
    };
    return (
        <div className="estrutura-painel" role="region" aria-label="Arremessar personagem">
            <label className="estrutura-campo">💥 Quem voa
                <select className="input-neon" aria-label="Quem é arremessado" value={ferramenta.nome} onChange={e => mudar({ nome: e.target.value, casa: null, pct: null, pedidoId: null, z: posicaoNaCena(ctx.jogadores?.[e.target.value], ctx.cenaRenderId)?.z || 0 })}>
                    <option value="">Escolha…</option>
                    {nomes.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
            </label>
            {ferramenta.nome && (
                <label className="estrutura-campo" title="Altura em que ele terminaria o voo. 0 = chão. Negativo = jogado com força para baixo.">Altura final
                    <input type="number" className="input-neon" aria-label="Altura final do arremesso em metros" value={ferramenta.z} onChange={e => mudar({ z: e.target.value, pct: null })} /> m
                </label>
            )}
            <label className="estrutura-campo" title="Com força suficiente (voo longo), ele atravessa a estrutura, que vira escombros">
                <input type="checkbox" checked={ferramenta.quebrar !== false} onChange={e => mudar({ quebrar: e.target.checked, pct: null })} /> 💣 Quebra estruturas
            </label>
            <span className="estrutura-aviso" role="status">
                {!ferramenta.nome && 'Clique num personagem no Mapa.'}
                {ferramenta.nome && !ferramenta.casa && 'Agora clique na casa para onde ele voaria.'}
                {atravessou.length > 0 && <>Atravessa <strong>{atravessou.map(a => a.nome).join(', ')}</strong>. </>}
                {resultado && impacto && <>Bate em <strong>{impacto.nome}</strong>.</>}
                {resultado && !machuca && 'Voo livre: não atinge nada.'}
                {resultado?.destruidas?.length > 0 && ctx.cenario?.tokensOcultos?.includes(ferramenta.nome) && ' ⚠️ Ele está escondido, mas os escombros aparecem para todos.'}
            </span>
            {machuca && (
                <label className="estrutura-campo" title="Dano Físico: as Resistências e os escudos do personagem ainda reduzem">Impacto
                    <input type="number" min="0" max="100" className="input-neon" aria-label="Dano de impacto em porcentagem da Vida" value={pct} onChange={e => mudar({ pct: e.target.value })} /> % da Vida
                </label>
            )}
            <button type="button" className="btn-neon btn-green estrutura-botao" onClick={confirmar} disabled={!resultado}>✅ Arremessar</button>
            <button type="button" className="btn-neon btn-red estrutura-botao" onClick={() => definir(null)}>Cancelar</button>
        </div>
    );
}

// 👊 Empurrões que os golpes pediram nesta cena (core/empurrao.js): um clique monta o arremesso para o Mestre conferir.
// Os empurrões que esperam o Mestre nesta cena. No automático só aparece o que ficou para ele: sem direção, ou antigo
// demais para voar sozinho.
export function pedidosParaOMestre(cenario, cenaId, agora = Date.now()) {
    const ligado = arremessoAutomaticoLigado(cenario);
    return listarPedidos(cenario, cenaId).filter(p => !ligado || !p.auto || p.manual
        || Math.abs(agora - (p.criadoEm || 0)) > VALIDADE_PEDIDO_MS
        || (p.executor && !p.tentativa && Math.abs(agora - (p.criadoEm || 0)) > RESERVA_ABANDONADA_MS)); // quem reservou caiu antes de executar
}

function PedidosDeEmpurrao({ ctx, ferramenta, definir }) {
    const cenario = useStore(s => s.cenario);
    if (!ctx?.isMestre) return null;
    const pedidos = pedidosParaOMestre(cenario, ctx.cenaRenderId);
    if (pedidos.length === 0) return null;
    const montar = (p) => {
        const alvo = posicaoNaCena(ctx.jogadores?.[p.alvo], ctx.cenaRenderId);
        if (!alvo) return;
        const atacante = posicaoNaCena(ctx.jogadores?.[p.atacante], ctx.cenaRenderId);
        const destino = p.agarrao ? destinoDoAgarrao({ posAtacante: atacante, posAlvo: alvo, direcao: p.direcao, casas: p.casas, escala: ctx.cenaAtual?.escala })
            : p.tec?.puxa ? trajetoriaAutomatica(atacante, alvo, p.casas, ctx.cenaAtual?.escala, true) : destinoDoEmpurrao(atacante, alvo, p.casas);
        const casa = destino ? { x: destino.x, y: destino.y } : null;
        definir?.({ tipo: 'arremesso', cenaId: ctx.cenaRenderId, nome: p.alvo, casa, z: (p.tec?.puxa || p.agarrao) && destino ? destino.z : alvo.z, pct: null, pedidoId: p.id });
    };
    return (
        <div className="estrutura-pedidos" role="region" aria-label="Empurrões esperando">
            {pedidos.map(p => {
                const noMapa = !!posicaoNaCena(ctx.jogadores?.[p.alvo], ctx.cenaRenderId);
                return (
                    <div key={p.id} className={`estrutura-pedido${ferramenta?.pedidoId === p.id ? ' ativo' : ''}`}>
                        <span>👊 <strong>{p.atacante}</strong> {p.agarrao ? 'arremessa (agarrão)' : p.tec?.puxa ? 'puxa' : 'empurra'} <strong>{p.alvo}</strong> {p.casas} casa(s) · {p.fonte}{noMapa ? '' : ' (saiu do Mapa)'}</span>
                        <button type="button" className="btn-neon estrutura-botao" onClick={() => montar(p)} disabled={!noMapa || ctx.modo3D}>💥 Ver arremesso</button>
                        <button type="button" className="btn-neon btn-red estrutura-botao" aria-label={`Ignorar o empurrão em ${p.alvo}`} onClick={() => { removerEmpurrao(p.id); if (ferramenta?.pedidoId === p.id) definir?.(null); }}>Ignorar</button>
                    </div>
                );
            })}
        </div>
    );
}

const RESERVA_ABANDONADA_MS = 30000;

// Ao desligar ou religar, o que estava esperando passa para o Mestre confirmar: nada voa de surpresa.
function alternarAutomatico(ligado, cenario) {
    const alteracoes = { arremessoManual: ligado ? true : null };
    Object.values(cenario?.empurroes || {}).forEach(p => { if (p?.id && p.auto) alteracoes[`empurroes/${p.id}/manual`] = true; });
    gravarNoCenario(alteracoes);
}

const AJUDAS = { vantagem: 'vantagem', facil: 'muito facilitado', sucesso: 'sucesso', recusar: 'recusada' };
const MOTIVOS = { agarrao: 'agarrão', empurra: 'golpe que empurra', golpe: 'golpe forte', poder: 'Poder muito superior' };
const linhaDoDado = (d) => `d20 ${d.dado} + ${d.mod} = ${d.total}`;

function descreverTeste(teste) {
    if (teste.automatico) return `Falha automática: ${teste.automatico}.`;
    return `Atacante (${teste.atacante.atributo || 'Força'}) ${linhaDoDado(teste.atacante)} × alvo (${teste.alvo.atributo}) ${linhaDoDado(teste.alvo)}${teste.desvantagem ? ', com desvantagem' : ''}.`;
}

const CHAVE_OCULTAR = 'rpgArremessoOcultarValores';
const lerOcultar = () => { try { return localStorage.getItem(CHAVE_OCULTAR) === '1'; } catch (e) { return false; } };

// 📜 O que já voou (ou se segurou), com os testes secretos e o Reverter. Vive só no aparelho do Mestre.
function PainelRegistro({ definir }) {
    const registro = useStore(s => s.registroArremessos);
    const sempre = useStore(s => s.cenario?.tentativaSempre === true);
    const [ocultar, setOcultar] = useState(lerOcultar);
    useEffect(() => { useStore.getState().setRegistroArremessos?.(lerRegistro()); }, []);
    const alternar = () => {
        try { localStorage.setItem(CHAVE_OCULTAR, ocultar ? '0' : '1'); } catch (e) { /* vale só nesta tela */ }
        setOcultar(!ocultar);
    };
    const itens = [...(registro || [])].reverse();
    return (
        <div className="estrutura-painel arremesso-registro" role="region" aria-label="Registro de arremessos">
            <div className="arremesso-registro-topo">
                <strong>📜 Arremessos (só você vê)</strong>
                <label className="estrutura-campo" title="Desligado: o jogador só é chamado a descrever a tentativa nos casos difíceis.">
                    <input type="checkbox" checked={sempre} onChange={e => gravarNoCenario({ tentativaSempre: e.target.checked ? true : null })} /> Sempre oferecer a tentativa
                </label>
                <button type="button" className="btn-neon estrutura-botao" aria-pressed={ocultar} onClick={alternar}>{ocultar ? '👁️ Mostrar valores' : '🙈 Ocultar valores'}</button>
                <button type="button" className="btn-neon btn-red estrutura-botao" onClick={() => definir(null)}>Fechar</button>
            </div>
            {itens.length === 0 && <span className="estrutura-aviso">Nenhum arremesso ainda neste aparelho.</span>}
            {itens.map(e => (
                <div key={e.id} className={`arremesso-item${e.desfeito ? ' desfeito' : ''}`}>
                    <span>
                        <strong>{e.nome}</strong> {e.resistiu ? 'se segurou' : 'voou'}
                        {e.atacante ? ` · golpe de ${e.atacante} (${e.fonte}${e.motivo ? `, ${MOTIVOS[e.motivo] || e.motivo}` : ''})` : ' · arremesso manual'}
                        {e.estruturas?.length > 0 && ` · destruiu: ${e.estruturas.join(', ')} (${e.quebradas.length} casa(s))`}
                        {e.impacto && ` · bateu em: ${e.impacto}`}
                        {e.desfeito && ' · desfeito'}
                    </span>
                    {e.tentativa && <span>“{e.tentativa}” → {AJUDAS[e.decisao] || 'recusada'}</span>}
                    {!ocultar && e.teste && <span className="arremesso-valores">{descreverTeste(e.teste)}</span>}
                    {!ocultar && e.dano && <span className="arremesso-valores">Impacto: {e.dano.pct}% da Vida (antes das Resistências).</span>}
                    {!e.resistiu && !e.desfeito && (
                        <button type="button" className="btn-neon estrutura-botao" onClick={() => reverterArremesso(e.id)} title="Devolve posição, Vida do impacto e estruturas. O que os gatilhos fizeram não volta.">↩️ Reverter</button>
                    )}
                </div>
            ))}
        </div>
    );
}

// ✨ O último arremesso (cenario.efeitoArremesso) enquanto está sendo animado (2,5 s), se for desta cena; senão null.
// Usado pelo 2D (classes nas casas, abaixo) e pelo 3D (core/arremesso3D.js).
export function useEfeitoArremessoAtivo(cenaId) {
    const efeito = useStore(s => s.cenario?.efeitoArremesso);
    const visto = useRef(efeito?.id);
    const ultimo = useRef(efeito);
    ultimo.current = efeito;
    const efeitoId = efeito?.id;
    const [ativo, setAtivo] = useState(null);
    useEffect(() => {
        const efeito = ultimo.current;
        if (!efeitoId || efeitoId === visto.current) return undefined;
        visto.current = efeitoId;
        // Um efeito antigo que só chegou agora (a mesa acabou de carregar) não é reencenado.
        if (Math.abs(Date.now() - (efeito.ts || 0)) > VALIDADE_PEDIDO_MS) return undefined; // folga para relógios diferentes
        setAtivo(efeito);
        const t = setTimeout(() => setAtivo(null), 2500);
        return () => clearTimeout(t);
    }, [efeitoId]); // pelo id: cada atualização do cenário recria o objeto e cancelaria o fim da animação
    return ativo && ativo.cenaId === cenaId ? ativo : null;
}

// ✨ Animação do último arremesso no 2D, para todos: rastro, impacto e estruturas quebrando (classes nas casas).
export function classesDoArremesso(ativo) {
    if (!ativo) return () => '';
    const rota = new Set((ativo.rota || []).map(([x, y]) => chaveCasa(x, y)));
    const quebradas = new Set((ativo.quebradas || []).map(([x, y]) => chaveCasa(x, y)));
    const impacto = ativo.impacto ? chaveCasa(ativo.impacto[0], ativo.impacto[1]) : '';
    return (x, y) => {
        const chave = chaveCasa(x, y);
        if (quebradas.has(chave)) return ' arr-anim-quebra';
        if (chave === impacto) return ' arr-anim-impacto';
        return rota.has(chave) ? ' arr-anim-rastro' : '';
    };
}

export function useAnimacaoArremesso(cenaId) {
    return classesDoArremesso(useEfeitoArremessoAtivo(cenaId));
}

// ✊ O Mestre registra quem segura quem (os golpes que aplicam Agarrado já registram sozinhos).
function PainelAgarrao({ ctx, definir }) {
    const [quem, setQuem] = useState('');
    const [alvo, setAlvo] = useState('');
    const nomes = Object.keys(ctx.jogadores || {}).filter(n => posicaoNaCena(ctx.jogadores[n], ctx.cenaRenderId)).sort();
    const opcoes = nomes.map(n => <option key={n} value={n}>{n}</option>);
    const pares = listarAgarroes(ctx.jogadores);
    const criar = () => {
        if (agarrar(quem, alvo)) { avisarAgarrao(`✊ ${quem} agarrou ${alvo}.`, [quem, alvo], ctx.cenaRenderId); setAlvo(''); }
    };
    return (
        <div className="estrutura-painel" role="region" aria-label="Agarrão">
            <label className="estrutura-campo">✊ Quem agarra
                <select className="input-neon" aria-label="Quem agarra" value={quem} onChange={e => setQuem(e.target.value)}><option value="">Escolha…</option>{opcoes}</select>
            </label>
            <label className="estrutura-campo">Quem é agarrado
                <select className="input-neon" aria-label="Quem é agarrado" value={alvo} onChange={e => setAlvo(e.target.value)}><option value="">Escolha…</option>{opcoes}</select>
            </label>
            <button type="button" className="btn-neon btn-green estrutura-botao" onClick={criar} disabled={!quem || !alvo || quem === alvo}>Agarrar</button>
            {pares.map(p => (
                <span key={p.alvo} className="estrutura-campo">
                    {p.agarrador} → {p.alvo}
                    <button type="button" className="btn-neon btn-red estrutura-botao" aria-label={`Soltar ${p.alvo}`} onClick={() => soltar(p.alvo)}>Soltar</button>
                </span>
            ))}
            <button type="button" className="btn-neon btn-red estrutura-botao" onClick={() => definir(null)}>Fechar</button>
        </div>
    );
}

// 🔮 HUD 3D (esfera "Estruturas e arremesso"): o que dá para fazer sem clicar nas casas da grade 2D — automático,
// registro, agarrão e os empurrões esperando. Marcar obstáculos e mirar um arremesso à mão continuam no 2D.
export function PainelEstruturas3D() {
    const { ctx, ferramenta, definir } = useFerramenta();
    const ligado = useStore(s => arremessoAutomaticoLigado(s.cenario));
    // Fechar o painel fecha o Registro/Agarrão aberto aqui (a ferramenta é a mesma do 2D: não fica aberta escondida).
    useEffect(() => () => {
        const atual = useStore.getState?.()?.ferramentaMapa;
        if (atual && (atual.tipo === 'registro' || atual.tipo === 'agarrao')) useStore.getState().setFerramentaMapa?.(null);
    }, []);
    if (!ctx?.isMestre) return null;
    // Uma ferramenta de grade (obstáculos/arremesso) aberta no 2D não tem o que mostrar aqui.
    const aberta = ferramenta?.tipo === 'registro' || ferramenta?.tipo === 'agarrao' ? ferramenta.tipo : '';
    const alternar = (tipo) => definir(aberta === tipo ? null : { tipo, cenaId: ctx.cenaRenderId });
    const props = { ctx, ferramenta, definir };
    return (
        <div className="estruturas-3d">
            <div className="mapa-barra-grupo">
                <button type="button" className={`btn-neon estrutura-botao${ligado ? ' ativo' : ''}`} aria-pressed={ligado} title="Ligado: golpes fortes, Empurrões e Poder muito superior arremessam sozinhos. Desligado: só os Empurrões, e você confirma." onClick={() => alternarAutomatico(ligado, useStore.getState().cenario)}>💨 Automático: {ligado ? 'ligado' : 'desligado'}</button>
                <button type="button" className={`btn-neon estrutura-botao${aberta === 'registro' ? ' ativo' : ''}`} aria-pressed={aberta === 'registro'} onClick={() => alternar('registro')}>📜 Arremessos</button>
                <button type="button" className={`btn-neon estrutura-botao${aberta === 'agarrao' ? ' ativo' : ''}`} aria-pressed={aberta === 'agarrao'} onClick={() => alternar('agarrao')}>✊ Agarrão</button>
            </div>
            <PedidosDeEmpurrao {...props} />
            {aberta === 'registro' && <PainelRegistro {...props} />}
            {aberta === 'agarrao' && <PainelAgarrao {...props} />}
            <span className="estrutura-aviso">🧱 Marcar obstáculos e mirar um arremesso à mão: no mapa 2D.</span>
        </div>
    );
}

export function PainelEstruturas() {
    const { ctx, ferramenta, definir, mudar } = useFerramenta();
    const bruta = useStore(s => s.ferramentaMapa);
    // Trocar de cena ou deixar de ser Mestre fecha a ferramenta.
    const sobrando = !!bruta && !ferramenta;
    useEffect(() => { if (sobrando) definir?.(null); }, [sobrando, definir]);
    const props = { ctx, ferramenta, definir, mudar };
    return (
        <>
            <PedidosDeEmpurrao {...props} />
            {ferramenta?.tipo === 'obstaculos' && <PainelObstaculos {...props} />}
            {ferramenta?.tipo === 'arremesso' && <PainelArremesso {...props} />}
            {ferramenta?.tipo === 'registro' && <PainelRegistro {...props} />}
            {ferramenta?.tipo === 'agarrao' && <PainelAgarrao {...props} />}
        </>
    );
}
