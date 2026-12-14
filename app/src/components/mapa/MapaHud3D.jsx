import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMapaForm, urlSeguraParaCss } from './MapaFormContext';
import { useNomeNaTela, useNomesEscondidos } from '../shared/useCegueira';
import FeedCombate from '../feed/FeedCombate';
import useStore from '../../stores/useStore';
import { formatarPoderCosmico } from '../../core/utils';
import useMinhaVidaFalsa from '../shared/useVidaFalsa';
import RetratoComMoldura from '../shared/RetratoComMoldura';
import { retratosDaIniciativa, posicaoNaCena, vitaisDoCartao, defesasDoCartao, nivelDeLuta, formasAtivas, fichaComVidaFalsa, porcentagem, etiquetasDoPersonagem, movimentoDoPainel } from '../../core/hud3D';

// O retrato do cartão tem 112px de largura; o da Ficha Definitiva, 320px (o ícone da classe acompanha a proporção).
const ESCALA_RETRATO_CARTAO = 112 / 320;

// 🎮 HUD 3D, resto do mockup (só na tela cheia do 3D: MapaPalco3D.jsx): faixa de iniciativa no topo, feed recolhível
// (jogador; o Mestre o tem como esfera), cartão do personagem embaixo à esquerda e painel de Movimento embaixo à direita.
// Tudo lê o MapaFormContext: as mesmas regras do 2D (ocultos, cegueira, ilusões), só em outro lugar da tela.

const ICONE_FEED = 'M4 6h16M4 12h16M4 18h10';

// Rosto redondo: a imagem do personagem ou a inicial.
function Rosto({ img, letra, className }) {
    const fundo = img ? urlSeguraParaCss(img) : null;
    return (
        <span className={className} style={fundo ? { backgroundImage: fundo } : undefined} aria-hidden="true">
            {!fundo && letra}
        </span>
    );
}

// ⚔️ Faixa de iniciativa: rodada, retratos na ordem (a vez em destaque) e Encerrar turno (quem está na vez) / Avançar turno (Mestre).
export function IniciativaDoTopo3D() {
    const ctx = useMapaForm();
    const nomeNaTela = useNomeNaTela();
    const escondidos = useNomesEscondidos();
    if (!ctx) return null;
    const { jogadores, cenaRenderId, cenario, isMestre, meuNome, cegueira = null, ordemIniciativa, turnoAtualIndex, combateAtivo, rodadaAtual, avancarTurno, jogadorDaVez, nomeMovimento, getAvatarInfo } = ctx;
    const emCombate = combateAtivo === true || (Array.isArray(ordemIniciativa) && ordemIniciativa.length > 0);
    if (!emCombate) return null;
    const naoDistingue = cegueira !== null && cegueira < 2;
    const retratos = retratosDaIniciativa({ jogadores, cenaId: cenaRenderId, tokensOcultos: cenario?.tokensOcultos, isMestre: !!isMestre, meuNome, naoDistingue, ordem: ordemIniciativa, turnoIndex: turnoAtualIndex });
    const minhaVez = !!jogadorDaVez && (jogadorDaVez.nome === (nomeMovimento || meuNome));
    const temOrdem = Array.isArray(ordemIniciativa) && ordemIniciativa.length > 0;
    const podePassar = combateAtivo !== false && temOrdem && (isMestre || minhaVez);

    return (
        <section className="mapa-3d-iniciativa" aria-label="Iniciativa">
            <span className="mapa-3d-iniciativa-rodada">{combateAtivo === true ? `RODADA ${rodadaAtual || 1}` : 'PREPARAÇÃO'}</span>
            <ol className="mapa-3d-iniciativa-ordem">
                {retratos.map(r => {
                    const escondido = escondidos.includes(r.nome);
                    const nome = nomeNaTela(r.nome);
                    // O número da iniciativa de outros só o Mestre vê (o painel do 2D também não mostra).
                    const verInit = !!isMestre || r.nome === meuNome || r.nome === nomeMovimento;
                    const info = escondido ? {} : (getAvatarInfo ? getAvatarInfo(r.ficha) : {}) || {};
                    return (
                        <li key={r.nome} className={`mapa-3d-retrato${r.vez ? ' vez' : ''}${r.rolou ? '' : ' sem-iniciativa'}${r.oculto ? ' oculto' : ''}`}
                            aria-current={r.vez ? 'step' : undefined} title={`${nome}${r.vez ? ' · na vez' : ''}${verInit ? (r.rolou ? ` · iniciativa ${r.init}` : ' · sem iniciativa') : ''}${r.oculto ? ' · oculto dos jogadores' : ''}`}>
                            <Rosto className="mapa-3d-retrato-rosto" img={info.img} letra={escondido ? '?' : String(nome || '?').charAt(0)} />
                            <span className="mapa-3d-retrato-nome">{nome}</span>
                        </li>
                    );
                })}
            </ol>
            {podePassar && (
                <button type="button" className={`mapa-3d-iniciativa-passar${isMestre ? ' mestre' : ''}`} onClick={avancarTurno}>
                    {isMestre && !minhaVez ? 'Avançar turno' : 'Encerrar turno'}
                </button>
            )}
        </section>
    );
}

// 📜 Feed de combate recolhível para o jogador (o Mestre o abre pela esfera "Feed de combate"). Mesmo feed da aba Log.
export function FeedDoJogador3D() {
    const ctx = useMapaForm();
    const isMestre = !!(ctx && ctx.isMestre);
    const [aberto, setAberto] = useState(false);
    const botaoRef = useRef(null);
    const fechar = useCallback(() => { setAberto(false); if (botaoRef.current) botaoRef.current.focus(); }, []);
    // Esc fecha o feed antes de sair da tela cheia (MapaPalco3D ignora o Esc enquanto ele está aberto).
    useEffect(() => {
        if (!aberto) return undefined;
        const aoTecla = (e) => {
            if (e.key !== 'Escape' || e.defaultPrevented) return;
            const alvo = e.target;
            if (alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT' || alvo.isContentEditable)) return;
            if (document.querySelector('[role="dialog"][aria-modal="true"], .livro-entidade-fundo, .sexta-gaveta:not([hidden]), .sexta-modal-fundo, .mapa-3d-hotbar-opcoes')) return;
            e.preventDefault();
            fechar();
        };
        document.addEventListener('keydown', aoTecla);
        return () => document.removeEventListener('keydown', aoTecla);
    }, [aberto, fechar]);
    if (!ctx || isMestre) return null;
    return (
        <>
            <nav className="mapa-3d-esferas" aria-label="Painéis">
                <button ref={botaoRef} type="button" className={`mapa-3d-esfera esfera-feed${aberto ? ' aberta' : ''}`} aria-label="Feed de combate" title="Feed de combate"
                    aria-expanded={aberto} aria-controls={aberto ? 'mapa-3d-feed-jogador' : undefined} onClick={() => setAberto(v => !v)}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d={ICONE_FEED} /></svg>
                </button>
            </nav>
            {aberto && (
                <section id="mapa-3d-feed-jogador" className="mapa-3d-esfera-painel esfera-feed" aria-labelledby="mapa-3d-feed-titulo">
                    <div className="mapa-3d-esfera-topo">
                        <strong id="mapa-3d-feed-titulo">Feed de combate</strong>
                        <button type="button" className="mapa-3d-esfera-fechar" onClick={fechar} aria-label="Fechar o feed" title="Fechar (Esc)">✕</button>
                    </div>
                    <div className="mapa-3d-esfera-corpo mapa-3d-feed-corpo"><FeedCombate /></div>
                </section>
            )}
        </>
    );
}

// 🧍 Quem está agindo agora: o jogador, ou o NPC do "Atuar como" do Mestre (o mesmo nome que move o token).
function useQuemAge() {
    const ctx = useMapaForm();
    if (!ctx) return null;
    const nome = ctx.nomeMovimento || ctx.meuNome;
    const ficha = (ctx.jogadores && ctx.jogadores[nome]) || (nome === ctx.meuNome ? ctx.minhaFicha : null);
    if (!nome || !ficha) return null;
    const pos = posicaoNaCena(ficha, ctx.cenaRenderId);
    if (!pos) return null; // sem token nesta cena, não há o que mostrar
    return { ctx, nome, ficha, pos, ehNpc: nome !== ctx.meuNome };
}

function Barra({ rotulo, atual, max, classe, cor, fmt }) {
    const f = typeof fmt === 'function' ? fmt : (n) => Math.round(n).toLocaleString('pt-BR');
    const maximo = Math.max(0, Math.round(max));
    const agora = Math.min(maximo, Math.max(0, Math.round(atual)));
    return (
        <div className={`mapa-3d-cartao-vital ${classe}`} style={cor ? { '--cor-vital': cor } : undefined}>
            <span className="mapa-3d-cartao-vital-texto"><b>{rotulo}</b> <span>{f(atual)} / {f(max)}</span></span>
            <div className="mapa-3d-cartao-barra" role="meter" aria-label={rotulo} aria-valuemin={0} aria-valuemax={maximo} aria-valuenow={agora} aria-valuetext={`${f(atual)} de ${f(max)}`}>
                <div className="mapa-3d-cartao-barra-cheia" style={{ width: `${porcentagem(atual, max)}%` }} />
            </div>
        </div>
    );
}

// 🪪 Cartão do personagem: rosto, nome, formas ligadas, Nível de luta, CA, Vida, todas as energias da aba Ficha
// (com as cores escolhidas lá) e etiquetas (Voando, Oculto, Na zona, estados).
export function CartaoPersonagem3D() {
    const quem = useQuemAge();
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);
    const pctVidaFalsa = useMinhaVidaFalsa();
    if (!quem) return null;
    const { ctx, nome, ehNpc, pos } = quem;
    // Na minha ficha, uma ilusão de Vida falsa vale aqui também (como na aba Ficha e na moldura do Mapa).
    const ficha = ehNpc ? quem.ficha : fichaComVidaFalsa(quem.ficha, pctVidaFalsa);
    const { vida, energias } = vitaisDoCartao(ficha);
    const formas = formasAtivas(ficha);
    const poder = nivelDeLuta(ficha, divisorPoderMesa);
    const ca = defesasDoCartao(ficha);
    const info = (ctx.getAvatarInfo ? ctx.getAvatarInfo(ficha) : {}) || {};
    const escala = (ctx.cenaAtual && ctx.cenaAtual.escala) || 1.5;
    const etiquetas = etiquetasDoPersonagem({ ficha, nome, pos, tokensOcultos: ctx.cenario?.tokensOcultos, zonas: ctx.cenario?.zonas, cenaId: ctx.cenaRenderId, escala, verOculto: !!ctx.isMestre || !ehNpc });
    return (
        <section className={`mapa-3d-cartao${ehNpc ? ' npc' : ''}`} aria-label={ehNpc ? `Atuando como ${nome}` : `Personagem ${nome}`}>
            <RetratoComMoldura className="mapa-3d-cartao-rosto" ficha={ficha} img={info.img || (ficha.avatar && ficha.avatar.base) || ''} letra={String(nome).charAt(0)} escala={ESCALA_RETRATO_CARTAO} />
            <div className="mapa-3d-cartao-info">
                {ehNpc && <span className="mapa-3d-cartao-atuando">Atuando como</span>}
                <strong className="mapa-3d-cartao-nome">{nome}</strong>
                {formas.length > 0 && <span className="mapa-3d-cartao-forma" title="Formas ligadas">🎭 {formas.join(' · ')}</span>}
                <div className="mapa-3d-cartao-numeros">
                    {poder !== null && <span className="mapa-3d-cartao-poder" title="O ⚡ Poder do personagem (o mesmo da moldura do Mapa)">⚡ Nível de luta {formatarPoderCosmico(poder)}</span>}
                    {ca && <span className="mapa-3d-cartao-ca" title="CA: Evasiva / Resistência">🛡️ EVA {ca.eva} · RES {ca.res}</span>}
                </div>
                {vida && <Barra rotulo="Vida" atual={vida.atual} max={vida.max} classe="vida" cor={vida.cor} fmt={ctx.fmt} />}
                {energias.length > 0 && (
                    <div className="mapa-3d-cartao-energias">
                        {energias.map(en => <Barra key={en.chave} rotulo={en.rotulo} atual={en.atual} max={en.max} classe={en.chave} cor={en.cor} fmt={ctx.fmt} />)}
                    </div>
                )}
                {etiquetas.length > 0 && (
                    <ul className="mapa-3d-cartao-etiquetas">
                        {etiquetas.map(t => <li key={t.id} className={`etiqueta-${t.tipo}`}>{t.texto}</li>)}
                    </ul>
                )}
            </div>
        </section>
    );
}

// 👣 Movimento: quadrados no turno (em combate), velocidade 0 / bônus, altitude e as teclas.
export function PainelMovimento3D() {
    const quem = useQuemAge();
    if (!quem) return null;
    const m = movimentoDoPainel(quem.ficha, quem.nome, quem.pos);
    return (
        <section className="mapa-3d-movimento" aria-label="Movimento">
            <span className="mapa-3d-movimento-titulo">MOVIMENTO</span>
            {m.velocidadeZero
                ? <span className="mapa-3d-movimento-zero">Velocidade 0: não dá para andar</span>
                : <span>{m.emCombate ? <><b>{m.quadrados}</b> quadrado(s) neste turno</> : 'Fora de combate'}</span>}
            {!m.velocidadeZero && (m.bonus !== 0 || m.mult !== 1) && (
                <span className="mapa-3d-movimento-extra">{m.bonus !== 0 ? `${m.bonus > 0 ? '+' : ''}${m.bonus} quadrado(s)` : ''}{m.bonus !== 0 && m.mult !== 1 ? ' · ' : ''}{m.mult !== 1 ? `deslocamento ×${m.mult}` : ''}</span>
            )}
            <span>Altitude <b>{m.altitude} m</b></span>
            <span className="mapa-3d-movimento-dica">WASD anda · Espaço sobe · Shift desce</span>
        </section>
    );
}
