import { useCallback } from 'react';
import useStore from '../../stores/useStore';
import { percepcaoDoCego, ocultarNomes } from '../../core/percepcaoCega';

// 🕶️ O que o MEU personagem percebe (core/percepcaoCega.js): null = enxerga; 0, 1 ou 2 = está cego. O Mestre nunca.
const nivelDoEstado = (s) => (s.isMestre ? null : percepcaoDoCego(s.minhaFicha, s.meuNome, s.cenario?.percepcaoCegos?.[s.meuNome]));

export default function useCegueira() {
    return useStore(nivelDoEstado);
}

// Para avisos montados fora do render (toasts, window.confirm): esconde os nomes dos outros se eu não os distingo.
export function mascararNomesAgora(texto) {
    const s = (useStore.getState && useStore.getState()) || {};
    const nivel = nivelDoEstado(s);
    if (nivel === null || nivel >= 2) return texto;
    return ocultarNomes(texto, Object.keys(s.personagens || {}), s.meuNome);
}

// Nome de outro personagem como ele pode aparecer na minha tela: sem distinguir quem é quem, vira "vulto".
export function useNomeNaTela() {
    const cegueira = useCegueira();
    const meuNome = useStore(s => s.meuNome);
    return useCallback((nome) => (cegueira !== null && cegueira < 2 && nome && nome !== meuNome ? 'vulto' : nome), [cegueira, meuNome]);
}
