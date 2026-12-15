import { useEffect } from 'react';
import useStore from '../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../components/Ficha Def/FichaAlvoContext';
import { temHabilidadesAntigas, migrarHabilidadesDosPoderes } from '../core/migrarHabilidadesDoPoder';

// 🌳 Se a ficha aberta ainda tem Habilidades dentro dos Poderes (vindas de uma cópia, da biblioteca, de um modelo, da
// importação ou de um NPC do Mestre que ainda não foi aberto), elas viram itens da lista (core/migrarHabilidadesDoPoder.js).
// Só quem pode editar a ficha migra: o dono ou o Mestre.
export default function useMigrarHabilidadesDoPoder() {
    const { ficha, updateFicha, souEuMesmo } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const isMestre = useStore(s => s.isMestre);
    const legado = temHabilidadesAntigas(ficha);
    useEffect(() => {
        if (!legado || (!souEuMesmo && !isMestre)) return;
        let migradas = 0;
        updateFicha((f) => { migradas = migrarHabilidadesDosPoderes(f); });
        callSave();
        if (migradas > 0) console.info(`🌳 ${migradas} Habilidade(s) de dentro dos Poderes viraram itens da lista.`);
    }, [legado, souEuMesmo, isMestre, updateFicha, callSave]);
}
