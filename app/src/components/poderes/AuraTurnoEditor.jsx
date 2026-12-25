import React, { useState } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import BotaoDetonar from './BotaoDetonar';
import { getRodada } from '../../core/combateEstado';
import { ACOES_DETONAR, ALVOS_AURA, ENERGIAS_AURA, RAIO_AURA_MAX, RAIO_AURA_PADRAO, descreverAura, normalizarAura, rodadasRestantes } from '../../core/auraTurno';
import { ROTULO_ENERGIA_BLOQUEADA as ROTULO_ENERGIA } from '../../core/bloqueioDepois';
import { normalizarValorDano } from '../../core/habilidadesPoder';
import EfeitosHabilidadeCampos, { efeitosParaFormulario } from './EfeitosHabilidadeCampos';

const doItem = (p) => {
    const a = normalizarAura(p.auraTurno) || {};
    const d = a.dreno || {};
    const age = a.age === 'detonar' ? 'detonar' : (a.aoAbrir ? 'abrir' : 'turno');
    return { fixa: !!a.fixa, onde: a.onde || 'eu', turnosArea: a.turnos || '', ageQuando: age, acaoDetonar: a.acaoDetonar || '', raio: String(a.raio || RAIO_AURA_PADRAO), alvosAura: a.alvos || 'inimigos', drenoEnergia: d.energia || '', drenoPct: String(d.pct || 10), drenoRoubar: !!d.roubar, ...efeitosParaFormulario(a.efeitos || {}) };
};

// 🌩️ Aura por turno de uma Habilidade ou Forma (core/auraTurno.js), no cartão do Grimório.
export default function AuraTurnoEditor({ poder }) {
    const { updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const [f, setF] = useState(null); // null = fechado
    const [erro, setErro] = useState('');
    const rodada = useStore(s => getRodada(s.cenario, (s.cenario && s.cenario.ativa) || 'default'));
    // Uso direto nunca fica ligado: não tem aura.
    if (!poder || poder.uso === 'direto') return null;
    const config = normalizarAura(poder.auraTurno);
    const noChao = poder.ativa && config && config.fixa ? poder.auraNoChao : null;
    const faltam = rodadasRestantes(noChao, rodada);
    const seloAtivo = noChao ? `Aberta${faltam !== null ? `: faltam ${faltam} rodada(s)` : ''}` : (config && config.fixa ? 'Esperando o seu personagem no Mapa' : 'Ativa');

    const mudar = (campo, valor) => setF(a => ({ ...a, [campo]: valor }));
    const gravar = (valor) => {
        updateFicha((fi) => {
            const p = (fi.poderes || []).find(x => x && String(x.id) === String(poder.id));
            if (!p) return;
            if (valor) p.auraTurno = valor; else delete p.auraTurno;
        });
        callSave();
        setF(null);
    };
    const salvar = () => {
        if (String(f.dano.valor).trim() && !normalizarValorDano(f.dano.valor)) { setErro('Dano inválido: use um número (300) ou dados (7d10+20).'); return; }
        const { raio, alvosAura, drenoEnergia, drenoPct, drenoRoubar, fixa, onde, turnosArea, ageQuando, acaoDetonar, ...efeitos } = f;
        if (fixa && String(turnosArea).trim() && !normalizarValorDano(turnosArea)) { setErro('Duração inválida: use um número (3) ou dados (1d4+1), ou deixe em branco.'); return; }
        const aura = normalizarAura({ ...(fixa ? { fixa: true, onde, turnos: turnosArea, age: ageQuando === 'detonar' ? 'detonar' : '', aoAbrir: ageQuando === 'abrir', acaoDetonar } : {}), raio, alvos: alvosAura, dreno: { energia: drenoEnergia, pct: drenoPct, roubar: drenoRoubar }, efeitos });
        if (!aura) { setErro('Escolha o que a aura faz: dano, estados, cura/buffs ou dreno.'); return; }
        gravar(aura);
    };

    return (
        <div className="dominio-simples-editor">
            <button type="button" className="hab-titulo" aria-expanded={!!f} onClick={() => { setErro(''); setF(f ? null : doItem(poder)); }}>
                {f ? '▼' : '▶'} 🌩️ {config || f ? 'Aura por turno' : 'Criar uma aura por turno'}
            </button>
            {!f && config && <div className="uso-direto-selos"><span className="hab-selo">{descreverAura(poder)}</span>{poder.ativa && <span className="hab-selo dominio-simples-selo-ativo">{seloAtivo}</span>}<BotaoDetonar poder={poder} /></div>}
            {f && (
                <div className="hab-form">
                    <label className="hab-form-largo"><input type="checkbox" checked={f.fixa} onChange={e => mudar('fixa', e.target.checked)} /> Fica parada no lugar onde foi aberta (não acompanha você)</label>
                    <label>{f.fixa ? 'Tamanho da área (casas em volta do centro)' : 'Área em volta de você (casas)'}
                        <input className="input-neon hab-form-curto" type="number" min="1" max={RAIO_AURA_MAX} value={f.raio} onChange={e => mudar('raio', e.target.value)} />
                    </label>
                    <label>Quem é afetado
                        <select className="input-neon" value={f.alvosAura} onChange={e => mudar('alvosAura', e.target.value)}>
                            {ALVOS_AURA.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                        </select>
                    </label>
                    {f.fixa && (
                        <>
                            <label>Onde abre
                                <select className="input-neon" value={f.onde} onChange={e => mudar('onde', e.target.value)}>
                                    <option value="eu">Onde eu estou</option>
                                    <option value="alvo">Onde está o alvo escolhido no Mapa</option>
                                </select>
                            </label>
                            <label>Dura quantas rodadas
                                <input className="input-neon hab-form-curto" placeholder="até desligar" value={f.turnosArea} onChange={e => mudar('turnosArea', e.target.value)} />
                            </label>
                            <label>Quando age
                                <select className="input-neon" value={f.ageQuando} onChange={e => mudar('ageQuando', e.target.value)}>
                                    <option value="turno">Em quem começa o turno dentro</option>
                                    <option value="abrir">Ao abrir e em quem começa o turno dentro</option>
                                    <option value="detonar">Só quando eu detonar (uma vez)</option>
                                </select>
                            </label>
                            {f.ageQuando === 'detonar' && (
                                <label>Detonar gasta
                                    <select className="input-neon" value={f.acaoDetonar} onChange={e => mudar('acaoDetonar', e.target.value)}>
                                        {ACOES_DETONAR.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                                    </select>
                                </label>
                            )}
                            <p className="grimorio-form-dica hab-form-largo">Sem alvo escolhido, ela abre onde você está. Sem nenhum efeito preenchido, só marca o lugar no Mapa 3D (campo molhado, objeto largado no chão).</p>
                        </>
                    )}
                    {!f.fixa && <p className="grimorio-form-dica hab-form-largo">Ligada, a aura acompanha você e age, sem teste de acerto, em quem começar o turno dentro dela. O custo de manter é o custo por turno do formulário (Reescrever).</p>}
                    <label>Drena energia
                        <select className="input-neon" value={f.drenoEnergia} onChange={e => mudar('drenoEnergia', e.target.value)}>
                            <option value="">Não drena</option>
                            {ENERGIAS_AURA.map(e => <option key={e} value={e}>{ROTULO_ENERGIA[e]}</option>)}
                        </select>
                    </label>
                    {f.drenoEnergia && (
                        <>
                            <label>% do máximo do alvo
                                <input className="input-neon hab-form-curto" type="number" min="1" max="100" value={f.drenoPct} onChange={e => mudar('drenoPct', e.target.value)} />
                            </label>
                            <label className="hab-form-largo"><input type="checkbox" checked={f.drenoRoubar} onChange={e => mudar('drenoRoubar', e.target.checked)} /> A energia tirada vem para mim</label>
                        </>
                    )}
                    <EfeitosHabilidadeCampos f={f} mudar={mudar} soEmQuemRecebe />
                    {erro && <p className="hab-aviso hab-form-largo" role="alert">{erro}</p>}
                    <div className="hab-form-largo hab-acoes">
                        <button type="button" className="btn-neon btn-green" onClick={salvar}>Salvar aura</button>
                        {config && <button type="button" className="btn-neon btn-red" onClick={() => gravar(null)}>Remover aura</button>}
                        <button type="button" className="btn-neon" onClick={() => setF(null)}>Cancelar</button>
                    </div>
                </div>
            )}
        </div>
    );
}
