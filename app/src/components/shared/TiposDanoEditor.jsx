import React, { useCallback } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import TiposDanoSelecao from './TiposDanoSelecao';
import { normalizarTiposDano } from '../../core/tiposDano';

// 🗡️ Os Tipos de Dano de um Poder, Técnica ou arma (core/tiposDano.js). Grava direto no item da ficha em foco.
// colecao: 'poderes' | 'ataquesElementais' | 'inventario'
export default function TiposDanoEditor({ colecao, itemId }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const item = ((ficha && ficha[colecao]) || []).find(i => i && String(i.id) === String(itemId));

    const gravar = useCallback((lista) => {
        updateFicha((f) => {
            const alvo = (f[colecao] || []).find(i => i && String(i.id) === String(itemId));
            if (!alvo) return;
            if (lista.length > 0) alvo.tiposDano = lista; else delete alvo.tiposDano;
        });
        callSave();
    }, [updateFicha, callSave, colecao, itemId]);

    // Arma não tem a escolha: ela é a base do golpe; Habilidade/Técnica com 2+ tipos pode ser "um OU outro" (core/usoHabilidade.js).
    const alternarEscolha = (marcado) => {
        updateFicha((f) => {
            const alvo = (f[colecao] || []).find(i => i && String(i.id) === String(itemId));
            if (!alvo) return;
            if (marcado) alvo.tiposDanoEscolha = true; else delete alvo.tiposDanoEscolha;
        });
        callSave();
    };

    if (!item) return null;
    const podeEscolher = colecao !== 'inventario' && normalizarTiposDano(item.tiposDano).length > 1;
    return (
        <>
            <TiposDanoSelecao valor={item.tiposDano} aoMudar={gravar} />
            {podeEscolher && (
                <label className="tipos-dano-escolha">
                    <input type="checkbox" checked={item.tiposDanoEscolha === true} onChange={e => alternarEscolha(e.target.checked)} />
                    É um tipo OU outro: escolher na hora do golpe
                </label>
            )}
        </>
    );
}
