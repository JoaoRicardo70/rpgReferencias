import React, { useCallback, useEffect, useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import { ehNpc, iconeTipoPersonagem } from '../../core/tipoPersonagem';
import {
    configVidaCombate, configDoPersonagem, detalharVidaCombate, medianaVidaJogadores, paraBarra, vidaCombateValendo,
    DURACOES, GOLPES_POR_ROUND, AJUSTE_MIN, AJUSTE_MAX
} from '../../core/vidaCombate';
import { salvarCenarioCompleto, salvarCamposPersonagem, salvarFichaSilencioso } from '../../services/firebase-sync';

const fmt = (v) => Math.round(Number(v) || 0).toLocaleString('pt-BR');

// Número que só grava ao sair do campo (ou Enter): nunca a cada tecla.
function NumeroAoSair({ valor, aoGravar, rotulo, ...extra }) {
    const [texto, setTexto] = useState(String(valor));
    useEffect(() => { setTexto(String(valor)); }, [valor]);
    const gravar = () => {
        let n = parseFloat(String(texto).replace(',', '.'));
        if (!Number.isFinite(n) || !(n > 0)) { setTexto(String(valor)); return; }
        // Fora dos limites do campo: mostra (e grava) o valor já limitado.
        if (extra.max !== undefined) n = Math.min(Number(extra.max), n);
        if (extra.step !== undefined && extra.min !== undefined) n = Math.max(Number(extra.min), n);
        setTexto(String(n));
        if (n !== Number(valor)) aoGravar(n);
    };
    return <input className="input-neon" type="number" aria-label={rotulo} value={texto} onChange={e => setTexto(e.target.value)} onBlur={gravar} onKeyDown={e => { if (e.key === 'Enter') gravar(); }} {...extra} />;
}

// ❤️‍🔥 Vida de Combate (só o Mestre): liga a régua da mesa, escolhe quando vale e quanto a luta deve durar, e ajusta cada personagem.
export default function VidaCombatePainel() {
    const isMestre = useStore(s => s.isMestre);
    const cenario = useStore(s => s.cenario);
    const personagens = useStore(s => s.personagens);
    const meuNome = useStore(s => s.meuNome);
    const minhaFicha = useStore(s => s.minhaFicha);
    const updateFicha = useStore(s => s.updateFicha);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [mostrarNpcs, setMostrarNpcs] = useState(false);
    const [aberto, setAberto] = useState(false);

    const cfg = configVidaCombate(cenario);
    const todas = useMemo(() => ({ ...(personagens || {}), ...(meuNome && minhaFicha ? { [meuNome]: minhaFicha } : {}) }), [personagens, meuNome, minhaFicha]);

    const gravarMesa = useCallback((mudancas) => {
        const novo = JSON.parse(JSON.stringify(useStore.getState().cenario || {}));
        const atual = configVidaCombate(novo);
        const proximo = { ...atual, ...mudancas };
        // Sem mediana não há "personagem médio": calcula na primeira gravação.
        if (!(proximo.vidaMediana > 0)) proximo.vidaMediana = medianaVidaJogadores(todas);
        novo.vidaCombate = proximo;
        Promise.resolve(salvarCenarioCompleto(novo)).then((ok) => { if (ok === false) adicionarAviso?.('Não foi possível gravar a Vida de Combate no servidor.', 'alerta'); });
    }, [todas, adicionarAviso]);

    const gravarPersonagem = useCallback((nome, mudancas) => {
        const proximo = { ...configDoPersonagem(todas[nome]), ...mudancas };
        proximo.ajuste = Math.min(AJUSTE_MAX, Math.max(AJUSTE_MIN, proximo.ajuste));
        if (nome === meuNome) {
            updateFicha(f => { f.vidaCombate = proximo; });
            salvarFichaSilencioso();
            return;
        }
        Promise.resolve(salvarCamposPersonagem(nome, { vidaCombate: proximo })).then((ok) => { if (ok === false) adicionarAviso?.(`Não foi possível gravar a Vida de Combate de ${nome}.`, 'alerta'); });
    }, [todas, meuNome, updateFicha, adicionarAviso]);

    const linhas = useMemo(() => {
        if (!aberto) return [];
        return Object.keys(todas)
            .filter(n => todas[n] && (mostrarNpcs || !ehNpc(todas[n])))
            .sort((a, b) => (ehNpc(todas[a]) - ehNpc(todas[b])) || a.localeCompare(b))
            .map(n => ({ nome: n, ficha: todas[n], ...detalharVidaCombate(todas[n], cenario), cfg: configDoPersonagem(todas[n]) }));
    }, [aberto, todas, cenario, mostrarNpcs]);

    if (!isMestre) return null;
    const valendo = vidaCombateValendo(cenario);
    const duracao = DURACOES.find(d => d.golpes === cfg.golpes);

    return (
        <details className="glass-panel ativo vida-combate" onToggle={e => setAberto(e.currentTarget.open)}>
            <summary>❤️‍🔥 Vida de Combate {cfg.ativa ? (valendo ? '(valendo)' : '(ligada, aguardando o combate)') : '(desligada)'}</summary>
            <p className="vida-combate-nota">A Vida da ficha e o Poder não mudam: cada golpe tira da barra a mesma fração que tiraria de uma Vida de Combate. Danos, curas e escudos de valor fixo seguem a mesma proporção; o que é % da Vida não muda. Os botões que editam a barra direto (Status e cartão do jogador) continuam como antes.</p>
            <label className="vida-combate-marca"><input type="checkbox" checked={cfg.ativa} onChange={e => gravarMesa({ ativa: e.target.checked })} /> Ligar a Vida de Combate nesta mesa</label>
            <div className="vida-combate-grade">
                <label className="vida-combate-campo">Quando vale
                    <select className="input-neon" value={cfg.quando} onChange={e => gravarMesa({ quando: e.target.value })}>
                        <option value="sempre">Sempre</option>
                        <option value="combate">Só com um combate iniciado</option>
                    </select>
                </label>
                <label className="vida-combate-campo">Duração da luta
                    <select className="input-neon" value={duracao ? duracao.id : 'outra'} onChange={e => { const d = DURACOES.find(x => x.id === e.target.value); if (d) gravarMesa({ golpes: d.golpes }); }}>
                        {DURACOES.map(d => <option key={d.id} value={d.id}>{d.rotulo} ({d.golpes} golpes, {d.rounds})</option>)}
                        {!duracao && <option value="outra">Personalizada</option>}
                    </select>
                </label>
                <label className="vida-combate-campo">Golpes que um personagem médio aguenta
                    <NumeroAoSair rotulo="Golpes que um personagem médio aguenta" valor={cfg.golpes} aoGravar={v => gravarMesa({ golpes: v })} min="1" />
                </label>
                <label className="vida-combate-campo">Golpe de referência (dano médio da mesa)
                    <NumeroAoSair rotulo="Golpe de referência" valor={cfg.golpeReferencia} aoGravar={v => gravarMesa({ golpeReferencia: v })} min="1" />
                </label>
            </div>
            <div className="vida-combate-nota">Vida mediana dos jogadores (quem fica com resistência ×1): <strong>{cfg.vidaMediana > 0 ? fmt(cfg.vidaMediana) : 'ainda não calculada'}</strong>
                <button type="button" className="btn-neon vida-combate-botao" onClick={() => gravarMesa({ vidaMediana: medianaVidaJogadores(todas) })}>Recalcular com as fichas atuais</button>
            </div>
            <div className="vida-combate-nota">Com {fmt(cfg.golpes)} golpes, a luta de um contra um dura cerca de {Math.max(1, Math.round(cfg.golpes / GOLPES_POR_ROUND * 10) / 10).toLocaleString('pt-BR')} rounds (conta aproximada; Ações extras encurtam).</div>
            <label className="vida-combate-marca"><input type="checkbox" checked={mostrarNpcs} onChange={e => setMostrarNpcs(e.target.checked)} /> Mostrar NPCs (no automático eles ficam de fora)</label>
            <div className="vida-combate-lista">
                {linhas.map(l => (
                    <div key={l.nome} className={`vida-combate-linha${l.participa ? '' : ' vida-combate-linha--fora'}`}>
                        <span className="vida-combate-nome">{iconeTipoPersonagem(l.ficha)} {l.nome}</span>
                        <span className="vida-combate-nota">Ficha {fmt(l.vidaFicha)}</span>
                        <span className="vida-combate-nota">{l.participa
                            ? <>Combate <strong>{fmt(l.vidaCombate)}</strong> · golpe de {fmt(cfg.golpeReferencia)} tira {fmt(paraBarra(cfg.golpeReferencia, l.fator))} da barra</>
                            : 'fora da regra'}</span>
                        <select className="input-neon" aria-label={`Regra para ${l.nome}`} value={l.cfg.modo} onChange={e => gravarPersonagem(l.nome, { modo: e.target.value })}>
                            <option value="auto">Automático</option>
                            <option value="sim">Sempre usa</option>
                            <option value="nao">Não usa</option>
                        </select>
                        <label className="vida-combate-ajuste">ajuste ×<NumeroAoSair rotulo={`Ajuste de ${l.nome}`} valor={l.cfg.ajuste} aoGravar={v => gravarPersonagem(l.nome, { ajuste: v })} min={AJUSTE_MIN} max={AJUSTE_MAX} step="0.1" /></label>
                    </div>
                ))}
            </div>
        </details>
    );
}
