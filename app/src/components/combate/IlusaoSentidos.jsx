import React, { useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import { mensagensDoAlvo, rotuloSentido } from '../../core/ilusoes';

// 🌀 O que o alvo enganado "vê, ouve ou sente" (mensagens do Mestre, core/ilusoes.js). Parece uma narração comum: nada diz que é falso.
export default function IlusaoSentidos() {
    const meuNome = useStore(s => s.meuNome);
    const isMestre = useStore(s => s.isMestre);
    const ilusoes = useStore(s => s.cenario && s.cenario.ilusoes);
    const personagens = useStore(s => s.personagens);
    const [dispensadas, setDispensadas] = useState({});
    const mensagens = useMemo(() => (isMestre || !meuNome ? [] : mensagensDoAlvo(ilusoes, meuNome, personagens)), [ilusoes, personagens, meuNome, isMestre]);
    const visiveis = mensagens.filter(m => !dispensadas[m.id]).slice(-3);
    if (visiveis.length === 0) return null;
    return (
        <div className="ilusao-sentidos" role="status" aria-live="polite">
            {visiveis.map(m => (
                <div key={m.id} className="ilusao-sentido">
                    <span>{rotuloSentido(m.sentido)}: {m.texto}</span>
                    <button type="button" className="ilusao-sentido-fechar" aria-label="Dispensar" onClick={() => setDispensadas(d => ({ ...d, [m.id]: true }))}>✖</button>
                </div>
            ))}
        </div>
    );
}
