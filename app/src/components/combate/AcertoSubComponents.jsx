import React from 'react';
import { useAcertoForm, STATS_LIST } from './AcertoFormContext';
import { useNomeNaTela } from '../shared/useCegueira';
import SemDefesaCampos from '../shared/SemDefesaCampos';

const PROVIDER_FALLBACK = (
    <div className="combate-vazio">Acerto provider não encontrado</div>
);

export function AcertoClasseBuffs() {
    const ctx = useAcertoForm();
    if (!ctx) return PROVIDER_FALLBACK;
    const { bonusAcertoClasse, bonusMaestriaArma, nomesMaestriaArma } = ctx;
    if (bonusAcertoClasse <= 0 && bonusMaestriaArma <= 0) return null;
    return (
        <div className="acerto-buffs">
            {bonusAcertoClasse > 0 && <p className="combate-nota combate-nota--ok">✨ Instinto de Batalha: a sua classe e/ou Habilidades ativas concedem +{bonusAcertoClasse} de Acerto!</p>}
            {bonusMaestriaArma > 0 && <p className="combate-nota combate-nota--ok">⚔️ Mestre de Armas: A sua classe concede +{bonusMaestriaArma} de Acerto ao usar [{nomesMaestriaArma.join(', ')}]!</p>}
        </div>
    );
}

export function AcertoStatsSelector() {
    const ctx = useAcertoForm();
    if (!ctx) return PROVIDER_FALLBACK;
    const { statsSelecionados, toggleStat } = ctx;
    return (
        <fieldset className="combate-campo acerto-stats">
            <legend className="combate-rotulo">Atributos de Acerto:</legend>
            <div className="combate-chips">
                {STATS_LIST.map(st => {
                    const ligado = statsSelecionados.includes(st.value);
                    return (
                        <label key={st.value} className={`combate-chip combate-chip--check${ligado ? ' ativo' : ''}`}>
                            <input type="checkbox" className="chk-stat-act" value={st.value} checked={ligado} onChange={() => toggleStat(st.value)} />
                            {st.label}
                        </label>
                    );
                })}
            </div>
        </fieldset>
    );
}

export function AcertoDadosConfig() {
    const ctx = useAcertoForm();
    if (!ctx) return PROVIDER_FALLBACK;
    const { dados, setDados, faces, setFaces, usarProficiencia, setUsarProficiencia, bonus, setBonus, profGlobal, bonusAcertoClasse, bonusMaestriaArma } = ctx;
    const buff = bonusAcertoClasse + bonusMaestriaArma;
    return (
        <div className="acerto-dados">
            <label className="combate-mini-campo"><span>Dados Base</span><input className="input-neon combate-input-curto" type="number" value={dados} onChange={e => setDados(e.target.value)} /></label>
            <label className="combate-mini-campo"><span>Faces</span><input className="input-neon combate-input-curto" type="number" value={faces} onChange={e => setFaces(e.target.value)} /></label>
            <label className="combate-mini-campo">
                <span>Bônus Fixo / Temp.{buff > 0 && <b className="combate-buff"> (Buff: +{buff})</b>}</span>
                <input className="input-neon combate-input-curto" type="number" value={bonus} onChange={e => setBonus(e.target.value)} />
            </label>
            <label className={`combate-chip combate-chip--check acerto-prof${usarProficiencia ? ' ativo' : ''}`}>
                <input type="checkbox" checked={usarProficiencia} onChange={e => setUsarProficiencia(e.target.checked)} />
                Arma Proficiente?{usarProficiencia && <b> +{profGlobal}</b>}
            </label>
        </div>
    );
}

export function AcertoVantagensGrid() {
    const ctx = useAcertoForm();
    if (!ctx) return PROVIDER_FALLBACK;
    const { vantagens, desvantagens, changeVantagem, changeDesvantagem, semDefesa, setSemDefesa } = ctx;
    return (
        <div className="acerto-vantagens">
            <label className="combate-mini-campo acerto-vantagem"><span>+ Vantagens</span><input className="input-neon combate-input-curto" type="number" min="0" value={vantagens} onChange={changeVantagem} /></label>
            <label className="combate-mini-campo acerto-desvantagem"><span>- Desvantagens</span><input className="input-neon combate-input-curto" type="number" min="0" value={desvantagens} onChange={changeDesvantagem} /></label>
            {setSemDefesa && <SemDefesaCampos valor={semDefesa} onChange={setSemDefesa} titulo="🎯 Só neste golpe" />}
        </div>
    );
}

export function AcertoArsenalScanner() {
    const ctx = useAcertoForm();
    if (!ctx) return PROVIDER_FALLBACK;
    const { armasEquipadas } = ctx;
    if (armasEquipadas.length === 0) return null;
    return (
        <p className="combate-nota acerto-arsenal">
            <b>🔍 Scanner de Arsenal:</b>{' '}
            {armasEquipadas.map((w, idx) => (
                <span key={idx} className="acerto-arma">{w.nome} <small>(Categoria: {w.armaTipo || 'Nenhuma'})</small>{idx < armasEquipadas.length - 1 ? ' · ' : ''}</span>
            ))}
        </p>
    );
}

// 🔥 HUD de distância com as opções de origem e filtro da área
export function AcertoDistanciaHUD() {
    const ctx = useAcertoForm();
    const nomeNaTela = useNomeNaTela();
    if (!ctx) return PROVIDER_FALLBACK;

    const {
        alvoAcerto, distQuadrados, distReal, maxAlcance, maxArea, isForaDeAlcance, unidadeEscala,
        origemArea, setOrigemArea, coordLivreX, setCoordLivreX, coordLivreY, setCoordLivreY, alvoFiltro, setAlvoFiltro
    } = ctx;

    const semAlvo = origemArea === 'alvo' && !alvoAcerto;
    const alvoTexto = origemArea === 'alvo' ? (nomeNaTela(alvoAcerto?.nome) || 'Nenhum Alvo!') : origemArea === 'self' ? 'Meu Personagem' : `Célula Livre [${coordLivreX}, ${coordLivreY}]`;
    const fora = isForaDeAlcance && origemArea !== 'self' && !semAlvo;

    return (
        <div className={`acerto-hud${fora ? ' acerto-hud--fora' : ''}${semAlvo ? ' acerto-hud--livre' : ''}`}>
            {maxArea > 0 && (
                <div className="acerto-hud-area">
                    <label className="combate-mini-campo">
                        <span>Origem da Explosão / Área:</span>
                        <select className="input-neon" value={origemArea} onChange={e => setOrigemArea(e.target.value)}>
                            <option value="alvo">Centrado no Alvo Selecionado</option>
                            <option value="self">Centrado em Mim (Emanação)</option>
                            <option value="livre">Coordenada Geográfica Livre</option>
                        </select>
                    </label>
                    {origemArea === 'livre' && (
                        <div className="combate-linha">
                            <input className="input-neon combate-input-curto" type="number" placeholder="X" aria-label="Coordenada X" value={coordLivreX} onChange={e => setCoordLivreX(e.target.value)} />
                            <input className="input-neon combate-input-curto" type="number" placeholder="Y" aria-label="Coordenada Y" value={coordLivreY} onChange={e => setCoordLivreY(e.target.value)} />
                        </div>
                    )}
                    <label className="combate-mini-campo">
                        <span>Alvos Afetados (Fogo Amigo):</span>
                        <select className="input-neon" value={alvoFiltro} onChange={e => setAlvoFiltro(e.target.value)}>
                            <option value="todos">Todos na Área (Dano Colateral!)</option>
                            <option value="inimigos">Apenas Inimigos (Ignorar Aliados)</option>
                            <option value="aliados">Apenas Aliados (Ignorar Inimigos)</option>
                        </select>
                    </label>
                </div>
            )}
            {semAlvo ? (
                <p className="acerto-hud-texto">🎯 Sem alvo no mapa: a rolagem é livre. <span className="acerto-hud-alcance">Seu Alcance Máx: <b>{maxAlcance}Q</b>{maxArea > 0 && <> · Raio da Explosão: <b>{maxArea}Q</b></>}</span></p>
            ) : (
                <p className="acerto-hud-texto">
                    🎯 Foco Geométrico: <b>{alvoTexto}</b> · Distância de Mim até lá: <b>{distQuadrados}Q ({distReal.toFixed(1)} {unidadeEscala})</b>
                    <span className="acerto-hud-alcance">Seu Alcance Máx: <b>{maxAlcance}Q</b>{maxArea > 0 && <> · Raio da Explosão: <b>{maxArea}Q</b></>}</span>
                </p>
            )}
            {fora && <p className="acerto-hud-alerta" role="alert">⚠️ FORA DE ALCANCE! APROXIME-SE!</p>}
        </div>
    );
}

export function AcertoRolarButton() {
    const ctx = useAcertoForm();
    if (!ctx) return PROVIDER_FALLBACK;
    const { alvoAcerto, isForaDeAlcance, maxArea, origemArea, rolarAcerto } = ctx;

    // Sem alvo escolhido (origem "alvo" vazia) é uma rolagem LIVRE: não há distância a checar.
    const rolagemLivre = origemArea === 'alvo' && !alvoAcerto;
    const podeLancar = !isForaDeAlcance || origemArea === 'self' || rolagemLivre;
    const alvoValido = alvoAcerto || origemArea === 'self' || origemArea === 'livre';

    return (
        <button type="button" className="btn-neon btn-gold combate-btn-principal acerto-rolar" onClick={rolarAcerto} disabled={!podeLancar}>
            {alvoValido
                ? (!podeLancar ? 'MUITO LONGE PARA LANÇAR' : (maxArea > 0 ? `💥 DISPARAR EM ÁREA / ZONA` : `TENTAR ACERTAR O ALVO`))
                : 'ROLAR ACERTO LIVRE'}
        </button>
    );
}
