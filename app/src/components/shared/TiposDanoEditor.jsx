import React, { useCallback } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import TiposDanoSelecao from './TiposDanoSelecao';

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

    if (!item) return null;
    return <TiposDanoSelecao valor={item.tiposDano} aoMudar={gravar} />;
}
