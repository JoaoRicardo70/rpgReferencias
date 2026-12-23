import { useCallback, useMemo } from 'react';
import useStore from '../../stores/useStore';
import { aplicarVisaoEnganada, ehNomeFantasma } from '../../core/ilusoes';
import { ocultoPara } from '../../core/invocacao';
import { idAlvoPersonagem } from '../../core/alvoCombate';
import useCegueira from './useCegueira';

// 👁️ `visivel(nome, ficha)`: esta pessoa pode aparecer numa lista para mim? O jogador não vê quem o Mestre ocultou no Mapa nem quem uma
// ilusão escondeu dele; Cego sem distinguir quem é quem, só o vulto que ele mirou. O Mestre vê todos.
export default function useVisiveisNoMapa() {
    const personagens = useStore(s => s.personagens);
    const cenario = useStore(s => s.cenario);
    const isMestre = useStore(s => s.isMestre);
    const meuNome = useStore(s => s.meuNome);
    const alvoSelecionado = useStore(s => s.alvoSelecionado);
    const cegueira = useCegueira();
    const naTela = useMemo(() => aplicarVisaoEnganada(personagens || {}, { ilusoes: cenario?.ilusoes, meuNome, cenaId: cenario?.ativa || 'default', personagens, isMestre }) || {}, [personagens, cenario?.ilusoes, cenario?.ativa, meuNome, isMestre]);
    return useCallback((nome, ficha) => {
        if (nome === meuNome) return true;
        if (ehNomeFantasma(nome) || !naTela[nome] || ocultoPara({ nome, ficha, tokensOcultos: cenario?.tokensOcultos, isMestre, meuNome })) return false;
        return cegueira === null || cegueira >= 2 || (cegueira === 1 && alvoSelecionado === idAlvoPersonagem(nome));
    }, [naTela, cenario?.tokensOcultos, isMestre, meuNome, cegueira, alvoSelecionado]);
}
