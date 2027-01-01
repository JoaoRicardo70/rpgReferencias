import React from 'react';
import useStore from '../../stores/useStore';
import { useAvisosSexta, useTabuleiroNaTela } from '../../hooks/useAvisosSexta';
import AvisosSextaLista from './AvisosSextaLista';

// 💬 Os avisos da Sexta-Feira fora do tabuleiro 3D: um balão que sai do botão dela, em qualquer aba. Com a conversa aberta, fica ao lado.
// Não bloqueia nada (sem foco, sem teclas) e some sozinho. Com o 3D na tela, quem mostra é components/mapa/AvisosSexta3D.jsx.
export default function AvisosSextaBalao() {
    const no3D = useTabuleiroNaTela();
    const conversaAberta = useStore(s => s.sextaGavetaAberta);
    const { avisos, persona, falados, tirar, perguntar, alternarVoz } = useAvisosSexta({ ativo: !no3D });
    return (
        <div className={`sexta-balao${conversaAberta ? ' com-conversa' : ''}${persona === 'bb' ? ' persona-bb' : ''}`}>
            <AvisosSextaLista avisos={avisos} persona={persona} tirar={tirar} perguntar={perguntar} />
            {avisos.length > 0 && (
                <button type="button" className={`avisos-sexta3d-voz${falados ? ' ativo' : ''}`} aria-pressed={falados} onClick={alternarVoz}
                    aria-label="Falar os avisos" title={falados ? 'Ela fala os avisos. Clique para só mostrar.' : 'Clique para ela também falar os avisos (só neste aparelho).'}>
                    {falados ? '🔊' : '🔈'}
                </button>
            )}
        </div>
    );
}
