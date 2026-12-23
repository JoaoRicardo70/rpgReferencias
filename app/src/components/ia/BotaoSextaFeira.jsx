import React, { useSyncExternalStore } from 'react';
import useStore from '../../stores/useStore';
import { lerChamada, assinarChamada, desligarChamada } from '../../services/chamadaSexta';
import { statusDaChamada } from '../../core/chamadaSexta';

// ✨ O botão flutuante que abre/fecha a gaveta da Sexta-Feira (em qualquer aba, menos na própria aba Oráculo).
// Fica logo acima do botão do chat (.dock-com), no mesmo canto, sem cobrir um ao outro.
// 📞 Em chamada com a gaveta fechada, aparece em cima dele o indicador da chamada (como no Discord), com desligar.
export default function BotaoSextaFeira() {
    const aberta = useStore(s => s.sextaGavetaAberta);
    const setAberta = useStore(s => s.setSextaGavetaAberta);
    const chamada = useSyncExternalStore(assinarChamada, lerChamada, lerChamada);
    // 📨 Recados esperando (core/recadosSexta.js): entram no chat quando a gaveta abre.
    const recados = useStore(s => s.sextaRecados.length);
    return (
        <>
            {chamada.emChamada && !aberta && (
                <div className={`sexta-chamada-flutuante${chamada.falando ? ' falando' : ''}`} role="status">
                    <button type="button" className="sexta-chamada-flutuante-status" onClick={() => setAberta(true)} title="Abrir a conversa com a Sexta-Feira">
                        {chamada.semChat ? '📞 Em chamada — toque para continuar' : statusDaChamada(chamada)}
                    </button>
                    <button type="button" className="sexta-chamada-flutuante-desligar" onClick={() => desligarChamada()}
                        aria-label="Desligar a chamada com a Sexta-Feira" title="Desligar a chamada">📵</button>
                </div>
            )}
            <button
                type="button"
                className={`sexta-gaveta-botao${aberta ? ' aberta' : ''}${chamada.emChamada ? ' em-chamada' : ''}`}
                aria-expanded={aberta}
                aria-controls="sexta-gaveta"
                aria-label={recados ? `Sexta-Feira: ${recados} recado(s) novo(s)` : 'Sexta-Feira'}
                title="Sexta-Feira: tire dúvidas sobre a sua ficha e as regras"
                onClick={() => setAberta(!aberta)}
            >
                ✨<span className="sexta-gaveta-botao-texto">Sexta-Feira</span>
                {recados > 0 && <span className="sexta-gaveta-recados" aria-hidden="true">{recados}</span>}
            </button>
        </>
    );
}
