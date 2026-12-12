import React, { useState } from 'react';
import EditorBuffs from '../combos/EditorBuffs';
import TiposDanoSelecao from '../shared/TiposDanoSelecao';
import { ListaAplicaEstados } from '../shared/EstadosGolpeEditor';
import { DURACOES_SUPORTE, TIPOS_ESCUDO_SUPORTE, LIMITES_SUPORTE } from '../../core/suporte';
import { ALVOS_HABILIDADE, LIMITE_ALVOS_HABILIDADE } from '../../core/habilidadesPoder';
import ArremessoTecnicaCampos from '../shared/ArremessoTecnicaCampos';

const CURA_VAZIA = { dadosQtd: 0, dadosFaces: 8, fixo: 0, percVida: 0 };
const ESCUDO_VAZIO = { valor: 0, percVida: 0, tipo: 'escudo' };

// Os campos de efeitos automáticos de uma Habilidade no formato do formulário.
export function efeitosParaFormulario(h) {
    const s = h.suporte || {};
    return {
        alvo: h.alvo || 'um', maxAlvos: h.maxAlvos || 3, suporteEmMim: !!h.suporteEmMim, empurrao: h.empurrao || '', arremesso: h.arremesso || null,
        dano: { valor: '', elemento: '', tiposDano: [], verdadeiro: false, ...(h.dano || {}) },
        estados: h.estados || [],
        suporte: { cura: { ...CURA_VAZIA, ...(s.cura || {}) }, escudo: { ...ESCUDO_VAZIO, ...(s.escudo || {}) }, buffs: s.buffs || [], duracaoModo: s.duracaoModo || 'turnos', duracao: s.duracao || 3 },
    };
}

// ⚙️ Editor dos efeitos automáticos (dentro do formulário da Habilidade).
export default function EfeitosHabilidadeCampos({ f, mudar }) {
    const s = f.suporte;
    const configurado = !!(String(f.dano.valor).trim() || f.empurrao || f.estados.length || s.buffs.length || s.cura.dadosQtd || s.cura.fixo || s.cura.percVida || s.escudo.valor || s.escudo.percVida);
    const [aberto, setAberto] = useState(configurado);
    const dano = (patch) => mudar('dano', { ...f.dano, ...patch });
    const suporte = (patch) => mudar('suporte', { ...s, ...patch });
    const cura = (patch) => suporte({ cura: { ...s.cura, ...patch } });
    const escudo = (patch) => suporte({ escudo: { ...s.escudo, ...patch } });
    const numero = (rotulo, valor, onChange) => (
        <input className="input-neon hab-form-curto" type="number" min="0" aria-label={rotulo} value={valor} onChange={e => onChange(parseFloat(e.target.value) || 0)} />
    );

    return (
        <div className="hab-form-largo hab-efeitos">
            <button type="button" className="hab-efeitos-titulo" aria-expanded={aberto} onClick={() => setAberto(a => !a)}>{aberto ? '▼' : '▶'} ⚙️ Efeitos automáticos (dano, empurrão, estados, cura, escudo, bônus){configurado ? ' ✔' : ''}</button>
            {aberto && (
                <div className="hab-efeitos-corpo">
                    <div className="hab-efeitos-linha">
                        <label>Quem recebe
                            <select className="input-neon" value={f.alvo} onChange={e => mudar('alvo', e.target.value)}>
                                {ALVOS_HABILIDADE.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                            </select>
                        </label>
                        {f.alvo === 'varios' && <label>até {numero('Máximo de alvos', f.maxAlvos, v => mudar('maxAlvos', Math.min(LIMITE_ALVOS_HABILIDADE, v)))}</label>}
                    </div>
                    <div className="hab-efeitos-linha">
                        <label>💥 Dano
                            <input className="input-neon" aria-label="Dano da Habilidade" placeholder="4d10+20 ou 300" value={f.dano.valor} onChange={e => dano({ valor: e.target.value })} />
                        </label>
                        <input className="input-neon" aria-label="Elemento do dano" placeholder="Elemento (opcional)" maxLength={30} value={f.dano.elemento} onChange={e => dano({ elemento: e.target.value })} />
                        <label><input type="checkbox" checked={!!f.dano.verdadeiro} onChange={e => dano({ verdadeiro: e.target.checked })} /> Dano Verdadeiro</label>
                    </div>
                    <div className="hab-efeitos-linha">
                        <label title="Quantas casas o alvo é empurrado (ou puxado).">👊 Empurra / Puxa
                            <input className="input-neon hab-form-curto" type="number" min="0" max="30" aria-label="Empurrão em casas" placeholder="0" value={f.empurrao} onChange={e => mudar('empurrao', e.target.value)} /> casa(s)
                        </label>
                    </div>
                    {Number(f.empurrao) > 0 && <ArremessoTecnicaCampos valor={f.arremesso} aoMudar={v => mudar('arremesso', v)} />}
                    {String(f.dano.valor).trim() !== '' && <TiposDanoSelecao valor={f.dano.tiposDano} aoMudar={tiposDano => dano({ tiposDano })} />}
                    <div>
                        <span className="hab-alvos-rotulo">🩸 Estados no alvo</span>
                        <ListaAplicaEstados semCritico lista={f.estados} onChange={estados => mudar('estados', estados)} />
                    </div>
                    <div className="hab-efeitos-linha">
                        <label>❤️ Cura {numero('Quantidade de dados da cura', s.cura.dadosQtd, v => cura({ dadosQtd: v }))}d{numero('Faces dos dados da cura', s.cura.dadosFaces, v => cura({ dadosFaces: v }))}</label>
                        <label>+ {numero('Cura fixa', s.cura.fixo, v => cura({ fixo: v }))}</label>
                        <label>+ {numero('Cura em % da Vida', s.cura.percVida, v => cura({ percVida: v }))}% da Vida</label>
                    </div>
                    <div className="hab-efeitos-linha">
                        <label>🛡️ Escudo {numero('Escudo fixo', s.escudo.valor, v => escudo({ valor: v }))}</label>
                        <label>+ {numero('Escudo em % da Vida', s.escudo.percVida, v => escudo({ percVida: v }))}% da Vida</label>
                        <select className="input-neon" aria-label="Tipo do escudo" value={s.escudo.tipo} onChange={e => escudo({ tipo: e.target.value })}>
                            {TIPOS_ESCUDO_SUPORTE.map(t => <option key={t} value={t}>{t === 'vidaTemporaria' ? 'Vida temporária' : 'Escudo'}</option>)}
                        </select>
                    </div>
                    <EditorBuffs buffs={s.buffs} onChange={buffs => suporte({ buffs })} rotulo="Bônus (valor negativo = penalidade)" />
                    <div className="hab-efeitos-linha">
                        <label>Duração do bônus
                            <select className="input-neon" value={s.duracaoModo} onChange={e => suporte({ duracaoModo: e.target.value })}>
                                {DURACOES_SUPORTE.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
                            </select>
                        </label>
                        {s.duracaoModo === 'turnos' && <label>por {numero('Duração em turnos', s.duracao, v => suporte({ duracao: Math.min(LIMITES_SUPORTE.duracaoMax, v) }))} turno(s)</label>}
                        <label><input type="checkbox" checked={!!f.suporteEmMim} onChange={e => mudar('suporteEmMim', e.target.checked)} /> Cura, escudo e bônus vão em mim</label>
                    </div>
                </div>
            )}
        </div>
    );
}
