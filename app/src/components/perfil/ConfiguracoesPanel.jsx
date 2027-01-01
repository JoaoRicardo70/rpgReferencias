import React, { useState, useEffect, useCallback, useRef } from 'react';
import AparenciaPanel from './AparenciaPanel';
import SecaoCelular from './SecaoCelular';
import SecaoDispositivosAudio from './SecaoDispositivosAudio';
import { ACOES_ATALHO, getTodosAtalhos, salvarAtalho, restaurarAtalhos, eventoParaAtalho, formatarAtalho } from '../../core/atalhos';
import {
    lerConfig, salvarConfig, restaurarConfig, assinarConfig, aplicarConfigVisual, LIMITES_CONFIG,
    lerVolumeMusica, salvarVolumeMusica, assinarVolumeMusica
} from '../../core/configuracoes';
import { VOZES_NEURAIS } from '../../core/vozNeural';
import { VOZES_AZURE } from '../../core/vozAzure';
import { falar, assinarFimDaFala, podeVozNeural, erroVozNeural } from '../../services/falaSexta';
import useStore from '../../stores/useStore';

const OPCOES_MODIFICADOR = ['Alt', 'Ctrl', 'Ctrl+Alt', 'Ctrl+Shift', 'Alt+Shift'];

function Controle({ rotulo, valor, onChange, min = 0, max = 100, sufixo = '%', dica }) {
    return (
        <label className="config-linha">
            <span className="config-rotulo">{rotulo}</span>
            <input type="range" min={min} max={max} step="1" value={valor} onChange={e => onChange(Number(e.target.value))} aria-label={rotulo} className="config-slider" />
            <span className="config-valor">{valor}{sufixo}</span>
            {dica && <span className="config-dica">{dica}</span>}
        </label>
    );
}

// 🔊 Volumes: música, vozes dos jogadores (por cima do volume de cada um) e a voz da Sexta-Feira.
function SecaoAudio({ config }) {
    const [musica, setMusica] = useState(() => lerVolumeMusica());
    useEffect(() => assinarVolumeMusica(setMusica), []);

    const temChave = useStore(s => !!(s.sextaFeiraConfig && s.sextaFeiraConfig.chaveGemini));
    const temAzure = useStore(s => !!(s.sextaFeiraConfig && s.sextaFeiraConfig.chaveAzure && s.sextaFeiraConfig.regiaoAzure));
    const [avisoVoz, setAvisoVoz] = useState('');
    const pararTeste = useRef(null);
    // 🎙️ O teste usa o mesmo alto-falante das respostas: voz neural (se der) ou a do navegador.
    const testarSexta = useCallback(() => {
        setAvisoVoz('');
        pararTeste.current?.();
        const neural = podeVozNeural();
        // Assina depois de falar(): o pararVoz() de dentro dele avisaria o fim do teste anterior.
        const ok = falar('Chefe, sensores calibrados. Este é o volume e o ritmo da minha voz.', { persona: 'sexta' });
        if (!ok) { setAvisoVoz('Este navegador não tem voz disponível.'); return; }
        const parar = assinarFimDaFala((motivo) => {
            if (motivo === 'inicio') return;
            parar();
            pararTeste.current = null;
            setAvisoVoz(neural ? erroVozNeural() : '');
        });
        pararTeste.current = parar;
    }, []);
    // Saiu da tela com o teste tocando: para de escutar (sem mexer em estado depois de desmontar).
    useEffect(() => () => { pararTeste.current?.(); }, []);

    return (
        <div className="def-box config-secao">
            <h3 className="config-titulo">🔊 Volume</h3>
            <Controle rotulo="Música (Jukebox)" valor={musica} onChange={v => setMusica(salvarVolumeMusica(v))} />
            <Controle rotulo="Vozes dos jogadores" valor={config.volumeVozes} onChange={v => salvarConfig({ volumeVozes: v })} dica="Vale por cima do volume de cada jogador (ajustado na Comunicação)." />
            <div className="config-linha-botao">
                <Controle rotulo="Voz da Sexta-Feira" valor={config.volumeSexta} onChange={v => salvarConfig({ volumeSexta: v })} />
                <button type="button" className="btn-neon config-botao" onClick={testarSexta}>🔊 Testar</button>
            </div>
            <Controle rotulo="Velocidade da fala da Sexta-Feira" valor={config.velocidadeSexta} min={LIMITES_CONFIG.velocidadeSexta[0]} max={LIMITES_CONFIG.velocidadeSexta[1]}
                onChange={v => salvarConfig({ velocidadeSexta: v })} dica="100% é a velocidade normal do navegador (costuma soar arrastada). Na voz neural, vira o ritmo da fala." />
            <label className="config-linha">
                <span className="config-rotulo">Voz da Sexta-Feira</span>
                <select className="input-neon config-select" value={config.vozSexta} onChange={e => salvarConfig({ vozSexta: e.target.value })} aria-label="Tipo de voz da Sexta-Feira">
                    <option value="azure">Natural (Microsoft): a voz do Edge em qualquer lugar</option>
                    <option value="neural">Neural (Gemini): natural, como numa call</option>
                    <option value="navegador">Do navegador: grátis e sem atraso</option>
                </select>
                <span className="config-dica">
                    {config.vozSexta === 'azure' && !temAzure
                        ? 'A voz natural usa uma chave do Azure: a sua (aba Sexta-Feira, ⚙️ Config, 🔑 Sua chave) ou a da mesa, se o Mestre emprestar. Sem ela, tenta o Gemini e depois a voz do navegador.'
                        : config.vozSexta === 'neural' && !temChave
                            ? 'A voz neural usa uma chave do Gemini (a sua ou a da mesa, se o Mestre emprestar): sem ela, fala com a voz do navegador.'
                            : config.vozSexta === 'navegador'
                                ? 'Usa só as vozes instaladas no navegador/computador.'
                                : 'Se a voz escolhida falhar (cota, rede), ela tenta a outra voz natural e, por último, a do navegador.'}
                </span>
            </label>
            {config.vozSexta === 'azure' && (
                <label className="config-linha">
                    <span className="config-rotulo">Timbre</span>
                    <select className="input-neon config-select" value={config.vozAzureNome} onChange={e => salvarConfig({ vozAzureNome: e.target.value })} aria-label="Timbre da voz natural">
                        {VOZES_AZURE.map(v => <option key={v.id} value={v.id}>{v.rotulo}</option>)}
                    </select>
                </label>
            )}
            {config.vozSexta === 'neural' && (
                <label className="config-linha">
                    <span className="config-rotulo">Timbre</span>
                    <select className="input-neon config-select" value={config.vozNeuralNome} onChange={e => salvarConfig({ vozNeuralNome: e.target.value })} aria-label="Timbre da voz neural">
                        {VOZES_NEURAIS.map(v => <option key={v.id} value={v.id}>{v.rotulo}</option>)}
                    </select>
                </label>
            )}
            {avisoVoz && <p className="config-aviso" role="status">{avisoVoz}</p>}
            <label className="config-linha">
                <span className="config-rotulo">🔔 Avisos da Sexta-Feira</span>
                <select className="input-neon config-select" value={config.avisosSexta} onChange={e => salvarConfig({ avisosSexta: e.target.value })} aria-label="O que a Sexta-Feira avisa sozinha">
                    <option value="tudo">Tudo</option>
                    <option value="essencial">Só o importante (Vida, sua vez, escudo, Poder que vai apagar)</option>
                    <option value="nada">Nada</option>
                </select>
                <span className="config-dica">Ela avisa no tabuleiro 3D e, no resto do app, num balão em cima do botão dela.</span>
            </label>
            <label className="config-linha config-linha-check">
                <input type="checkbox" checked={config.interromperFalando} onChange={e => salvarConfig({ interromperFalando: e.target.checked })} />
                <span className="config-rotulo">📞 Interromper a Sexta-Feira falando por cima</span>
                <span className="config-dica">Na chamada, é só começar a falar que ela para. Use com fone: com caixa de som ela pode ouvir a própria voz e se interromper.</span>
            </label>
        </div>
    );
}

// ⌨️ Teclas de atalho: clique em "Alterar" e aperte a nova combinação.
function SecaoAtalhos() {
    const [atalhos, setAtalhos] = useState(() => getTodosAtalhos());
    const [capturando, setCapturando] = useState(null);
    const [aviso, setAviso] = useState('');

    // Enquanto espera a nova combinação, ela não pode disparar nenhum outro atalho do app (captura antes de todo mundo).
    useEffect(() => {
        if (!capturando) return undefined;
        const aoTecla = (e) => {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (e.key === 'Escape') { setCapturando(null); setAviso(''); return; }
            const combo = eventoParaAtalho(e);
            if (!combo) return;
            const r = salvarAtalho(capturando, combo);
            if (r.ok) { setAtalhos(getTodosAtalhos()); setCapturando(null); setAviso(''); } else setAviso(r.motivo);
        };
        window.addEventListener('keydown', aoTecla, true);
        return () => window.removeEventListener('keydown', aoTecla, true);
    }, [capturando]);

    const mudarModificador = useCallback((id, valor) => {
        const r = salvarAtalho(id, valor);
        setAviso(r.ok ? '' : r.motivo);
        setAtalhos(getTodosAtalhos());
    }, []);

    const restaurar = useCallback(() => { restaurarAtalhos(); setAtalhos(getTodosAtalhos()); setCapturando(null); setAviso(''); }, []);

    return (
        <div className="def-box config-secao">
            <h3 className="config-titulo">⌨️ Teclas de atalho</h3>
            <ul className="config-atalhos">
                {ACOES_ATALHO.map(a => (
                    <li key={a.id} className="config-atalho">
                        <span className="config-atalho-nome">{a.nome}</span>
                        {a.tipo === 'modificador' ? (
                            <select className="input-neon config-atalho-select" value={atalhos[a.id]} onChange={e => mudarModificador(a.id, e.target.value)} aria-label={a.nome}>
                                {OPCOES_MODIFICADOR.map(m => <option key={m} value={m}>{formatarAtalho(m)} + 1 a 9</option>)}
                            </select>
                        ) : (
                            <button type="button" className={`btn-neon config-atalho-botao${capturando === a.id ? ' capturando' : ''}`} onClick={() => { setCapturando(capturando === a.id ? null : a.id); setAviso(''); }} aria-label={`Alterar o atalho: ${a.nome}`}>
                                {capturando === a.id ? 'Aperte a nova combinação... (Esc cancela)' : formatarAtalho(atalhos[a.id])}
                            </button>
                        )}
                    </li>
                ))}
            </ul>
            {aviso && <p className="config-aviso" role="alert">{aviso}</p>}
            <button type="button" className="btn-neon config-botao" onClick={restaurar}>↺ Restaurar atalhos padrão</button>
        </div>
    );
}

// 🖥️ Tela: tamanho da interface e animações reduzidas.
function SecaoTela({ config }) {
    const [min, max] = LIMITES_CONFIG.tamanhoInterface;
    return (
        <div className="def-box config-secao">
            <h3 className="config-titulo">🖥️ Tela</h3>
            <Controle rotulo="Tamanho da interface" valor={config.tamanhoInterface} min={min} max={max} onChange={v => salvarConfig({ tamanhoInterface: v })} dica="Aumenta ou diminui tudo: textos, botões e painéis." />
            <label className="config-linha config-linha-check">
                <input type="checkbox" checked={config.reduzirAnimacoes} onChange={e => salvarConfig({ reduzirAnimacoes: e.target.checked })} />
                <span className="config-rotulo">Reduzir animações</span>
                <span className="config-dica">Menos movimento na tela (ajuda em aparelhos lentos e para quem se incomoda com movimento).</span>
            </label>
        </div>
    );
}

// 🎲 Animação do dado: modo (física / simples / desligada), efeitos nos resultados especiais e lançar com a mão.
function SecaoDado({ config }) {
    const testar = (nivel) => window.dispatchEvent(new CustomEvent('rpg-testar-dado', { detail: { nivel } }));
    const reduzido = config.reduzirAnimacoes;
    return (
        <div className="def-box config-secao">
            <h3 className="config-titulo">🎲 Animação do dado</h3>
            {reduzido && <p className="config-aviso">"Reduzir animações" está ligado: o dado usa o modo simples, sem efeitos.</p>}
            <label className="config-linha">
                <span className="config-rotulo">Modo</span>
                <select className="input-neon config-select" value={config.dadoModo} onChange={e => salvarConfig({ dadoModo: e.target.value })} aria-label="Modo da animação do dado">
                    <option value="fisica">Física: o dado cai, quica e rola</option>
                    <option value="simples">Simples: arremesso fixo</option>
                    <option value="desligado">Desligada: só o resultado no Feed</option>
                </select>
            </label>
            <label className="config-linha">
                <span className="config-rotulo">Efeitos especiais</span>
                <select className="input-neon config-select" value={config.dadoEfeitos} onChange={e => salvarConfig({ dadoEfeitos: e.target.value })} aria-label="Efeitos nos resultados especiais do dado">
                    <option value="intensos">Intensos: tremor, brasas, faíscas e rachaduras</option>
                    <option value="suaves">Suaves: poucas partículas, sem tremor nem clarão</option>
                    <option value="desligados">Desligados</option>
                </select>
                <span className="config-dica">Valem para Crítico, Crítico Fatal e Falha Crítica.</span>
            </label>
            <label className="config-linha config-linha-check">
                <input type="checkbox" checked={config.dadoMao} disabled={config.dadoModo !== 'fisica'} onChange={e => salvarConfig({ dadoMao: e.target.checked })} />
                <span className="config-rotulo">Lançar o dado com a mão</span>
                <span className="config-dica">Você arrasta o dado e solta para lançar (só no modo Física, nas suas rolagens). Sem mexer por uns segundos, ele é lançado sozinho.</span>
            </label>
            <div className="config-linha">
                <span className="config-rotulo">Testar</span>
                <button type="button" className="btn-neon config-botao" onClick={() => testar('normal')}>🎲 Comum</button>
                <button type="button" className="btn-neon config-botao" onClick={() => testar('critico')}>⚡ Crítico</button>
                <button type="button" className="btn-neon config-botao" onClick={() => testar('fatal')}>🔥 Fatal</button>
                <button type="button" className="btn-neon config-botao" onClick={() => testar('falha')}>💀 Falha</button>
            </div>
        </div>
    );
}

export default function ConfiguracoesPanel({ className }) {
    const [config, setConfig] = useState(() => lerConfig());
    useEffect(() => assinarConfig(c => { setConfig(c); aplicarConfigVisual(c); }), []);

    const restaurarTudo = useCallback(() => {
        if (typeof window !== 'undefined' && !window.confirm('Voltar volumes, tamanho da interface, animações e atalhos ao padrão? O estilo visual, a navegação e as cores do dado não mudam.')) return;
        restaurarConfig();
        restaurarAtalhos();
        salvarVolumeMusica(60);
        window.dispatchEvent(new Event('rpg-config-restaurada'));
    }, []);

    // Os atalhos são lidos direto do aparelho; ao restaurar tudo, a seção de atalhos remonta pela chave.
    const [versao, setVersao] = useState(0);
    useEffect(() => {
        const aoRestaurar = () => setVersao(v => v + 1);
        window.addEventListener('rpg-config-restaurada', aoRestaurar);
        return () => window.removeEventListener('rpg-config-restaurada', aoRestaurar);
    }, []);

    return (
        <div className={['config-panel', className].filter(Boolean).join(' ')}>
            <h2 className="config-cabecalho">⚙️ Configurações</h2>
            <p className="config-nota">Tudo aqui vale só para este aparelho: cada jogador ajusta o seu sem mudar a tela dos outros.</p>
            <SecaoCelular config={config} />
            <SecaoAudio key={`a${versao}`} config={config} />
            <SecaoDispositivosAudio />
            <SecaoAtalhos key={`k${versao}`} />
            <SecaoTela config={config} />
            <SecaoDado config={config} />
            <AparenciaPanel />
            <div className="config-rodape">
                <button type="button" className="btn-neon btn-red config-botao" onClick={restaurarTudo}>↺ Restaurar configurações</button>
            </div>
        </div>
    );
}
