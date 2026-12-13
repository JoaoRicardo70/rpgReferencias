import React from 'react';
import useStore from '../../stores/useStore';

// ✨ O botão flutuante que abre/fecha a gaveta da Sexta-Feira (em qualquer aba, menos na própria aba Oráculo).
// Fica logo acima do botão do chat (.dock-com), no mesmo canto, sem cobrir um ao outro.
export default function BotaoSextaFeira() {
    const aberta = useStore(s => s.sextaGavetaAberta);
    const setAberta = useStore(s => s.setSextaGavetaAberta);
    return (
        <button
            type="button"
            className={`sexta-gaveta-botao${aberta ? ' aberta' : ''}`}
            aria-expanded={aberta}
            aria-controls="sexta-gaveta"
            aria-label="Sexta-Feira"
            title="Sexta-Feira: tire dúvidas sobre a sua ficha e as regras"
            onClick={() => setAberta(!aberta)}
        >
            ✨<span className="sexta-gaveta-botao-texto">Sexta-Feira</span>
        </button>
    );
}
