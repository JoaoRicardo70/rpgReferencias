import React, { useMemo } from 'react';
import useStore from '../../stores/useStore';
import { avisosDoAlvo, normalizarMapaIlusoes } from '../../core/ilusoes';

// 🌀 Aviso para quem PERCEBEU que está sob uma ilusão (core/ilusoes.js). Quem ainda está enganado não vê nada; o aviso nunca diz o que é falso.
export default function IlusaoAviso() {
    const meuNome = useStore(s => s.meuNome);
    const isMestre = useStore(s => s.isMestre);
    const ilusoes = useStore(s => s.cenario && s.cenario.ilusoes);
    const personagens = useStore(s => s.personagens);
    const avisos = useMemo(() => (isMestre || !meuNome ? [] : avisosDoAlvo(normalizarMapaIlusoes(ilusoes), meuNome, personagens)), [ilusoes, personagens, meuNome, isMestre]);
    if (avisos.length === 0) return null;
    return (
        <div className="ilusao-aviso" role="status" aria-live="polite">
            🌀 Algo está errado com os seus sentidos{avisos.length > 1 ? ` (${avisos.length} ilusões)` : ''}. Você não sabe o que é real. Para se livrar, gaste uma Ação e Energia, receba ajuda de um aliado ou sinta dor — fale com o Mestre.
        </div>
    );
}
