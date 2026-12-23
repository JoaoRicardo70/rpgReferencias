import React from 'react';
import { ATRIBUTOS_COM_ESCOPO_DANO, GRUPOS_ALVO_DANO, normalizarAlvoDano } from '../../core/alvoDano';

// 🛡️ "Contra qual dano" uma redução (reducao_dano / reducao_dano_fixa) vale: elemento, categoria inteira, Tipo de Dano... (core/alvoDano.js).
// Nos outros atributos não mostra nada. Um valor que sobrou de outro atributo aparece como "Todo dano", que é como ele será gravado.
export default function AlvoDaReducao({ atributo, valor, onChange }) {
    if (!ATRIBUTOS_COM_ESCOPO_DANO.includes(atributo)) return null;
    return (
        <div className="condicao-efeito">
            <label className="condicao-efeito-campo">
                <span>Contra</span>
                <select value={normalizarAlvoDano(valor) || ''} aria-label="Contra qual dano a redução vale" onChange={ev => onChange(ev.target.value)}>
                    <option value="">Todo dano</option>
                    {GRUPOS_ALVO_DANO.map(g => (
                        <optgroup key={g.titulo} label={g.titulo}>{g.itens.map(i => <option key={i.id} value={i.id}>{i.rotulo}</option>)}</optgroup>
                    ))}
                </select>
            </label>
        </div>
    );
}
