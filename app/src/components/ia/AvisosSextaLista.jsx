import React from 'react';
import { dadosDaPersona } from '../../core/personasIA';

// Os avisos da Sexta-Feira, um embaixo do outro (no tabuleiro 3D e no balão do resto do app).
// A região "status" fica sempre presente, para o leitor de tela anunciar o que entrar nela.
export default function AvisosSextaLista({ avisos, persona, tirar, perguntar }) {
    return (
        <div className="avisos-sexta3d-lista" role="status" aria-live="polite">
            {avisos.map(a => (
                <div key={a.id} className={`avisos-sexta3d-item nivel-${a.nivel}`}>
                    <span className="avisos-sexta3d-quem" aria-hidden="true">{dadosDaPersona(persona).nome}</span>
                    <span className="avisos-sexta3d-texto">{a.texto}</span>
                    {a.detalhe && <span className="avisos-sexta3d-detalhe">{a.detalhe}</span>}
                    {a.pergunta && (
                        <button type="button" className="avisos-sexta3d-pergunta" onClick={() => perguntar(a)}>{a.pergunta}</button>
                    )}
                    <button type="button" className="avisos-sexta3d-fechar" aria-label="Fechar aviso" onClick={() => tirar(a.id)}>✕</button>
                </div>
            ))}
        </div>
    );
}
