import React from 'react';
import { ATRIBUTOS_COM_ESCOPO_DANO, ATRIBUTO_DOMINIO_ELEMENTAL, ATRIBUTO_ELEMENTO_NO_CORPO, GRUPOS_ALVO_DANO, GRUPOS_ELEMENTO_DESTINO, normalizarAlvoDoEfeito, pedeElemento } from '../../core/alvoDano';

// 🛡️ "Contra qual dano" uma redução (reducao_dano / reducao_dano_fixa) vale: elemento, categoria inteira, Tipo de Dano... (core/alvoDano.js).
// No converter_elemento é o elemento em que o golpe recebido se transforma; no dominio_elemental, o elemento cujo Domínio sobe;
// no elemento_no_corpo, o elemento em que o portador fica envolto.
// Nos outros atributos não mostra nada. Um valor que sobrou de outro atributo aparece como "Todo dano", que é como ele será gravado.
export default function AlvoDaReducao({ atributo, valor, onChange }) {
    if (!ATRIBUTOS_COM_ESCOPO_DANO.includes(atributo)) return null;
    const soElemento = pedeElemento(atributo);
    const dominio = atributo === ATRIBUTO_DOMINIO_ELEMENTAL;
    const corpo = atributo === ATRIBUTO_ELEMENTO_NO_CORPO;
    const rotulo = corpo ? 'Em qual elemento o personagem fica envolto' : dominio ? 'De qual elemento o Domínio sobe' : soElemento ? 'Em qual elemento o golpe recebido se converte' : 'Contra qual dano a redução vale';
    return (
        <div className="condicao-efeito">
            <label className="condicao-efeito-campo">
                <span>{dominio || corpo ? 'Elemento' : soElemento ? 'Vira' : 'Contra'}</span>
                <select value={normalizarAlvoDoEfeito(atributo, valor) || ''} aria-label={rotulo} onChange={ev => onChange(ev.target.value)}>
                    <option value="">{soElemento ? 'Escolha o elemento' : 'Todo dano'}</option>
                    {(soElemento ? GRUPOS_ELEMENTO_DESTINO : GRUPOS_ALVO_DANO).map(g => (
                        <optgroup key={g.titulo} label={g.titulo}>{g.itens.map(i => <option key={i.id} value={i.id}>{i.rotulo}</option>)}</optgroup>
                    ))}
                </select>
            </label>
        </div>
    );
}
