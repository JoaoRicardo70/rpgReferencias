import { ocultoPara } from '../../core/invocacao';
import React, { useContext, useEffect, useMemo } from 'react';
import { resumoDeMovimento, textoDeMovimento } from '../../core/movimentoInfo';
import { useMapaForm, urlSeguraParaCss, MAP_SIZE } from './MapaFormContext';
import Tabuleiro3D from './Tabuleiro3D';
import { getAlcanceMaximo } from '../../core/alcance';
import { enviarPing } from '../../services/ping';
import { useEfeitosDePoder3D } from './EfeitosPoder3D';
import { useMirarNoMapa, useNomeDoAlvoMirado } from './MiraNoMapa3D';
import { estadosDoStandee } from '../../core/estadosNoStandee';
import MapaPalco3D from './MapaPalco3D';
import MapaMundi from './MapaMundi';
import MapaViewport from './MapaViewport';
import { BotoesEstruturas, PainelEstruturas, useEstruturasNaGrade, useEfeitoArremessoAtivo, classesDoArremesso } from './FerramentasEstruturas';
import { chaveCasa, ESCOMBROS } from '../../core/obstaculos';
import { urlDoFundoDaCena } from './cenarioCanvas';
import { MapaSessaoRP } from './MapaVoz';
import useStore from '../../stores/useStore';
import { expansoesAbertas, sanitizar } from '../../core/expansaoDominio';
import { areaDoDominioSimples } from '../../core/dominioSimples';
import { zonasDasAuras } from '../../core/auraTurno';
import { getTipoPersonagem } from '../../core/tipoPersonagem';
import { textoDaPercepcao } from '../../core/percepcaoCega';
import { idAlvoPersonagem, motivoBloqueioAlvo } from '../../core/alvoCombate';

// 🔥 NOVO: CONSUMINDO A VOZ GLOBAL DO APP 🔥
import { VoiceContext } from '../../hooks/VoiceContext'; 
import { altitudeDoCampo, textoDoBotaoDeVoo } from '../../core/altitudeNoMapa';
import { INTERVALO_DO_PASSO_NPC } from '../../core/teclado3D';

const FALLBACK = <div style={{ color: '#888', padding: 10 }}>Mapa provider não encontrado</div>;

export function MapaAreaCentral() {
    const ctx = useMapaForm();
    const chatCtx = useContext(VoiceContext); // <-- Lendo a Voz Imortal!
    
    if (!ctx) return FALLBACK;
    const { isModoRP, isMestre, mestreVendoRP, meuNome, cenario, isPresenteNaTaverna, minhaFicha, personagens, togglePresencaTaverna, getAvatarInfo, fmt } = ctx;

    if (isModoRP && (!isMestre || mestreVendoRP)) {
        return <MapaSessaoRP 
            chatCtx={chatCtx} meuNome={meuNome} minhaFicha={minhaFicha} personagens={personagens} 
            cenario={cenario} isPresenteNaTaverna={isPresenteNaTaverna} togglePresencaTaverna={togglePresencaTaverna} 
            getAvatarInfo={getAvatarInfo} fmt={fmt} 
        />;
    }
    
    return (
        <MapaMundi>
            <MapaControlesSuperiores />
            <MapaVisao />
        </MapaMundi>
    );
}

export function MapaControlesSuperiores() {
    const ctx = useMapaForm();
    if (!ctx) return FALLBACK;
    
    const {
        modo3D, setModo3D, isMestre, souCriador,
        cenaVisualizadaId, cenaAtivaIdGlobal, cenaAtual,
        altitudeInput, setAltitudeInput, cenario, ativarCena, estouNoMapa, removerTokenDoMapa, meuNome, nomeMovimento, alvoSelecionado, minhaFicha,
        vooAqui, voarAqui
    } = ctx;
    // 👣 Movimento (informativo): bônus em quadrados, velocidade 0 e quadrados percorridos no turno (core/movimentoInfo.js). O Mapa não limita o deslocamento.
    const textoMovimento = textoDeMovimento(resumoDeMovimento(minhaFicha, meuNome));
    // O Mestre com uma Entidade selecionada move a Entidade ao clicar numa casa: a dica/botão do próprio personagem não se aplica.
    
    return (
        <div className="mapa-barra">
            <div className="mapa-barra-grupo">
                <span style={{ color: isMestre && cenaVisualizadaId && cenaVisualizadaId !== cenaAtivaIdGlobal ? '#0088ff' : '#ffcc00', fontWeight: 'bold' }}>
                    {isMestre && cenaVisualizadaId && cenaVisualizadaId !== cenaAtivaIdGlobal ? '👁️ Previsão:' : 'Cena:'}
                </span>
                
                {isMestre ? (
                    <select 
                        title="Para criar cenas novas, abra a aba 🎬 Cenas acima"
                        className="input-neon" 
                        value={cenaAtivaIdGlobal} 
                        onChange={(e) => ativarCena(e.target.value)}
                        style={{ padding: '2px 5px', height: '26px', margin: 0, borderColor: '#ffcc00', color: '#ffcc00', fontWeight: 'bold', cursor: 'pointer' }}
                    >
                        {Object.entries(cenario?.lista || {}).filter(([id, c]) => !c.apenasCriador || souCriador || cenaAtivaIdGlobal === id).map(([id, c]) => (
                            <option key={id} value={id}>{c.nome}</option>
                        ))}
                    </select>
                ) : (
                    <span style={{ color: '#fff', fontWeight: 'bold' }}>{cenaAtual.nome}</span>
                )}
                
                <span style={{color: '#888', fontWeight: 'normal'}}>(1Q = {cenaAtual.escala}{cenaAtual.unidade})</span>
            </div>

            <div className="mapa-barra-grupo mapa-barra-fim">
                <span style={{ color: '#00ccff', fontWeight: 'bold' }}>Z:</span>
                <input className="input-neon" type="number" value={altitudeInput} onChange={e => setAltitudeInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && voarAqui) voarAqui(); }} style={{ width: 50, padding: 2, height: 24, borderColor: '#00ccff', color: '#fff', margin: 0 }} title="Altitude (metros): escolha a altura e clique numa casa, ou use o botão para subir/descer onde está" aria-label="Altitude em metros" />
                <span style={{ color: '#888' }}>m</span>
                {/* 🕊️ Subir/descer sem sair da casa (core/altitudeNoMapa.js): pede a mesma confirmação de qualquer movimento. */}
                {vooAqui && voarAqui && (
                    <button type="button" className="btn-neon mapa-voar-aqui" onClick={voarAqui} title={`${nomeMovimento || meuNome}: de ${vooAqui.de} m para ${vooAqui.para} m, na mesma casa`}>
                        {textoDoBotaoDeVoo(vooAqui)}
                    </button>
                )}
            </div>
            {textoMovimento && <span className="mapa-movimento-info" title="Informativo: o Mapa não limita o seu deslocamento por isso.">{textoMovimento}</span>}
            {estouNoMapa ? (
                <button type="button" className="btn-neon" onClick={() => removerTokenDoMapa(nomeMovimento || meuNome)} style={{ padding: '2px 10px', margin: 0 }} title={nomeMovimento && nomeMovimento !== meuNome ? `Tira ${nomeMovimento} do Mapa (para voltar, clique numa casa)` : 'Tira o seu personagem do Mapa (para voltar, clique numa casa)'}>🚪 Sair do Mapa</button>
            ) : (
                <span className="mapa-entrar-dica">📍 Clique numa casa para colocar {nomeMovimento && nomeMovimento !== meuNome ? nomeMovimento : 'o seu personagem'}</span>
            )}
            <BotoesEstruturas />
            <button className={`btn-neon ${modo3D ? 'btn-gold' : ''}`} onClick={() => setModo3D(!modo3D)} style={{ padding: '2px 10px', margin: 0, borderColor: modo3D ? '#ffcc00' : '#00ffcc' }}>
                {modo3D ? '🌌 2D' : '🌌 3D'}
            </button>
        </div>
    );
}

export function MapaVisao() {
    const ctx = useMapaForm();
    const setAlvoSelecionado = useStore(s => s.setAlvoSelecionado);
    const escolhendoCasa = useStore(s => s.escolhendoCasa);
    const miradoFantasma = useStore(s => s.miradoFantasma);
    const setEscolhendoCasa = useStore(s => s.setEscolhendoCasa);
    const ehMestreAgora = useStore(s => s.isMestre);
    // A escolha de casa não pode ficar "armada" depois de sair do Mapa ou de deixar de ser Mestre.
    const limparEscolha = () => { if (typeof setEscolhendoCasa === 'function') setEscolhendoCasa(null); };
    useEffect(() => limparEscolha, []); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { if (!ehMestreAgora) limparEscolha(); }, [ehMestreAgora]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!ctx) return FALLBACK;
    return <MapaVisaoGrade ctx={ctx} setAlvoSelecionado={setAlvoSelecionado} escolhendoCasa={escolhendoCasa} miradoFantasma={miradoFantasma} limparEscolha={limparEscolha} />;
}

function MapaVisaoGrade({ ctx, setAlvoSelecionado, escolhendoCasa, miradoFantasma, limparEscolha }) {
    // 🧱💥 Marcar obstáculos / arremessar (só Mestre): enquanto abertas, os cliques nas casas são delas.
    const estruturas = useEstruturasNaGrade();
    const efeitoArremesso = useEfeitoArremessoAtivo(ctx.cenaRenderId);
    const animacaoDe = classesDoArremesso(efeitoArremesso);
    const {
        modo3D, tamanhoCelula, cenaAtual, cells, tokenMap,
        cenaRenderId, tokens3D, pedirMovimento, movimentoPendente, confirmarMovimento, cancelarMovimento, getAvatarInfo,
        meuNome, nomeMovimento, corDoJogador, overridesCompendio, cenario, isMestre, inspecionar, inspecao, alvoSelecionado,
        cegueira = null, setTamanhoCelula, altitudeInput, moverPorTeclado, movendoNpc
    } = ctx;
    // 🗺️ O lado do mapa da cena (30 nas de sempre; 45/60 nas maiores).
    const ladoMapa = ctx.tamanhoMapa || MAP_SIZE;
    // Onde está quem eu movo, para o botão "ir até o meu personagem".
    const casaDeQuemMovo = Object.entries(tokenMap || {}).find(([, lista]) => (lista || []).some(tk => tk.nome === (nomeMovimento || meuNome)));
    const foco = casaDeQuemMovo ? (([x, y]) => ({ x, y }))(casaDeQuemMovo[0].split(',').map(Number)) : null;
    const cego = cegueira !== null;
    // ✨ Item 7: os golpes do feed viram efeitos no 3D (só no 3D; o Cego não vê).
    const efeitosPoder = useEfeitosDePoder3D(!!modo3D && !cego);
    const naoDistingue = cego && cegueira < 2;
    // 🎯 No 3D, clicar num personagem mira nele (clicar de novo solta), além de abrir o resumo dele.
    const mirarNoMapa = useMirarNoMapa();
    // 🩸 Item 8: as condições de cada um vão em cima do standee no 3D (da ficha percebida, com ilusões; vulto não leva).
    const jogadoresDoMapa = ctx.jogadores;
    const tokensComEstados = useMemo(() => (Array.isArray(tokens3D) ? tokens3D : []).map(tk => {
        if (!modo3D || tk.vulto) return tk;
        const estados = estadosDoStandee(jogadoresDoMapa && jogadoresDoMapa[tk.nome]);
        return estados.itens.length > 0 ? { ...tk, estados } : tk;
    }), [tokens3D, jogadoresDoMapa, modo3D]);
    const nomeDoAlvo3D = useNomeDoAlvoMirado();
    // 🎯 Dá para mirar num vulto (as mesmas regras de quem pode ser alvo); o nome continua escondido (useCegueira.js).
    const mirarVulto = (nome) => {
        const id = idAlvoPersonagem(nome);
        if (alvoSelecionado === id) { setAlvoSelecionado(null); return; }
        const ficha = ctx.jogadores?.[nome];
        const bloqueio = motivoBloqueioAlvo({ fichaAtor: ctx.minhaFicha, atorEhMestre: isMestre, alvo: { isPersonagem: true, tipoPersonagem: getTipoPersonagem(ficha), ficha } });
        if (bloqueio) { alert('Não dá para mirar nesse vulto.'); return; }
        setAlvoSelecionado(id);
    };

    // 🕶️ Cego: sem perceber nada não há zonas; com vultos elas aparecem sem nome.
    const zonasCena = cegueira === 0 ? [] : (cenario?.zonas || []).filter(z => (z.cenaId || 'default') === cenaRenderId);
    // 🌀 Expansões de Domínio abertas nesta cena (core/expansaoDominio.js); o Cego que não percebe nada não as vê.
    const fichasDaCena = { ...(ctx.jogadores || {}), ...(meuNome && ctx.minhaFicha ? { [sanitizar(meuNome)]: ctx.minhaFicha } : {}) };
    // A Especial com plano (Alma) não desenha área: quem está no plano fica onde estava (core/planoExpansao.js).
    const expansoesCena = cegueira === 0 ? [] : expansoesAbertas(fichasDaCena, cenaRenderId).filter(e => !e.ativa.plano);
    // 🛡️ Domínios Simples ligados (acompanham o token). Token oculto: só o Mestre vê.
    const dominiosSimplesCena = cegueira === 0 ? [] : Object.keys(fichasDaCena)
        .filter(n => !ocultoPara({ nome: n, ficha: fichasDaCena[n], tokensOcultos: cenario?.tokensOcultos, isMestre, meuNome }))
        .map(n => ({ dono: n, area: areaDoDominioSimples(fichasDaCena[n], cenario) }))
        .filter(d => d.area && d.area.cenaId === cenaRenderId);
    // 🌩️ Auras por turno ligadas, desenhadas como Zonas (só no 3D). Token oculto: só o Mestre vê.
    const aurasDaCena = cegueira === 0 || !modo3D ? [] : Object.keys(fichasDaCena)
        .filter(n => !ocultoPara({ nome: n, ficha: fichasDaCena[n], tokensOcultos: cenario?.tokensOcultos, isMestre, meuNome }))
        .flatMap(n => zonasDasAuras(n, fichasDaCena[n], cenaRenderId, { verSecretas: isMestre || n === sanitizar(meuNome || '') }));
    const avisoEscolha = isMestre && escolhendoCasa ? (
        <div className="mapa-escolher-casa" role="status">
            📍 Clique numa casa para posicionar o efeito da ilusão.
            <button type="button" className="btn-neon btn-red" onClick={limparEscolha}>Cancelar</button>
        </div>
    ) : null;
    const avisoCego = cego ? <div className="mapa-cego-aviso" role="status">{textoDaPercepcao(cegueira)}</div> : null;

    const barraConfirmacao = movimentoPendente ? (
        <div className="movimento-pendente" role="alertdialog" aria-label="Confirmar movimento">
            <span>📍 Mover <strong>{nomeMovimento || meuNome}</strong> para <strong>({movimentoPendente.x}, {movimentoPendente.y})</strong>{altitudeDoCampo(altitudeInput) !== 0 && <> a <strong>{altitudeDoCampo(altitudeInput)} m</strong> de altura</>}?</span>
            <button type="button" className="btn-neon btn-green movimento-pendente-btn" onClick={confirmarMovimento}>✅ Ir para lá</button>
            <button type="button" className="btn-neon btn-red movimento-pendente-btn" onClick={cancelarMovimento}>✖ Ficar</button>
        </div>
    ) : null;

    if (modo3D) {
        // 🖥️ HUD 3D (etapa a): o Palco decide se o tabuleiro fica na página ou em tela cheia; os avisos vão junto.
        return (
            <MapaPalco3D avisos={<>{avisoEscolha}{avisoCego}{barraConfirmacao}</>}>
                <Tabuleiro3D mapSize={ladoMapa} tokens={tokensComEstados} moverJogador={pedirMovimento} mapUrl={cego ? '' : urlDoFundoDaCena(cenaAtual)} escuro={cego} cena={cenaAtual} focoNome={nomeMovimento || meuNome} arremesso={cego ? null : efeitoArremesso} moverPorTeclado={moverPorTeclado} intervaloDoTeclado={movendoNpc ? INTERVALO_DO_PASSO_NPC : undefined} efeitosPoder={efeitosPoder} alvoNome={nomeDoAlvo3D} alcanceRegua={nomeMovimento ? null : getAlcanceMaximo(ctx.minhaFicha, { padrao: null })} zonas={[...zonasCena, ...aurasDaCena]} zonasSemNome={!!naoDistingue} pings={cego ? null : cenario?.pings} aoPingar={(x, y, z) => enviarPing({ x, y, z, cenaId: cenaRenderId })} corDe={corDoJogador} cenaId={cenaRenderId} inspecionarToken={(nome) => { if (naoDistingue && nome !== meuNome) { mirarVulto(nome); return; } inspecionar('jogador', nome); if (!(isMestre && escolhendoCasa)) mirarNoMapa(nome); }} />
            </MapaPalco3D>
        );
    }

    // 🏞️ A imagem da cena (pronta ou enviada pelo Mestre) cobre exatamente as casas e rola junto com elas: todos veem o mesmo
    // alinhamento, em qualquer tamanho de tela.
    const ladoGrade = ladoMapa * tamanhoCelula + (ladoMapa - 1);
    return (
        <>
        {avisoEscolha}
        {avisoCego}
        {barraConfirmacao}
        <PainelEstruturas />
        <MapaViewport mapSize={ladoMapa} tamanhoCelula={tamanhoCelula} setTamanhoCelula={setTamanhoCelula} foco={foco} semArrasto={!!estruturas?.pintando}>
        <div id="combat-grid" className={`fade-in${cego ? ' mapa-cego' : ''}`} style={{
            display: 'grid', gridTemplateColumns: `repeat(${ladoMapa}, ${tamanhoCelula}px)`, gap: 1,
            width: ladoGrade + 10, background: 'rgba(0,0,0,0.3)', padding: 5, borderRadius: 5,
            backgroundImage: cego ? 'none' : urlSeguraParaCss(urlDoFundoDaCena(cenaAtual)), 
            backgroundSize: `${ladoGrade}px ${ladoGrade}px`,
            backgroundRepeat: 'no-repeat',
            backgroundPosition: '5px 5px',
            position: 'relative'
        }}>
            {zonasCena.map(z => (
                <div key={z.id} style={{
                    position: 'absolute', pointerEvents: 'none', zIndex: 3,
                    left: 5 + (z.x - z.raio) * (tamanhoCelula + 1),
                    top: 5 + (z.y - z.raio) * (tamanhoCelula + 1),
                    width: (z.raio * 2 + 1) * tamanhoCelula + (z.raio * 2), 
                    height: (z.raio * 2 + 1) * tamanhoCelula + (z.raio * 2),
                    background: `rgba(${z.rgb || '255,0,0'}, 0.2)`,
                    border: `3px dashed rgba(${z.rgb || '255,0,0'}, 0.9)`,
                    boxShadow: `inset 0 0 20px rgba(${z.rgb}, 0.5)`,
                    borderRadius: '8px',
                    display: 'flex', alignItems: 'flex-start', justifyContent: 'center'
                }}>
                    <span style={{ background: 'rgba(0,0,0,0.7)', color: '#fff', fontSize: '0.7em', padding: '2px 8px', borderRadius: '0 0 8px 8px', borderBottom: `1px solid rgba(${z.rgb}, 0.8)`, borderLeft: `1px solid rgba(${z.rgb}, 0.8)`, borderRight: `1px solid rgba(${z.rgb}, 0.8)`, fontWeight: 'bold' }}>
                        {naoDistingue ? '?' : z.nome}
                    </span>
                </div>
            ))}

            {expansoesCena.map(({ dono, poder, ativa }) => (
                <div key={`exp-${dono}-${poder.id}`} className={`expansao-area expansao-area--${(poder.expansao && poder.expansao.tipo) || 'fechada'}`} style={{
                    left: 5 + (ativa.x - ativa.raio) * (tamanhoCelula + 1),
                    top: 5 + (ativa.y - ativa.raio) * (tamanhoCelula + 1),
                    width: (ativa.raio * 2 + 1) * tamanhoCelula + (ativa.raio * 2),
                    height: (ativa.raio * 2 + 1) * tamanhoCelula + (ativa.raio * 2),
                }}>
                    {/* Dono com o token oculto: a área aparece, mas sem o nome da Expansão para os jogadores */}
                    <span className="expansao-area-rotulo">🌀 {naoDistingue || (!isMestre && (cenario?.tokensOcultos || []).includes(dono)) ? 'Expansão de Domínio' : poder.nome}</span>
                </div>
            ))}

            {dominiosSimplesCena.map(({ dono, area }) => (
                <div key={`ds-${dono}`} className="expansao-area expansao-area--simples" style={{
                    left: 5 + (area.x - area.raio) * (tamanhoCelula + 1),
                    top: 5 + (area.y - area.raio) * (tamanhoCelula + 1),
                    width: (area.raio * 2 + 1) * tamanhoCelula + (area.raio * 2),
                    height: (area.raio * 2 + 1) * tamanhoCelula + (area.raio * 2),
                }} />
            ))}

            {cells.map((cell) => {
                const key = `${cell.x},${cell.y}`;
                const tokensNestaCelula = tokenMap[key] || [];
                // 👥 Oculto: o Mestre vê tudo e o dono vê as próprias cópias invisíveis (core/invocacao.js).
                const visivelTokens = tokensNestaCelula.filter(tk => !ocultoPara({ nome: tk.nome, ficha: tk.ficha, tokensOcultos: cenario?.tokensOcultos, isMestre, meuNome }));

                return (
                    <div key={key} className={`map-cell${movimentoPendente && movimentoPendente.x === cell.x && movimentoPendente.y === cell.y ? ' map-cell--pendente' : ''}${!cego && cenaAtual?.obstaculos?.[chaveCasa(cell.x, cell.y)]?.t === ESCOMBROS ? ' map-cell--escombros' : ''}${estruturas ? estruturas.classeDaCasa(cell.x, cell.y) : ''}${cego ? '' : animacaoDe(cell.x, cell.y)}`} data-x={cell.x} data-y={cell.y} title={estruturas?.tituloDaCasa(cell.x, cell.y)}
                        onClick={() => (estruturas && !(isMestre && escolhendoCasa) ? estruturas.aoClicar(cell.x, cell.y) : pedirMovimento(cell.x, cell.y))}
                        onPointerDown={estruturas?.pintando && !escolhendoCasa ? (e) => { if (!e.button) estruturas.aoApertar(cell.x, cell.y); } : undefined}
                        onPointerEnter={estruturas?.pintando ? (e) => estruturas.aoEntrar(cell.x, cell.y, e) : undefined}
                        style={{ width: tamanhoCelula, height: tamanhoCelula, border: '1px solid rgba(255,255,255,0.1)', position: 'relative', cursor: 'pointer' }}>
                        
                        {visivelTokens.map((tk) => {
                            // 🕶️ Vulto: há alguém ali, sem rosto, nome, cor ou altura.
                            if (naoDistingue && tk.nome !== meuNome) {
                                const mirado = alvoSelecionado === idAlvoPersonagem(tk.nome);
                                return <div key={tk.nome} className={`player-token token-vulto${mirado ? ' token-alvo' : ''}`} title={mirado ? 'Um vulto (alvo) — clique para soltar' : 'Um vulto — clique para mirar'} style={{ width: tamanhoCelula - 4, height: tamanhoCelula - 4 }} onClick={(e) => { e.stopPropagation(); mirarVulto(tk.nome); }}>?</div>;
                            }
                            const info = getAvatarInfo(tk.ficha);
                            const isMe = tk.nome === meuNome;
                            const isOculto = cenario?.tokensOcultos?.includes(tk.nome);
                            
                            const posLocal = tk.ficha?.posicoes?.[cenaRenderId] || tk.ficha?.posicao;
                            const altitude = posLocal?.z || 0;
                            const isFlying = altitude > 0;
                            
                            const tkMesa = tk.ficha?.bio?.mesa || 'presente';
                            let tkClass = tk.ficha?.bio?.classe;
                            if ((tkClass === 'pretender' || tkClass === 'alterego') && tk.ficha?.bio?.subClasse) tkClass = tk.ficha?.bio?.subClasse;
                            const tkGrand = tkClass && overridesCompendio?.grands?.[`${tkClass}_${tkMesa}`] === tk.nome;
                            const tkCand = tkClass && !tkGrand && (overridesCompendio?.grands?.[`${tkClass}_${tkMesa}_candidatos`] || []).includes(tk.nome);
                            
                            let bordaToken = isFlying ? '3px solid #00ccff' : (isMe ? '2px solid #00ffcc' : '1px solid rgba(255,255,255,0.3)');
                            let sombraToken = isFlying ? '0 10px 15px rgba(0, 204, 255, 0.5)' : 'none';
                            if (tkGrand) { bordaToken = '3px solid #ffcc00'; sombraToken = '0 0 15px #ff003c, inset 0 0 10px #ffcc00'; } 
                            else if (tkCand) { bordaToken = '2px solid #0088ff'; sombraToken = '0 0 10px #00ccff'; }

                            const style = {
                                position: 'absolute', top: 2, left: 2, width: tamanhoCelula - 4, height: tamanhoCelula - 4,
                                borderRadius: '50%', backgroundColor: corDoJogador(tk.nome), display: 'flex', alignItems: 'center', justifyContent: 'center',
                                color: '#fff', fontSize: '0.7em', fontWeight: 'bold', border: bordaToken, boxShadow: sombraToken,
                                transform: isFlying ? 'translateY(-5px)' : 'none', backgroundImage: urlSeguraParaCss(info.img) || 'none', backgroundSize: 'cover', backgroundPosition: 'center',
                                zIndex: isFlying ? 10 : (tkGrand ? 5 : 1),
                                opacity: isOculto ? 0.4 : 1 
                            };
                            return (
                                <div
                                    key={tk.nome}
                                    className={`player-token${isMe ? ' my-token' : ''}${inspecao && inspecao.id === tk.nome ? ' token-inspecionado' : ''}${alvoSelecionado === `pj:${tk.nome}` || miradoFantasma === tk.nome ? ' token-alvo' : ''}`}
                                    title={`${tk.nome} | Altura: ${altitude}m — clique para ver o resumo`}
                                    style={style}
                                    onClick={(e) => {
                                        // Clicar num token SEMPRE abre a moldura dele (não move ninguém): pra mover, clique na casa.
                                        e.stopPropagation();
                                        // 📍 Escolhendo a casa de um efeito de ilusão: o clique vale para a casa, mesmo com token em cima.
                                        if (isMestre && escolhendoCasa) { pedirMovimento(cell.x, cell.y); return; }
                                        if (estruturas) { estruturas.aoClicar(cell.x, cell.y, tk.nome); return; }
                                        inspecionar('jogador', tk.nome);
                                    }}
                                >
                                    {!info.img && tk.nome.charAt(0).toUpperCase()}
                                    {isFlying && <div style={{ position: 'absolute', bottom: '-15px', background: '#00ccff', color: '#000', fontSize: '0.8em', padding: '0 4px', borderRadius: '4px', fontWeight: 'bold' }}>{altitude}m</div>}
                                </div>
                            );
                        })}
                    </div>
                );
            })}
        </div>
        </MapaViewport>
        </>
    );
}