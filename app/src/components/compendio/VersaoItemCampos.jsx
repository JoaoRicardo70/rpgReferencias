import React, { useCallback } from 'react';
import useStore from '../../stores/useStore';
import EditorBuffs from '../combos/EditorBuffs';
import { tiposArmaDaMesa } from '../../core/requisitosHabilidade';
import { dadoPadrao, textoDadoPadrao } from '../../core/danoRaridade';

// ⚙️ Os números de um item (uma raridade dele): usado no editor do Catálogo e na peça que o Mestre aprova na Forja.
// `versao` é um item de inventário; `onChange(parte)` recebe só o que mudou.
const ENERGIAS = [['mana', 'Mana'], ['aura', 'Aura'], ['chakra', 'Chakra'], ['corpo', 'Corpo']];
const SUPORTE_VAZIO = { modo: 'uso', buffs: [], duracaoModo: 'turnos', duracao: 3, acao: 'padrao', alvos: 'si', maxAlvos: 1 };

function Numero({ rotulo, valor, onChange, max = 1000, min = 0, passo = 'any' }) {
    return (
        <label className="itens-campo">{rotulo}
            <input className="input-neon" type="number" min={min} max={max} step={passo} value={valor ?? ''} onChange={e => onChange(e.target.value)} />
        </label>
    );
}

export default function VersaoItemCampos({ tipo, raridade, versao, onChange }) {
    const cenario = useStore(s => s.cenario);
    const v = versao || {};
    const suporte = { ...SUPORTE_VAZIO, ...(v.suporte || {}) };
    const mudarSuporte = useCallback((parte) => onChange({ suporte: { ...SUPORTE_VAZIO, ...(v.suporte || {}), ...parte } }), [onChange, v.suporte]);

    if (tipo === 'mundano') return <p className="registro-explica">Este tipo de item não tem números: a descrição conta o que ele faz.</p>;

    if (tipo === 'consumivel') {
        const restaura = suporte.restaura || { perc: 0, energias: ENERGIAS.map(([k]) => k) };
        const escudo = suporte.escudo || { percVida: 0, tipo: 'escudo' };
        const mudarEnergia = parte => mudarSuporte({ restaura: { dadosQtd: 0, dadosFaces: 8, fixo: 0, ...restaura, ...parte } });
        return (
            <div className="itens-versao">
                <div className="itens-linha">
                    <Numero rotulo="Cura (% da Vida)" valor={suporte.cura ? suporte.cura.percVida : ''} onChange={x => mudarSuporte({ cura: { dadosQtd: 0, dadosFaces: 8, fixo: 0, ...(suporte.cura || {}), percVida: x } })} />
                    <Numero rotulo="Energia (% do máximo)" max={100} valor={suporte.restaura ? restaura.perc : ''} onChange={x => mudarEnergia({ perc: x })} />
                    <Numero rotulo="Proteção (% da Vida)" valor={suporte.escudo ? escudo.percVida : ''} onChange={x => mudarSuporte({ escudo: { valor: 0, ...escudo, percVida: x } })} />
                    <label className="itens-campo">A proteção é
                        <select className="input-neon" value={escudo.tipo} onChange={e => mudarSuporte({ escudo: { valor: 0, ...escudo, tipo: e.target.value } })}>
                            <option value="escudo">Escudo</option><option value="vidaTemporaria">Vida temporária</option>
                        </select>
                    </label>
                </div>
                <div className="registro-chips" role="group" aria-label="Energias que devolve">
                    {ENERGIAS.map(([k, rotulo]) => {
                        const ligada = (restaura.energias || []).includes(k);
                        return <button key={k} type="button" aria-pressed={ligada} className={`registro-chip${ligada ? ' ativo' : ''}`} onClick={() => mudarEnergia({ energias: ligada ? restaura.energias.filter(e => e !== k) : [...(restaura.energias || []), k] })}>{rotulo}</button>;
                    })}
                </div>
                <EditorBuffs buffs={suporte.buffs || []} onChange={buffs => mudarSuporte({ buffs })} rotulo="Bônus por alguns turnos" />
                <div className="itens-linha">
                    <Numero rotulo="Turnos do bônus" min={1} max={20} passo={1} valor={suporte.duracao} onChange={x => mudarSuporte({ duracao: x })} />
                    <label className="itens-campo">Quem recebe
                        <select className="input-neon" value={suporte.alvos} onChange={e => mudarSuporte({ alvos: e.target.value })}>
                            <option value="si">Só quem usa</option><option value="aliados">Aliados</option><option value="ambos">Quem usa e aliados</option>
                        </select>
                    </label>
                    {suporte.alvos !== 'si' && <Numero rotulo="Até quantos aliados" min={1} max={10} passo={1} valor={suporte.maxAlvos} onChange={x => mudarSuporte({ maxAlvos: x })} />}
                </div>
            </div>
        );
    }

    const padrao = dadoPadrao(raridade);
    const noPadrao = Number(v.dadosQtd) === padrao.qtd && Number(v.dadosFaces) === padrao.faces;
    return (
        <div className="itens-versao">
            {tipo === 'arma' && (
                <div className="itens-linha">
                    <label className="itens-campo">Tipo de arma
                        <select className="input-neon" value={v.armaTipo || 'espada'} onChange={e => onChange({ armaTipo: e.target.value })}>
                            {tiposArmaDaMesa(cenario, v.armaTipo).map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
                        </select>
                    </label>
                    <Numero rotulo="Dados de dano" min={1} passo={1} valor={v.dadosQtd} onChange={x => onChange({ dadosQtd: x })} />
                    <Numero rotulo="Faces" min={1} passo={1} valor={v.dadosFaces} onChange={x => onChange({ dadosFaces: x })} />
                    <Numero rotulo="Alcance (quadrados)" min={0.5} passo={0.5} valor={v.alcance} onChange={x => onChange({ alcance: x })} />
                    {!noPadrao && <button type="button" className="registro-botao" onClick={() => onChange({ dadosQtd: padrao.qtd, dadosFaces: padrao.faces })}>Usar o padrão ({textoDadoPadrao(raridade)})</button>}
                </div>
            )}
            <EditorBuffs buffs={v.efeitosPassivos || []} onChange={efeitosPassivos => onChange({ efeitosPassivos })} rotulo="Bônus com o item equipado" comPoderDireto />
        </div>
    );
}
