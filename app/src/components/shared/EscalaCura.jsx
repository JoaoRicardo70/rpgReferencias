import React from 'react';
import { useFichaAtiva } from '../Ficha Def/FichaAlvoContext';
import { listaDeContadores } from '../../core/contadores';

// 🔢 A cura cresce com um contador da ficha de quem usa: +N% por ponto (core/suporte.js > cura.escala). Sem contador na ficha não aparece.
export default function EscalaCura({ escala, onChange }) {
    const { ficha } = useFichaAtiva();
    const contadores = listaDeContadores(ficha);
    const id = (escala && escala.contadorId) || '';
    if (contadores.length === 0 && !id) return null;
    return (
        <div className="estados-golpe-linha">
            <label className="estados-golpe-check">A cura cresce com
                <select className="input-neon" aria-label="Contador que aumenta a cura" value={id}
                    onChange={e => onChange(e.target.value ? { contadorId: e.target.value, perc: (escala && escala.perc) || 100 } : null)}>
                    <option value="">nenhum contador</option>
                    {contadores.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}
                    {id && !contadores.some(c => String(c.id) === id) && <option value={id}>(contador que não existe mais)</option>}
                </select></label>
            {id && <label className="estados-golpe-check" title="100% por ponto: com 1 ponto a cura dobra, com 2 triplica.">
                + <input className="input-neon estados-golpe-num" type="number" min="1" aria-label="Quanto a cura cresce por ponto do contador (%)" value={escala.perc}
                    onChange={e => onChange({ contadorId: id, perc: e.target.value === '' ? '' : Math.max(0, parseFloat(e.target.value) || 0) })} />% por ponto</label>}
        </div>
    );
}
