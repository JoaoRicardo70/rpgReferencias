import React, { useState } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { ALVOS_AURA, ENERGIAS_AURA, RAIO_AURA_MAX, RAIO_AURA_PADRAO, descreverAura, normalizarAura } from '../../core/auraTurno';
import { ROTULO_ENERGIA_BLOQUEADA as ROTULO_ENERGIA } from '../../core/bloqueioDepois';
import { normalizarValorDano } from '../../core/habilidadesPoder';
import EfeitosHabilidadeCampos, { efeitosParaFormulario } from './EfeitosHabilidadeCampos';

const doItem = (p) => {
    const a = normalizarAura(p.auraTurno) || {};
    const d = a.dreno || {};
    return { raio: String(a.raio || RAIO_AURA_PADRAO), alvosAura: a.alvos || 'inimigos', drenoEnergia: d.energia || '', drenoPct: String(d.pct || 10), drenoRoubar: !!d.roubar, ...efeitosParaFormulario(a.efeitos || {}) };
};

// 🌩️ Aura por turno de uma Habilidade ou Forma (core/auraTurno.js), no cartão do Grimório.
export default function AuraTurnoEditor({ poder }) {
    const { updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const [f, setF] = useState(null); // null = fechado
    const [erro, setErro] = useState('');
    // Uso direto nunca fica ligado: não tem aura.
    if (!poder || poder.uso === 'direto') return null;
    const config = normalizarAura(poder.auraTurno);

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
        const { raio, alvosAura, drenoEnergia, drenoPct, drenoRoubar, ...efeitos } = f;
        const aura = normalizarAura({ raio, alvos: alvosAura, dreno: { energia: drenoEnergia, pct: drenoPct, roubar: drenoRoubar }, efeitos });
        if (!aura) { setErro('Escolha o que a aura faz: dano, estados, cura/buffs ou dreno.'); return; }
        gravar(aura);
    };

    return (
        <div className="dominio-simples-editor">
            <button type="button" className="hab-titulo" aria-expanded={!!f} onClick={() => { setErro(''); setF(f ? null : doItem(poder)); }}>
                {f ? '▼' : '▶'} 🌩️ {config || f ? 'Aura por turno' : 'Criar uma aura por turno'}
            </button>
            {!f && config && <div className="uso-direto-selos"><span className="hab-selo">{descreverAura(poder)}</span>{poder.ativa && <span className="hab-selo dominio-simples-selo-ativo">Ativa</span>}</div>}
            {f && (
                <div className="hab-form">
                    <label>Área em volta de você (casas)
                        <input className="input-neon hab-form-curto" type="number" min="1" max={RAIO_AURA_MAX} value={f.raio} onChange={e => mudar('raio', e.target.value)} />
                    </label>
                    <label>Quem é afetado
                        <select className="input-neon" value={f.alvosAura} onChange={e => mudar('alvosAura', e.target.value)}>
                            {ALVOS_AURA.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                        </select>
                    </label>
                    <p className="grimorio-form-dica hab-form-largo">Ligada, a aura acompanha você e age, sem teste de acerto, em quem começar o turno dentro dela. O custo de manter é o custo por turno do formulário (Reescrever).</p>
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
