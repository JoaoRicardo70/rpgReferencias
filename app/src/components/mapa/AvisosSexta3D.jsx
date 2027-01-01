import React from 'react';
import { useAvisosSexta, useRegistrarTabuleiro } from '../../hooks/useAvisosSexta';
import AvisosSextaLista from '../ia/AvisosSextaLista';

// 🔔 Avisos da Sexta-Feira no canto do tabuleiro 3D (core/avisosSexta.js). Não bloqueia nada (sem foco, sem teclas); cada aviso some
// sozinho. O 🔊 liga a voz (só neste computador). Fora do 3D quem mostra é components/ia/AvisosSextaBalao.jsx. `ativo`: o 3D está à vista.
export default function AvisosSexta3D({ ativo = true }) {
    useRegistrarTabuleiro();
    const { avisos, persona, falados, tirar, perguntar, alternarVoz } = useAvisosSexta({ ativo });
    return (
        <div className={`avisos-sexta3d${persona === 'bb' ? ' persona-bb' : ''}`}>
            <AvisosSextaLista avisos={avisos} persona={persona} tirar={tirar} perguntar={perguntar} />
            <button
                type="button"
                className={`avisos-sexta3d-voz${falados ? ' ativo' : ''}`}
                aria-pressed={falados}
                title={falados ? 'A Sexta-Feira fala os avisos. Clique para só mostrar.' : 'Clique para a Sexta-Feira também falar os avisos (só neste computador).'}
                onClick={alternarVoz}
            >
                {falados ? '🔊' : '🔈'}
            </button>
        </div>
    );
}
