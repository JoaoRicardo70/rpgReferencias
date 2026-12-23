import React, { useCallback } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { MARCAS, normalizarMarcas } from '../../core/marcas';

// 🔏 As marcas de um Poder, Técnica ou item (core/marcas.js), como Selo (Fuuinjutsu): o golpe que usa este item leva a marca
// e atinge quem só pode ser ferido por ela. Grava direto no item da ficha em foco.
// colecao: 'poderes' | 'ataquesElementais' | 'inventario'
export default function MarcasEditor({ colecao, itemId }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const item = ((ficha && ficha[colecao]) || []).find(i => i && String(i.id) === String(itemId));
    const alternar = useCallback((id, marcado) => {
        updateFicha((f) => {
            const alvo = (f[colecao] || []).find(i => i && String(i.id) === String(itemId));
            if (!alvo) return;
            const atuais = normalizarMarcas(alvo.marcas);
            const novas = marcado ? normalizarMarcas([...atuais, id]) : atuais.filter(m => m !== id);
            if (novas.length) alvo.marcas = novas; else delete alvo.marcas;
        });
        callSave();
    }, [updateFicha, callSave, colecao, itemId]);
    if (!item) return null;
    const marcas = normalizarMarcas(item.marcas);
    return (
        <div className="marcas-editor" role="group" aria-label="Marcas da técnica">
            <span className="marcas-editor-rotulo">Marcas:</span>
            {MARCAS.map(m => (
                <label key={m.id} className="tipos-dano-escolha" title={m.desc}>
                    <input type="checkbox" checked={marcas.includes(m.id)} onChange={e => alternar(m.id, e.target.checked)} />
                    {m.icone} {m.rotulo}
                </label>
            ))}
        </div>
    );
}
