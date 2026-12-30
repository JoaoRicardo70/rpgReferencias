import React from 'react';
import useStore from '../../stores/useStore';
import SeletorFormaArma from '../shared/SeletorFormaArma';
import { estadoEfetivoDaArma } from '../../core/armaEspiritualEfeitos';
import { reliquiaEmUso } from '../../core/acessoArmaEspiritual';
import TiposDanoSelecao from '../shared/TiposDanoSelecao';
import { rotuloTipoDano } from '../../core/tiposDano';
import { useAtaqueForm, STATS_LIST, ENERGIA_LIST } from './AtaqueFormContext';
import DisputaPoderResumo from './DisputaPoderResumo';
import { useNomeNaTela } from '../shared/useCegueira';
import { formulaDesatualizada } from '../../core/ataquesSalvos';
import { getMargemCusto, limitarPercComoPoder, podeConjurarComoPoder } from '../../core/custoPoder';
import { energiaDaTecnica, opcoesEnergiaDaTecnica, tecnicaEhFlexivel, tecnicaEhFixa, ROTULO_ENERGIA_TECNICA } from '../../core/energiaTecnica';
import { custoDoGolpe } from '../../core/configGolpe';
import CampoPercCusto from '../shared/CampoPercCusto';
import SeletorElemento from '../shared/SeletorElemento';
import Recolhivel from '../shared/Recolhivel';
import { custoMagiaComDominio } from '../../core/dominios';
import { elementosInatosDaFicha } from '../../core/energiasDaFicha';

const PROVIDER_FALLBACK = (
    <div style={{ color: '#888', padding: 10 }}>Ataque provider nao encontrado</div>
);

export function AtaqueElementoSelector() {
    const ctx = useAtaqueForm();
    if (!ctx) return null;
    const { elementoAtivo, elementoEscolhido, setElementoAtivo, elementosDinamicos, danoVerdadeiro, setDanoVerdadeiro, tiposDanoGolpe, setTiposDanoGolpe, ajusteGolpe, setAjusteGolpe, souMestre, escolhaTiposGolpe, setEscolhaTiposGolpe, fontesComEscolhaDeTipo, minhaFicha } = ctx;

    return (
        <section className="def-box combate-cartao combate-cartao--infusao fade-in">
            <h4 className="combate-cartao-titulo">⚡ Infusão Elemental do Ataque</h4>
            <SeletorElemento elementos={elementosDinamicos} valor={elementoAtivo} aoEscolher={setElementoAtivo} ficha={minhaFicha} rotulo="Elemento" variante="ataque" idBase="ataque-elemento" />
            {/* 🌈 Automático: o elemento da Técnica usada no golpe (core/elementoDoGolpe.js) */}
            {elementoEscolhido
                ? <button type="button" className="btn-neon elemento-automatico" onClick={() => setElementoAtivo(null)}>🔁 Voltar ao elemento automático</button>
                : <p className="combate-nota">Automático: segue a Técnica usada no golpe. Escolha outro para trocar. A fórmula livre só tem elemento se você escolher um.</p>}
            {/* 💀 Dano Verdadeiro: ignora Reduções, Resistências, Imunidades e Domínio (core/reducaoDano.js) */}
            <label className="dano-de-dado-check dano-verdadeiro-check" title="Dano Verdadeiro ignora QUAISQUER resistências e imunidades do alvo.">
                <input type="checkbox" checked={!!danoVerdadeiro} onChange={e => setDanoVerdadeiro(e.target.checked)} /> 💀 Dano Verdadeiro (ignora resistências e imunidades)
            </label>
            {/* 🗡️ Tipos de Dano deste golpe (somam aos declarados nos Poderes, Técnicas e arma) */}
            {setTiposDanoGolpe && <TiposDanoSelecao valor={tiposDanoGolpe} aoMudar={setTiposDanoGolpe} rotulo="Tipo de Dano deste golpe" />}
            {/* 🗡️ Fontes que são UM tipo ou outro conforme o golpe (core/usoHabilidade.js): quem ataca escolhe. */}
            {setEscolhaTiposGolpe && (fontesComEscolhaDeTipo || []).map(f => (
                <label key={f.chave} className="tipos-dano-escolha">
                    {f.nome}: este golpe é
                    <select className="input-neon" value={(escolhaTiposGolpe || {})[f.chave] || f.tipos[0]} onChange={e => setEscolhaTiposGolpe({ ...(escolhaTiposGolpe || {}), [f.chave]: e.target.value })}>
                        {f.tipos.map(t => <option key={t} value={t}>{rotuloTipoDano(t)}</option>)}
                    </select>
                </label>
            ))}
            {souMestre && setAjusteGolpe && (
                <label className="tipos-dano-ajuste" title="Circunstância do momento: positivo causa mais, negativo causa menos. Vale só para este golpe.">
                    Ajuste de circunstância (%) <input type="number" className="input-neon" value={ajusteGolpe} onChange={e => setAjusteGolpe(e.target.value)} placeholder="0" />
                </label>
            )}
        </section>
    );
}

export function AtaqueFuriaDisplay() {
    const ctx = useAtaqueForm();
    if (!ctx) return PROVIDER_FALLBACK;

    const { multiplicadorFuriaClasse, multiplicadorFuriaVisor, percAtualLostFloor, percEfetivoParaDisplay, furiaAcalmadaMsg, acalmarFuria } = ctx;

    if (multiplicadorFuriaClasse <= 0) return null;

    return (
        <section className="def-box combate-cartao combate-cartao--perigo fade-in">
            <div className="combate-cartao-cabeca">
                <h3 className="combate-cartao-titulo">🩸 Furia Berserker (Mad Enhancement)</h3>
                <button type="button" className={`btn-neon btn-small combate-btn-mini${furiaAcalmadaMsg ? ' combate-btn-ok' : ''}`} onClick={acalmarFuria}>{furiaAcalmadaMsg ? '✨ FÚRIA RESETADA!' : 'Acalmar Fúria'}</button>
            </div>
            <div className="combate-numeros">
                <div className="combate-numero"><span>Vida Perdida Atual:</span><b>{percAtualLostFloor}%</b></div>
                <div className="combate-numero combate-numero--destaque"><span>Máximo Atingido (Mantido após Cura):</span><b>{percEfetivoParaDisplay}%</b></div>
            </div>
            <p className="combate-nota">↳ Bônus no Multiplicador Geral do Poder Calculado: <strong>+{multiplicadorFuriaVisor}x</strong></p>
        </section>
    );
}

function FaixaCritico({ titulo, classe, min, setMin, max, setMax, auto, forcar, setForcar }) {
    return (
        <div className={`combate-critico ${classe}`}>
            <div className="combate-critico-titulo">{titulo}</div>
            <div className="combate-critico-faixa">
                <input className="input-neon" type="number" min="1" max="20" value={min} onChange={e => setMin(e.target.value)} aria-label={`${titulo}: de`} />
                <span>a</span>
                <input className="input-neon" type="number" min="1" max="20" value={max} onChange={e => setMax(e.target.value)} aria-label={`${titulo}: até`} />
            </div>
            <div className="combate-critico-opcoes">
                {auto && <span className="combate-selo">AUTO ATIVADO</span>}
                <label className="combate-check">
                    <input type="checkbox" checked={forcar} onChange={e => setForcar(e.target.checked)} /> Forçar Ativação
                </label>
            </div>
        </div>
    );
}

const faixa = (min, max) => (String(min) === String(max) ? `${min}` : `${min}–${max}`);

// 🎯 Crítico: recolhido com o resumo das faixas no título (abre sozinho quando algo está forçado ou ativo).
export function AtaqueCriticoConfig() {
    const ctx = useAtaqueForm();
    if (!ctx) return PROVIDER_FALLBACK;
    const {
        critNormalMin, setCritNormalMin, critNormalMax, setCritNormalMax,
        critFatalMin, setCritFatalMin, critFatalMax, setCritFatalMax,
        autoCritNormal, autoCritFatal, forcarCritNormal, setForcarCritNormal,
        forcarCritFatal, setForcarCritFatal
    } = ctx;
    const destaque = !!(autoCritNormal || autoCritFatal || forcarCritNormal || forcarCritFatal);

    return (
        <Recolhivel className="def-box combate-cartao combate-recolhivel" abrir={destaque} resumoClassName="combate-recolhivel-resumo" resumo={<>
                <span className="combate-cartao-titulo">Configuração de Crítico</span>
                <span className="combate-resumo-info">⚡ {faixa(critNormalMin, critNormalMax)} · 🔥 {faixa(critFatalMin, critFatalMax)}{destaque ? ' · ativo' : ''}</span>
            </>}>
            <div className="combate-critico-grade">
                <FaixaCritico titulo="⚡ CRÍTICO NORMAL" classe="combate-critico--normal" min={critNormalMin} setMin={setCritNormalMin} max={critNormalMax} setMax={setCritNormalMax} auto={autoCritNormal} forcar={forcarCritNormal} setForcar={setForcarCritNormal} />
                <FaixaCritico titulo="🔥 CRÍTICO FATAL" classe="combate-critico--fatal" min={critFatalMin} setMin={setCritFatalMin} max={critFatalMax} setMax={setCritFatalMax} auto={autoCritFatal} forcar={forcarCritFatal} setForcar={setForcarCritFatal} />
            </div>
        </Recolhivel>
    );
}

export function AtaqueArmaEquipada() {
    const ctx = useAtaqueForm();
    const isMestre = useStore(s => s.isMestre);
    if (!ctx) return PROVIDER_FALLBACK;
    const { armaEquipada, armaStatusUsados, toggleArmaStat, armaEnergiaCombustao, setArmaEnergiaCombustao, armaPercEnergia, setArmaPercEnergia } = ctx;

    // Com a Arma Espiritual em uso, a troca de forma fica à mão mesmo quando outra arma (ou nenhuma) dá o dado do golpe.
    const seletorDeForma = estadoEfetivoDaArma(ctx.minhaFicha) ? <SeletorFormaArma ficha={ctx.minhaFicha} bloqueado={!!(reliquiaEmUso(ctx.minhaFicha) || {}).trancadaParaJogador && !isMestre} /> : null;
    if (!armaEquipada) return seletorDeForma;

    // A Arma Espiritual tem os atributos e o dado definidos no Relicário (Capítulo 1); aqui só se mostra.
    if (armaEquipada.virtual) {
        return (
            <section className="def-box combate-cartao combate-cartao--arma">
                <h3 className="combate-cartao-titulo">⚔️ Arma Espiritual Equipada: {armaEquipada.nome}</h3>
                <p className="combate-nota">
                    {armaEquipada.dadosQtd > 0 ? `Dano: ${armaEquipada.dadosQtd}d${armaEquipada.dadosFaces}` : 'Sem dado de dano válido (ex.: 250d8) no Relicário.'}
                    {armaEquipada.danoAtributos.length > 0 && ` + ${armaEquipada.danoAtributos.map(a => `${a.atributo}${a.multiplica ? ' (multiplica)' : ''}`).join(', ')}`}
                </p>
                {seletorDeForma}
            </section>
        );
    }

    return (
        <section className="def-box combate-cartao combate-cartao--arma">
            <h3 className="combate-cartao-titulo">⚔️ Arma Equipada: {armaEquipada.nome}</h3>
            {seletorDeForma}
            <div className="combate-arma-grade">
                <div className="combate-campo">
                    <span className="combate-rotulo">Status Somados ao Multiplicador</span>
                    <div className="combate-chips">
                        {STATS_LIST.map(st => {
                            const ligado = armaStatusUsados.includes(st.value);
                            return (
                                <button key={st.value} type="button" className={`btn-neon combate-chip${ligado ? ' btn-gold ativo' : ''}`} aria-pressed={ligado} onClick={() => toggleArmaStat(st.value)}>
                                    {st.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
                <div className="combate-campo">
                    <span className="combate-rotulo">Energia de Combustão da Arma</span>
                    <div className="combate-linha">
                        <select className="input-neon" value={armaEnergiaCombustao} onChange={e => setArmaEnergiaCombustao(e.target.value)} aria-label="Energia de Combustão da Arma">
                            {ENERGIA_LIST.map(en => <option key={en.value} value={en.value}>{en.label}</option>)}
                        </select>
                        <input className="input-neon combate-input-curto" type="number" min="0" max="100" value={armaPercEnergia} onChange={e => setArmaPercEnergia(e.target.value)} aria-label="Porcentagem de energia da arma" />
                        <span>%</span>
                    </div>
                </div>
            </div>
        </section>
    );
}

export function AtaqueArmaVazia() {
    const ctx = useAtaqueForm();
    if (!ctx) return PROVIDER_FALLBACK;
    if (ctx.armaEquipada) return null;

    return <p className="combate-nota combate-nota--centro">Nenhuma arma principal equipada no Inventário.</p>;
}

// 🔋 "Conjurar como Poder": 0% de energia gasta, benefício de um Custo da margem [mín, máx] da habilidade.
// Só aparece quando o Mestre liberou a capacidade na ficha e a habilidade não foi vetada.
function ComoPoderControle({ hab, cfg, ficha, updateSkillConfig }) {
    if (!podeConjurarComoPoder(ficha, hab)) return null;
    const margem = getMargemCusto(hab);
    if (margem.max <= 0) return null;
    const perc = limitarPercComoPoder(hab, cfg.percComoPoder);
    return (
        <div className="como-poder-linha">
            <label className="como-poder-marcador">
                <input type="checkbox" checked={!!cfg.comoPoder} onChange={e => updateSkillConfig(hab.id, 'comoPoder', e.target.checked)} />
                {' '}Conjurar como Poder (0% de energia)
            </label>
            {cfg.comoPoder && (
                <label className="como-poder-perc">
                    Custo do benefício ({margem.min}% a {margem.max}%):{' '}
                    <input className="input-neon" type="number" min={margem.min} max={margem.max} step="any" value={cfg.percComoPoder ?? margem.max}
                        onChange={e => updateSkillConfig(hab.id, 'percComoPoder', e.target.value === '' ? undefined : parseFloat(e.target.value))}
                        onBlur={() => updateSkillConfig(hab.id, 'percComoPoder', perc)} />
                    {' '}%
                </label>
            )}
        </div>
    );
}

// 🔋 Quanta energia gastar no golpe, dentro da margem de Custo [mín, máx]. Gastar mais sobe o Poder do golpe e, com `dadoPorCusto`, rola mais dados.
function EnergiaGastaControle({ hab, cfg, ficha, updateSkillConfig, tecnica = false }) {
    const margem = getMargemCusto(hab);
    if (margem.max <= margem.min || (cfg.comoPoder && podeConjurarComoPoder(ficha, hab)) || !ficha[cfg.energiaCombustao || 'mana']) return null;
    const { dado } = custoDoGolpe(ficha, hab, cfg, { tecnica });
    return (
        <div className="como-poder-linha">
            <label className="como-poder-perc">
                🔋 Energia gasta ({margem.min}% a {margem.max}%):{' '}
                <CampoPercCusto hab={hab} valor={cfg.percCusto} aoMudar={v => updateSkillConfig(hab.id, 'percCusto', v)} rotulo={`Energia gasta em ${hab.nome || 'habilidade'} (%)`} />
                {' '}%{dado ? ` → +${dado.qtd}d${dado.faces}` : ''}
            </label>
        </div>
    );
}

export function AtaqueHabilidadesAtivas() {
    const ctx = useAtaqueForm();
    if (!ctx) return PROVIDER_FALLBACK;
    const { poderesAtivos, skillConfigs, updateSkillConfig, toggleSkillStat, armaEquipada, minhaFicha } = ctx;

    if (!poderesAtivos || poderesAtivos.length === 0) return null;

    return (
        <div className="def-box" style={{ marginBottom: 15, borderLeft: '3px solid #ffcc00' }}>
            <h3 style={{ color: '#ffcc00', margin: '0 0 10px 0' }}>✨ Habilidades Ativadas</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {poderesAtivos.map(hab => {
                    const cfg = skillConfigs[hab.id] || { statusUsados: ['forca'], energiaCombustao: 'mana' };
                    const vincStr = hab.armaVinculada && armaEquipada && String(hab.armaVinculada) === String(armaEquipada.id) ? ' (Vinculada à Arma)' : '';
                    return (
                        <div key={hab.id} style={{ background: 'rgba(0,0,0,0.4)', padding: 10, borderRadius: 5, border: '1px solid #444' }}>
                            <div style={{ color: '#fff', fontWeight: 'bold', marginBottom: 8 }}>{hab.nome} <span style={{ color: '#0f0', fontSize: '0.8em' }}>{vincStr}</span></div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                {STATS_LIST.map(st => (
                                    <button key={st.value} className={`btn-neon ${cfg.statusUsados.includes(st.value) ? 'btn-gold' : ''}`} onClick={() => toggleSkillStat(hab.id, st.value)} style={{ padding: '2px 6px', fontSize: '0.7em', margin: 0 }}>
                                        {st.label}
                                    </button>
                                ))}
                            </div>
                            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                                <span style={{ color: '#aaa', fontSize: '0.8em' }}>Combustão Extra ({hab.custoPercentual || 0}%):</span>
                                <select className="input-neon" value={cfg.energiaCombustao} onChange={e => updateSkillConfig(hab.id, 'energiaCombustao', e.target.value)} style={{ width: 120, padding: 2, fontSize: '0.8em' }}>
                                    {ENERGIA_LIST.map(en => <option key={en.value} value={en.value}>{en.label}</option>)}
                                </select>
                            </div>
                            <ComoPoderControle hab={hab} cfg={cfg} ficha={minhaFicha} updateSkillConfig={updateSkillConfig} />
                            <EnergiaGastaControle hab={hab} cfg={cfg} ficha={minhaFicha} updateSkillConfig={updateSkillConfig} />
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

// 🎚️ Custo da Técnica com o desconto do Domínio do elemento (o mesmo que o golpe drena: core/configGolpe.js + core/engine.js).
function textoCustoComDominio(ficha, mag) {
    const inato = elementosInatosDaFicha(ficha).includes(String(mag.elemento || 'Neutro').toLowerCase().trim());
    const c = custoMagiaComDominio(ficha, mag, inato);
    if (inato) return `${c.base}% · inato`;
    return c.fator < 1 && c.base > 0 ? `${c.custo}% · era ${c.base}%, Domínio ${c.pct}%` : `${c.base}%`;
}

export function AtaqueMagiasPreparadas() {
    const ctx = useAtaqueForm();
    if (!ctx) return PROVIDER_FALLBACK;
    const { magiasOfensivas, skillConfigs, updateSkillConfig, toggleSkillStat, minhaFicha } = ctx;

    if (!magiasOfensivas || magiasOfensivas.length === 0) return null;

    return (
        <div className="def-box" style={{ marginBottom: 15, borderLeft: '3px solid #ff00ff' }}>
            <h3 style={{ color: '#ff00ff', margin: '0 0 10px 0' }}>🔮 Magias Preparadas</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {magiasOfensivas.map(mag => {
                    const cfg = skillConfigs[mag.id] || { statusUsados: ['inteligencia'], energiaCombustao: 'mana' };
                    return (
                        <div key={mag.id} style={{ background: 'rgba(0,0,0,0.4)', padding: 10, borderRadius: 5, border: '1px solid #444' }}>
                            <div style={{ color: '#fff', fontWeight: 'bold', marginBottom: 8 }}>{mag.nome} <span style={{ color: '#ff00ff', fontSize: '0.8em' }}>({mag.elemento || 'Neutro'})</span></div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                                {STATS_LIST.map(st => (
                                    <button key={st.value} className={`btn-neon ${cfg.statusUsados.includes(st.value) ? 'btn-gold' : ''}`} onClick={() => toggleSkillStat(mag.id, st.value)} style={{ padding: '2px 6px', fontSize: '0.7em', margin: 0 }}>
                                        {st.label}
                                    </button>
                                ))}
                            </div>
                            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                                <span style={{ color: '#aaa', fontSize: '0.8em' }}>Combustão Base ({textoCustoComDominio(minhaFicha, mag)}){tecnicaEhFlexivel(mag) ? ' ⇄ flexível' : tecnicaEhFixa(mag) ? ' 🔒 fixa' : ''}:</span>
                                {/* ⇄ Flexível: escolhe Mana/Aura/Chakra na hora. 🔒 Kekkei: a energia gravada, sem troca (core/energiaTecnica.js). */}
                                <select className="input-neon" value={energiaDaTecnica(minhaFicha, mag, cfg.energiaCombustao)} disabled={tecnicaEhFixa(mag)} onChange={e => updateSkillConfig(mag.id, 'energiaCombustao', e.target.value)} style={{ width: 120, padding: 2, fontSize: '0.8em' }}>
                                    {opcoesEnergiaDaTecnica(minhaFicha, mag, cfg.energiaCombustao).map(en => <option key={en} value={en}>{ROTULO_ENERGIA_TECNICA[en] || en}</option>)}
                                </select>
                            </div>
                            <ComoPoderControle hab={mag} cfg={cfg} ficha={minhaFicha} updateSkillConfig={updateSkillConfig} />
                            <EnergiaGastaControle tecnica hab={mag} cfg={cfg} ficha={minhaFicha} updateSkillConfig={updateSkillConfig} />
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export function AtaqueDanoCustomizado() {
    const ctx = useAtaqueForm();
    if (!ctx) return PROVIDER_FALLBACK;

    const {
        customFormula, setCustomFormula,
        formulaProporcional, setFormulaProporcional,
        customLetalidade, setCustomLetalidade,
        customEnergiaTipo, setCustomEnergiaTipo,
        customEnergiaCusto, setCustomEnergiaCusto,
        rolarDanoCustomizado, salvarFormula, deletarFormula, minhaFicha
    } = ctx;

    const formulasSalvas = minhaFicha?.ataqueConfig?.formulasSalvas || [];

    // 🧩 Recolhido: abre sozinho quando já há fórmula digitada ou salva.
    return (
        <Recolhivel className="def-box combate-cartao combate-cartao--deus combate-recolhivel fade-in" abrir={!!customFormula || formulasSalvas.length > 0} resumoClassName="combate-recolhivel-resumo" resumo={<>
                <span className="combate-cartao-titulo">🧩 Modo Deus (Fórmula Customizada)</span>
                {formulasSalvas.length > 0 && <span className="combate-resumo-info">{formulasSalvas.length} salva{formulasSalvas.length === 1 ? '' : 's'}</span>}
            </>}>
            <p className="combate-nota">Enquanto o sistema não automatiza sua ficha inteira, digite a matemática maluca aqui e deixe a engine rolar.</p>
            <div className="combate-deus-linha">
                <input className="input-neon combate-deus-formula" type="text" placeholder="Ex: ((5d10 x 61000) x 2) x 20" value={customFormula} onChange={e => setCustomFormula(e.target.value)} aria-label="Fórmula customizada" />
                <label className="combate-mini-campo">
                    <span>+Letalidade:</span>
                    <input className="input-neon combate-input-curto" type="number" value={customLetalidade} onChange={e => setCustomLetalidade(e.target.value)} />
                </label>
                <div className="combate-mini-campo" role="group" aria-label="Débito de energia">
                    <span>⚡ Débito:</span>
                    <select className="input-neon" value={customEnergiaTipo} onChange={e => setCustomEnergiaTipo(e.target.value)} aria-label="Energia debitada">
                        <option value="nenhum">Nenhum</option>
                        <option value="mana">Mana</option>
                        <option value="aura">Aura</option>
                        <option value="chakra">Chakra</option>
                        <option value="corpo">Corpo</option>
                    </select>
                    <input className="input-neon combate-input-curto" type="number" placeholder="%" value={customEnergiaCusto} onChange={e => setCustomEnergiaCusto(e.target.value)} aria-label="Custo de energia (%)" />
                    <span>%</span>
                </div>
                <button type="button" className="btn-neon btn-blue combate-btn-icone" onClick={salvarFormula} title="Salvar esta fórmula na memória" aria-label="Salvar esta fórmula">💾</button>
                <button type="button" className="btn-neon combate-btn-rolar" onClick={() => rolarDanoCustomizado()}>🎲 ROLAR</button>
            </div>
            {setFormulaProporcional && (
                <label className="dano-de-dado-check" title="Desmarcado: o alvo sofre o número rolado, como num ataque comum. Marcado: cada ponto rolado vale uma fração da Vida máxima dele (o padrão é 0,5%). Serve para fórmulas pequenas, como 5d10; com centenas de dados o dano explode.">
                    <input type="checkbox" checked={formulaProporcional === true} onChange={e => setFormulaProporcional(e.target.checked)} /> 🎲 Proporcional à Vida do alvo (só para poucos dados; vale na próxima rolagem)
                </label>
            )}

            {formulasSalvas.length > 0 && (
                <div className="combate-formulas">
                    {formulasSalvas.map(f => (
                        <div key={f.id} className="combate-formula">
                            <button
                                type="button"
                                className="combate-formula-rolar"
                                onClick={() => rolarDanoCustomizado(f.formula, f.letalidade, f.energiaTipo, f.energiaCusto)}
                                title={`Fórmula: ${f.formula} | Letalidade: +${f.letalidade || 0}${f.energiaTipo && f.energiaTipo !== 'nenhum' && f.energiaCusto ? ` | Custo: ${f.energiaCusto}% ${f.energiaTipo}` : ''}`}
                            >
                                ▶ {f.nome}{formulaDesatualizada(f) ? <span className="ataque-salvo-aviso" title="Salva antes da mudança de números: a fórmula tem os valores antigos. Refaça com 💾 Salvar Ataque."> ⚠️ antiga</span> : null}
                            </button>
                            <button
                                type="button"
                                className="combate-formula-editar"
                                onClick={() => {
                                    setCustomFormula(f.formula);
                                    setCustomLetalidade(f.letalidade || 0);
                                    setCustomEnergiaTipo(f.energiaTipo || 'nenhum');
                                    setCustomEnergiaCusto(f.energiaCusto || 0);
                                }}
                                title="Editar"
                                aria-label={`Editar ${f.nome}`}
                            >
                                ✏️
                            </button>
                            <button type="button" className="combate-formula-apagar" onClick={() => deletarFormula(f.id)} title="Apagar" aria-label={`Apagar ${f.nome}`}>✕</button>
                        </div>
                    ))}
                </div>
            )}
        </Recolhivel>
    );
}

// 💾 Ataques Salvos (configuração): executam recalculando com as regras atuais (core/ataquesSalvos.js).
// `aoEscolher` (atalhos do Mapa): em vez de rolar direto, entrega o ataque para abrir a janelinha de opções do golpe.
export function AtaquesSalvosChips({ comExcluir = true, aoEscolher = null }) {
    const ctx = useAtaqueForm();
    if (!ctx) return null;
    const { minhaFicha, rolarAtaqueSalvo, deletarAtaqueSalvo, podeRolarDano, ignorarTravaAcerto } = ctx;
    const salvos = minhaFicha?.ataqueConfig?.ataquesSalvos || [];
    if (salvos.length === 0) return null;
    const liberado = podeRolarDano || ignorarTravaAcerto;
    return (
        <div className="ataques-salvos-chips">
            {salvos.map(a => (
                <div key={a.id} className="ataque-salvo-chip">
                    <button className="ataque-salvo-rolar" disabled={!liberado} onClick={() => (aoEscolher ? aoEscolher(a) : rolarAtaqueSalvo(a))} title={aoEscolher ? 'Escolha energia, débito e "como Poder" e role' : 'Executa com a configuração salva e o cálculo atual'}>▶ {a.nome}</button>
                    {comExcluir && <button className="ataque-salvo-apagar" onClick={() => deletarAtaqueSalvo(a.id)} title="Apagar">✕</button>}
                </div>
            ))}
        </div>
    );
}

export function AtaqueBotoesAcao() {
    const ctx = useAtaqueForm();
    const nomeNaTela = useNomeNaTela();
    if (!ctx) return PROVIDER_FALLBACK;

    const { podeRolarDano, alvoAtaque, disputaAlvo, ignorarTravaAcerto, setIgnorarTravaAcerto, salvarConfigAtaque, rolarDano, salvarAtaque } = ctx;
    const liberado = podeRolarDano || ignorarTravaAcerto;

    return (
        <>
            {alvoAtaque && (
                <DisputaPoderResumo
                    disputa={disputaAlvo}
                    nomeAtacante="Você"
                    nomeDefensor={nomeNaTela(alvoAtaque.nome) || 'Alvo'}
                    semPoderTexto="Esta entidade não tem Poder definido (o Mestre define no token): o dano entra inteiro (x1)."
                />
            )}
            <div className="combate-acoes">
                <label className="combate-check combate-acoes-trava">
                    <input type="checkbox" checked={ignorarTravaAcerto} onChange={e => setIgnorarTravaAcerto(e.target.checked)} />
                    Ignorar Trava de Acerto (P/ Saving Throws ou Área)
                </label>
                <div className="combate-acoes-botoes">
                    <button type="button" className="btn-neon btn-gold combate-btn-secundario" onClick={salvarConfigAtaque}>Salvar Config</button>
                    <button type="button" className="btn-neon btn-blue combate-btn-secundario" onClick={salvarAtaque} title="Salvar este ataque montado (arma, habilidades e magias ativas) para executar rápido">💾 Salvar Ataque</button>
                    <button
                        type="button"
                        className={`btn-neon combate-btn-principal${liberado ? ' btn-red' : ''}`}
                        onClick={rolarDano}
                        disabled={!liberado}
                    >
                        {alvoAtaque ? (liberado ? `ATACAR ${String(nomeNaTela(alvoAtaque.nome) || 'alvo').toUpperCase()}` : 'ACERTO NECESSARIO') : 'ROLAR DANO'}
                    </button>
                </div>
            </div>
            <AtaquesSalvosChips />
        </>
    );
}
