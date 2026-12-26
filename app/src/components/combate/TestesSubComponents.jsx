import React from 'react';
import { useTestesForm, SAVES, SKILLS } from './TestesFormContext';
import { TIPOS_ACAO, ROTULO_ACAO } from '../../core/acoes';
import { salvarFichaSilencioso } from '../../services/firebase-sync';
import { ENERGIAS_PROFICIENCIA, rotuloEnergiaProficiencia, atualizarProficienciaPorEnergia } from '../../core/proficienciaEnergia';

const ROTULO_PROF = ['S/ Prof.', 'Proficiente', 'Expertise (x2)'];
const LETRA_PROF = ['O', 'P', 'E'];
const TITULO_PROF = ['Sem Proficiencia', 'Proficiente', 'Expertise'];
const nivelProf = (n) => Math.max(0, Math.min(2, Number(n) || 0));
const sinal = (n) => (n >= 0 ? `+${n}` : `${n}`);

export function TestesModificadoresGlobais() {
    const ctx = useTestesForm();
    if (!ctx) return <div className="def-box combate-vazio">Modificadores Globais (sem contexto)</div>;

    const { minhaFicha, dadosConfig, setDadosConfig, facesConfig, setFacesConfig, bonusConfig, setBonusConfig, usarModDe, setUsarModDe, acaoGasta, setAcaoGasta, updateFicha, rolarD20Puro } = ctx;

    const definirProfEnergia = (energia, digitado) => {
        updateFicha(f => {
            const nova = atualizarProficienciaPorEnergia(f.proficienciaPorEnergia, energia, digitado);
            if (nova) f.proficienciaPorEnergia = nova; else delete f.proficienciaPorEnergia;
        });
        salvarFichaSilencioso();
    };
    const profBase = minhaFicha.proficienciaBase ?? 2;
    const porEnergia = ENERGIAS_PROFICIENCIA.filter(en => minhaFicha.proficienciaPorEnergia?.[en] !== undefined && minhaFicha.proficienciaPorEnergia?.[en] !== '');

    return (
        <section className="def-box combate-cartao testes-rolagem">
            <div className="combate-cartao-cabeca">
                <h3 className="combate-cartao-titulo">Modificadores Globais</h3>
                <button type="button" className="btn-neon combate-btn-mini" onClick={rolarD20Puro} title="Rola 1d20 puro, sem atributo, proficiência nem bônus">
                    🎲 Rolar d20 Puro
                </button>
            </div>
            {/* 🎲 Como os testes rolam: dados, faces, bônus, de qual modificador e que ação gastam */}
            <div className="testes-rolagem-linha">
                <label className="combate-mini-campo">
                    <span>Qtd. Dados</span>
                    <input className="input-neon combate-input-curto" type="number" min="1" value={dadosConfig} onChange={e => setDadosConfig(e.target.value)} />
                </label>
                <label className="combate-mini-campo">
                    <span>Faces (d)</span>
                    <input className="input-neon combate-input-curto" type="number" min="2" value={facesConfig} onChange={e => setFacesConfig(e.target.value)} />
                </label>
                <label className="combate-mini-campo">
                    <span>Bonus Fixo Extra (+)</span>
                    <input className="input-neon combate-input-curto" type="number" value={bonusConfig} onChange={e => setBonusConfig(e.target.value)} />
                </label>
                <label className="testes-opcao combate-mini-campo">
                    <span>Usar o modificador de</span>
                    <select className="input-neon" value={usarModDe || ''} onChange={e => setUsarModDe(e.target.value)}>
                        <option value="">o próprio teste</option>
                        <optgroup label="Perícias">{SKILLS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</optgroup>
                        <optgroup label="Atributos">{SAVES.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</optgroup>
                    </select>
                </label>
                <label className="testes-opcao combate-mini-campo">
                    <span>O teste gasta</span>
                    <select className="input-neon" value={acaoGasta || ''} onChange={e => setAcaoGasta(e.target.value)}>
                        <option value="">nada</option>
                        {TIPOS_ACAO.map(t => <option key={t} value={t}>{ROTULO_ACAO[t]}</option>)}
                    </select>
                </label>
            </div>
            {/* 🎓 Proficiência: muda pouco, então fica recolhida com o valor no resumo */}
            <details className="testes-prof">
                <summary>🎓 Proficiência: <b>+{profBase}</b>{porEnergia.length > 0 ? ` · por energia: ${porEnergia.map(en => `${rotuloEnergiaProficiencia(en)} +${minhaFicha.proficienciaPorEnergia[en]}`).join(', ')}` : ''}</summary>
                <div className="testes-prof-corpo">
                    <label className="combate-mini-campo">
                        <span>Sua Proficiencia (Base)</span>
                        <input
                            className="input-neon combate-input-curto"
                            type="number"
                            min="0"
                            value={profBase}
                            onChange={e => {
                                updateFicha(f => { f.proficienciaBase = parseInt(e.target.value) || 0; });
                                salvarFichaSilencioso();
                            }}
                        />
                    </label>
                    <div className="prof-energia-campo">
                        <label>Prof. por energia (vazio = base)</label>
                        <div className="prof-energia-grade">
                            {ENERGIAS_PROFICIENCIA.map(en => (
                                <input
                                    key={en}
                                    className="input-neon"
                                    type="number"
                                    min="0"
                                    placeholder={rotuloEnergiaProficiencia(en)}
                                    aria-label={`Proficiência em ${rotuloEnergiaProficiencia(en)} (vazio = base)`}
                                    value={minhaFicha.proficienciaPorEnergia?.[en] ?? ''}
                                    onChange={e => { definirProfEnergia(en, e.target.value); }}
                                />
                            ))}
                        </div>
                    </div>
                </div>
            </details>
        </section>
    );
}

export function TestesSavingThrows() {
    const ctx = useTestesForm();
    if (!ctx) return <div className="def-box combate-vazio">Saving Throws (sem contexto)</div>;

    const { profGlobal, getModificadorDoisDigitos, getProfLevel, toggleProf, executarRolagem } = ctx;

    return (
        <section className="def-box combate-cartao">
            <h3 className="combate-cartao-titulo">Saving Throws (Resistencias)</h3>
            <div className="testes-saves">
                {SAVES.map(save => {
                    const pNivel = nivelProf(getProfLevel(save.id));
                    const totalMod = getModificadorDoisDigitos(save.attr) + (pNivel * profGlobal);
                    return (
                        <div key={save.id} className={`testes-save testes-prof--${pNivel}`} style={save.cor ? { '--save-cor': save.cor } : undefined}>
                            <button type="button" className="testes-save-rolar" onClick={() => executarRolagem(save.id, save.label, save.attr, true)} title={`Rolar ${save.label}`}>
                                <span className="testes-save-nome">{save.label}</span>
                                <span className="testes-save-mod">Mod Total: {sinal(totalMod)}</span>
                            </button>
                            <button type="button" className="testes-save-prof" onClick={() => toggleProf(save.id)} title="Trocar proficiência">
                                {ROTULO_PROF[pNivel]}
                            </button>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

export function TestesHabilidades() {
    const ctx = useTestesForm();
    if (!ctx) return <div className="def-box combate-vazio">Testes de Pericia (sem contexto)</div>;

    const { profGlobal, filtro, setFiltro, getModificadorDoisDigitos, getProfLevel, toggleProf, executarRolagem, skillsFiltradas } = ctx;

    return (
        <section className="def-box combate-cartao">
            <div className="combate-cartao-cabeca">
                <h3 className="combate-cartao-titulo">Testes de Pericia</h3>
                <input className="input-neon testes-busca" type="search" placeholder="Buscar Pericia..." aria-label="Buscar Perícia" value={filtro} onChange={e => setFiltro(e.target.value)} />
            </div>
            <div className="testes-pericias">
                {skillsFiltradas.length > 0 ? skillsFiltradas.map(skill => {
                    const pNivel = nivelProf(getProfLevel(skill.id));
                    const totalMod = getModificadorDoisDigitos(skill.attr) + (pNivel * profGlobal);
                    return (
                        <div key={skill.id} className={`testes-pericia testes-prof--${pNivel}`}>
                            <button type="button" className="testes-pericia-rolar" onClick={() => executarRolagem(skill.id, skill.label, skill.attr, false)}>
                                <span className="testes-pericia-nome">{skill.label}</span>
                                <span className="testes-pericia-mod">{skill.attr.substring(0, 3).toUpperCase()} ({sinal(totalMod)})</span>
                            </button>
                            <button type="button" className="testes-pericia-prof" onClick={() => toggleProf(skill.id)} title={TITULO_PROF[pNivel]} aria-label={`${skill.label}: ${TITULO_PROF[pNivel]} (trocar)`}>
                                {LETRA_PROF[pNivel]}
                            </button>
                        </div>
                    );
                }) : (
                    <p className="combate-nota combate-nota--centro">Nenhuma pericia encontrada.</p>
                )}
            </div>
        </section>
    );
}
