import { useCallback, useMemo } from 'react';
import useStore from '../../stores/useStore';
import { percepcaoDoCego, ocultarNomes } from '../../core/percepcaoCega';
import { nomesEscondidosPara } from '../../core/ilusoes';

const SEP = '\u0001';
const nivelDoEstado = (s) => (s.isMestre ? null : percepcaoDoCego(s.minhaFicha, s.meuNome, s.cenario?.percepcaoCegos?.[s.meuNome]));
const escondidosDoEstado = (s) => (s.isMestre || !s.meuNome ? [] : nomesEscondidosPara(s.cenario?.ilusoes, s.meuNome, s.personagens, s.cenario?.ativa || 'default'));

// 🕶️ O que o MEU personagem percebe (core/percepcaoCega.js): null = enxerga; 0, 1 ou 2 = está cego. O Mestre nunca.
export default function useCegueira() {
    return useStore(nivelDoEstado);
}

// 🌀 Quem uma ilusão escondeu do MEU Mapa (core/ilusoes.js): seus golpes não podem aparecer nos avisos com nome.
export function useNomesEscondidos() {
    const chave = useStore(s => escondidosDoEstado(s).join(SEP));
    return useMemo(() => (chave ? chave.split(SEP) : []), [chave]);
}

// Para avisos montados fora do render (toasts, window.confirm): esconde os nomes dos outros se eu não os distingo
// (cego: "vulto"; escondido por ilusão: "alguém").
export function mascararNomesAgora(texto) {
    const s = (useStore.getState && useStore.getState()) || {};
    let saida = texto;
    const nivel = nivelDoEstado(s);
    if (nivel !== null && nivel < 2) saida = ocultarNomes(saida, Object.keys(s.personagens || {}), s.meuNome);
    const escondidos = escondidosDoEstado(s);
    if (escondidos.length > 0) saida = ocultarNomes(saida, escondidos, s.meuNome, 'alguém');
    return saida;
}

// Nome de outro personagem como ele pode aparecer na minha tela.
export function useNomeNaTela() {
    const cegueira = useCegueira();
    const escondidos = useNomesEscondidos();
    const meuNome = useStore(s => s.meuNome);
    return useCallback((nome) => {
        if (!nome || nome === meuNome) return nome;
        if (cegueira !== null && cegueira < 2) return 'vulto';
        return escondidos.includes(nome) ? 'alguém' : nome;
    }, [cegueira, escondidos, meuNome]);
}
