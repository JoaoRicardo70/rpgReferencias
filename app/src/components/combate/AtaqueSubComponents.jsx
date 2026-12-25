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
import { custoDoGolpe } from '../../core/configGolpe';
import CampoPercCusto from '../shared/CampoPercCusto';

const PROVIDER_FALLBACK = (
    <div style={{ color: '#888', padding: 10 }}>Ataque provider nao encontrado</div>
);

export function AtaqueElementoSelector() {
    const ctx = useAtaqueForm();
    if (!ctx) return null;
    const { elementoAtivo, setElementoAtivo, elementosDinamicos, danoVerdadeiro, setDanoVerdadeiro, tiposDanoGolpe, setTiposDanoGolpe, ajusteGolpe, setAjusteGolpe, souMestre, escolhaTiposGolpe, setEscolhaTiposGolpe, fontesComEscolhaDeTipo } = ctx;

    return (
        <div className="def-box fade-in" style={{ marginBottom: 15, borderLeft: '4px solid #00ffcc' }}>
            <h4 style={{ color: '#00ffcc', margin: '0 0 10px 0', fontSize: '0.85em', textTransform: 'uppercase' }}>⚡ Infusão Elemental do Ataque</h4>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                {elementosDinamicos.map(el => (
                    <button 
                        key={el.id}
                        onClick={() => setElementoAtivo(el.id)}
                        className={`btn-neon ${elementoAtivo === el.id ? 'btn-green' : ''}`}
                        style={{ 
                            flex: '1 1 80px', padding: '6px', fontSize: '0.75em', margin: 0,
                            borderColor: elementoAtivo === el.id ? (el.cor || '#444') : '#444',
                            color: elementoAtivo === el.id ? '#fff' : '#888',
                            background: elementoAtivo === el.id ? `${el.cor || '#00ffcc'}30` : 'transparent'
                        }}
                    >
                        {el.icone} {el.nome}
                    </button>
                ))}
            </div>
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
        </div>
    );
}

export function AtaqueFuriaDisplay() {
    const ctx = useAtaqueForm();
    if (!ctx) return PROVIDER_FALLBACK;

    const { multiplicadorFuriaClasse, multiplicadorFuriaVisor, percAtualLostFloor, percEfetivoParaDisplay, furiaAcalmadaMsg, acalmarFuria } = ctx;

    if (multiplicadorFuriaClasse <= 0) return null;

    return (
        <div className="def-box fade-in" style={{ marginBottom: 15, background: 'rgba(255, 0, 0, 0.1)', border: '1px solid rgba(255,0,0,0.5)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ color: '#ff0000', margin: 0, textShadow: '0 0 5px #ff0000' }}>🩸 Furia Berserker (Mad Enhancement)</h3>
                <button className="btn-neon btn-small" onClick={acalmarFuria} style={{ margin: 0, borderColor: furiaAcalmadaMsg ? '#0f0' : '#fff', color: furiaAcalmadaMsg ? '#0f0' : '#fff' }}>{furiaAcalmadaMsg ? '✨ FÚRIA RESETADA!' : 'Acalmar Fúria'}</button>
            </div>
            <div style={{ marginTop: 10, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div style={{ background: 'rgba(0,0,0,0.5)', padding: '10px', borderRadius: '5px' }}>
                    <span style={{ color: '#aaa', fontSize: '0.8em', display: 'block' }}>Vida Perdida Atual:</span>
                    <span style={{ color: '#ffcc00', fontSize: '1.2em', fontWeight: 'bold' }}>{percAtualLostFloor}%</span>
                </div>
                <div style={{ background: 'rgba(255,0,0,0.2)', padding: '10px', borderRadius: '5px', borderLeft: '3px solid #ff0000' }}>
                    <span style={{ color: '#aaa', fontSize: '0.8em', display: 'block' }}>Máximo Atingido (Mantido após Cura):</span>
                    <span style={{ color: '#ff0000', fontSize: '1.2em', fontWeight: 'bold' }}>{percEfetivoParaDisplay}%</span>
                </div>
            </div>
            <p style={{ color: '#0f0', fontSize: '0.9em', marginTop: 10, marginBottom: 0 }}>↳ Bônus no Multiplicador Geral do Poder Calculado: <strong style={{ color: '#fff' }}>+{multiplicadorFuriaVisor}x</strong></p>
        </div>
    );
}

export function AtaqueCriticoConfig() {
    const ctx = useAtaqueForm();
    if (!ctx) return PROVIDER_FALLBACK;
    const {
        critNormalMin, setCritNormalMin, critNormalMax, setCritNormalMax,
        critFatalMin, setCritFatalMin, critFatalMax, setCritFatalMax,
        autoCritNormal, autoCritFatal, forcarCritNormal, setForcarCritNormal,
        forcarCritFatal, setForcarCritFatal
    } = ctx;

    return (
        <div className="def-box" style={{ marginBottom: 15 }}>
            <h3 style={{ color: '#0ff', margin: '0 0 10px 0' }}>Configuração de Crítico</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 15 }}>
                <div style={{ background: 'rgba(0,0,0,0.3)', padding: 10, borderRadius: 5, borderLeft: '3px solid #ffcc00' }}>
                    <div style={{ color: '#ffcc00', fontSize: '0.85em', fontWeight: 'bold', marginBottom: 5 }}>⚡ CRÍTICO NORMAL</div>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                        <input className="input-neon" type="number" min="1" max="20" value={critNormalMin} onChange={e => setCritNormalMin(e.target.value)} style={{ width: 50, padding: 4 }} />
                        <span style={{ color: '#aaa' }}>a</span>
                        <input className="input-neon" type="number" min="1" max="20" value={critNormalMax} onChange={e => setCritNormalMax(e.target.value)} style={{ width: 50, padding: 4 }} />
                    </div>
                    <div style={{ marginTop: 8, display: 'flex', gap: 10 }}>
                        {autoCritNormal && <span style={{ background: '#ffcc00', color: '#000', padding: '2px 6px', borderRadius: 4, fontSize: '0.75em', fontWeight: 'bold' }}>AUTO ATIVADO</span>}
                        <label style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#aaa', fontSize: '0.8em', cursor: 'pointer' }}>
                            <input type="checkbox" checked={forcarCritNormal} onChange={e => setForcarCritNormal(e.target.checked)} /> Forçar Ativação
                        </label>
                    </div>
                </div>

                <div style={{ background: 'rgba(0,0,0,0.3)', padding: 10, borderRadius: 5, borderLeft: '3px solid #ff003c' }}>
                    <div style={{ color: '#ff003c', fontSize: '0.85em', fontWeight: 'bold', marginBottom: 5 }}>🔥 CRÍTICO FATAL</div>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                        <input className="input-neon" type="number" min="1" max="20" value={critFatalMin} onChange={e => setCritFatalMin(e.target.value)} style={{ width: 50, padding: 4 }} />
                        <span style={{ color: '#aaa' }}>a</span>
                        <input className="input-neon" type="number" min="1" max="20" value={critFatalMax} onChange={e => setCritFatalMax(e.target.value)} style={{ width: 50, padding: 4 }} />
                    </div>
                    <div style={{ marginTop: 8, display: 'flex', gap: 10 }}>
                        {autoCritFatal && <span style={{ background: '#ff003c', color: '#fff', padding: '2px 6px', borderRadius: 4, fontSize: '0.75em', fontWeight: 'bold' }}>AUTO ATIVADO</span>}
                        <label style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#aaa', fontSize: '0.8em', cursor: 'pointer' }}>
                            <input type="checkbox" checked={forcarCritFatal} onChange={e => setForcarCritFatal(e.target.checked)} /> Forçar Ativação
                        </label>
                    </div>
                </div>
            </div>
        </div>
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
            <div className="def-box" style={{ marginBottom: 15, borderLeft: '3px solid #0f0' }}>
                <h3 style={{ color: '#0f0', margin: '0 0 10px 0' }}>⚔️ Arma Espiritual Equipada: {armaEquipada.nome}</h3>
                <div style={{ color: '#aaa', fontSize: '0.85em' }}>
                    {armaEquipada.dadosQtd > 0 ? `Dano: ${armaEquipada.dadosQtd}d${armaEquipada.dadosFaces}` : 'Sem dado de dano válido (ex.: 250d8) no Relicário.'}
                    {armaEquipada.danoAtributos.length > 0 && ` + ${armaEquipada.danoAtributos.map(a => `${a.atributo}${a.multiplica ? ' (multiplica)' : ''}`).join(', ')}`}
                </div>
                {seletorDeForma}
            </div>
        );
    }

    return (
        <div className="def-box" style={{ marginBottom: 15, borderLeft: '3px solid #0f0' }}>
            <h3 style={{ color: '#0f0', margin: '0 0 10px 0' }}>⚔️ Arma Equipada: {armaEquipada.nome}</h3>
            {seletorDeForma}
            <div style={{ display: 'flex', gap: 15, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: '200px' }}>
                    <label style={{ color: '#aaa', fontSize: '0.85em' }}>Status Somados ao Multiplicador</label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 5 }}>
                        {STATS_LIST.map(st => (
                            <button key={st.value} className={`btn-neon ${armaStatusUsados.includes(st.value) ? 'btn-gold' : ''}`} onClick={() => toggleArmaStat(st.value)} style={{ padding: '4px 8px', fontSize: '0.75em', margin: 0 }}>
                                {st.label}
                            </button>
                        ))}
                    </div>
                </div>
                <div style={{ flex: 1, minWidth: '200px', background: 'rgba(0,255,255,0.05)', padding: 10, borderRadius: 5 }}>
                    <label style={{ color: '#0ff', fontSize: '0.85em', fontWeight: 'bold' }}>Energia de Combustão da Arma</label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 5 }}>
                        <select className="input-neon" value={armaEnergiaCombustao} onChange={e => setArmaEnergiaCombustao(e.target.value)} style={{ flex: 1, padding: 5 }}>
                            {ENERGIA_LIST.map(en => <option key={en.value} value={en.value}>{en.label}</option>)}
                        </select>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                            <input className="input-neon" type="number" min="0" max="100" value={armaPercEnergia} onChange={e => setArmaPercEnergia(e.target.value)} style={{ width: 60, padding: 5 }} />
                            <span style={{ color: '#aaa' }}>%</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export function AtaqueArmaVazia() {
    const ctx = useAtaqueForm();
    if (!ctx) return PROVIDER_FALLBACK;
    if (ctx.armaEquipada) return null;

    return (
        <div style={{ color: '#888', fontStyle: 'italic', marginBottom: 15, textAlign: 'center' }}>
            Nenhuma arma principal equipada no Inventário.
        </div>
    );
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
                                <span style={{ color: '#aaa', fontSize: '0.8em' }}>Combustão Base ({mag.custoValor || 0}%):</span>
                                <select className="input-neon" value={cfg.energiaCombustao} onChange={e => updateSkillConfig(mag.id, 'energiaCombustao', e.target.value)} style={{ width: 120, padding: 2, fontSize: '0.8em' }}>
                                    <option value="mana">Mana</option>
                                    <option value="aura">Aura</option>
                                    <option value="chakra">Chakra</option>
                                    <option value="livre">Livre</option>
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
        customLetalidade, setCustomLetalidade, 
        customEnergiaTipo, setCustomEnergiaTipo,
        customEnergiaCusto, setCustomEnergiaCusto,
        rolarDanoCustomizado, salvarFormula, deletarFormula, minhaFicha 
    } = ctx;

    const formulasSalvas = minhaFicha?.ataqueConfig?.formulasSalvas || [];

    return (
        <div className="def-box fade-in" style={{ marginBottom: 15, background: 'rgba(255, 0, 255, 0.05)', border: '1px solid #ff00ff' }}>
            <h3 style={{ color: '#ff00ff', margin: '0 0 5px 0' }}>🧩 Modo Deus (Fórmula Customizada)</h3>
            <p style={{ color: '#aaa', fontSize: '0.8em', margin: '0 0 10px 0' }}>Enquanto o sistema não automatiza sua ficha inteira, digite a matemática maluca aqui e deixe a engine rolar.</p>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <input 
                        className="input-neon" 
                        type="text" 
                        placeholder="Ex: ((5d10 x 61000) x 2) x 20" 
                        value={customFormula} 
                        onChange={e => setCustomFormula(e.target.value)} 
                        style={{ flex: '1 1 250px', fontSize: '1.1em', borderColor: '#ff00ff', color: '#fff', margin: 0 }}
                    />
                    
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#111', padding: '5px', borderRadius: 5, border: '1px solid #ff00ff' }}>
                        <span style={{ color: '#ffcc00', fontSize: '0.8em', fontWeight: 'bold' }}>+Letalidade:</span>
                        <input 
                            className="input-neon" 
                            type="number" 
                            value={customLetalidade} 
                            onChange={e => setCustomLetalidade(e.target.value)} 
                            style={{ width: 60, margin: 0, padding: 4 }} 
                        />
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#111', padding: '5px', borderRadius: 5, border: '1px solid #00ffcc' }}>
                        <span style={{ color: '#00ffcc', fontSize: '0.8em', fontWeight: 'bold' }}>⚡ Débito:</span>
                        <select 
                            className="input-neon" 
                            value={customEnergiaTipo} 
                            onChange={e => setCustomEnergiaTipo(e.target.value)} 
                            style={{ padding: '2px 4px', fontSize: '0.85em', borderColor: '#00ffcc', color: '#00ffcc', margin: 0 }}
                        >
                            <option value="nenhum">Nenhum</option>
                            <option value="mana">Mana</option>
                            <option value="aura">Aura</option>
                            <option value="chakra">Chakra</option>
                            <option value="corpo">Corpo</option>
                        </select>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                            <input 
                                className="input-neon" 
                                type="number" 
                                placeholder="%"
                                value={customEnergiaCusto} 
                                onChange={e => setCustomEnergiaCusto(e.target.value)} 
                                style={{ width: 55, margin: 0, padding: 4, borderColor: '#00ffcc', textAlign: 'center' }} 
                            />
                            <span style={{ color: '#00ffcc', fontSize: '0.85em', fontWeight: 'bold' }}>%</span>
                        </div>
                    </div>

                    <button 
                        className="btn-neon btn-blue" 
                        onClick={salvarFormula}
                        title="Salvar esta fórmula na memória"
                        style={{ padding: '0 15px', fontSize: '1.2em', margin: 0, height: '42px', borderColor: '#00aaff', color: '#00aaff' }}
                    >
                        💾
                    </button>

                    <button 
                        className="btn-neon" 
                        onClick={() => rolarDanoCustomizado()}
                        style={{ flex: '1 1 120px', height: '42px', background: 'rgba(255,0,255,0.2)', borderColor: '#ff00ff', color: '#ff00ff', fontWeight: 'bold', margin: 0 }}
                    >
                        🎲 ROLAR
                    </button>
                </div>
            </div>

            {formulasSalvas.length > 0 && (
                <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px dashed rgba(255,0,255,0.3)', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {formulasSalvas.map(f => (
                        <div key={f.id} style={{ display: 'flex', alignItems: 'center', background: 'rgba(0,0,0,0.5)', border: '1px solid #ff00ff', borderRadius: '20px', overflow: 'hidden' }}>
                            <button 
                                onClick={() => rolarDanoCustomizado(f.formula, f.letalidade, f.energiaTipo, f.energiaCusto)}
                                style={{ background: 'none', border: 'none', color: '#fff', padding: '4px 10px', fontSize: '0.85em', cursor: 'pointer', fontWeight: 'bold' }}
                                title={`Fórmula: ${f.formula} | Letalidade: +${f.letalidade || 0}${f.energiaTipo && f.energiaTipo !== 'nenhum' && f.energiaCusto ? ` | Custo: ${f.energiaCusto}% ${f.energiaTipo}` : ''}`}
                            >
                                ▶ {f.nome}{formulaDesatualizada(f) ? <span className="ataque-salvo-aviso" title="Salva antes da mudança de números: a fórmula tem os valores antigos. Refaça com 💾 Salvar Ataque."> ⚠️ antiga</span> : null}
                            </button>
                            <button 
                                onClick={() => { 
                                    setCustomFormula(f.formula); 
                                    setCustomLetalidade(f.letalidade || 0); 
                                    setCustomEnergiaTipo(f.energiaTipo || 'nenhum');
                                    setCustomEnergiaCusto(f.energiaCusto || 0);
                                }}
                                style={{ background: 'none', border: 'none', borderLeft: '1px solid #444', color: '#ffcc00', padding: '4px 8px', fontSize: '0.85em', cursor: 'pointer' }}
                                title="Editar"
                            >
                                ✏️
                            </button>
                            <button 
                                onClick={() => deletarFormula(f.id)}
                                style={{ background: 'rgba(255,0,0,0.2)', border: 'none', borderLeft: '1px solid #444', color: '#ff003c', padding: '4px 8px', fontSize: '0.85em', cursor: 'pointer' }}
                                title="Apagar"
                            >
                                ✕
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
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
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10, marginBottom: 5 }}>
                <label style={{ color: '#aaa', fontSize: '0.85em', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <input type="checkbox" checked={ignorarTravaAcerto} onChange={e => setIgnorarTravaAcerto(e.target.checked)} style={{ transform: 'scale(1.2)' }}/>
                    Ignorar Trava de Acerto (P/ Saving Throws ou Área)
                </label>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 5 }}>
                <button className="btn-neon btn-gold" onClick={salvarConfigAtaque} style={{ flex: 1 }}>Salvar Config</button>
                <button className="btn-neon btn-blue" onClick={salvarAtaque} title="Salvar este ataque montado (arma, habilidades e magias ativas) para executar rápido" style={{ flex: 1 }}>💾 Salvar Ataque</button>
                <button
                    className={`btn-neon ${(podeRolarDano || ignorarTravaAcerto) ? 'btn-red' : ''}`}
                    onClick={rolarDano}
                    style={{ flex: 1, opacity: (podeRolarDano || ignorarTravaAcerto) ? 1 : 0.5 }}
                    disabled={!podeRolarDano && !ignorarTravaAcerto}
                >
                    {alvoAtaque ? ((podeRolarDano || ignorarTravaAcerto) ? `ATACAR ${String(nomeNaTela(alvoAtaque.nome) || 'alvo').toUpperCase()}` : 'ACERTO NECESSARIO') : 'ROLAR DANO'}
                </button>
            </div>
            <AtaquesSalvosChips />
        </>
    );
}