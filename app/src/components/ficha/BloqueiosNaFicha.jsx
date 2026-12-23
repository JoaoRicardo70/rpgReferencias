import React, { useCallback } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { bloqueiosDaFicha, descreverBloqueioAtivo, removerBloqueio } from '../../core/bloqueioDepois';

// ⛔ Bloqueios pós-uso em andamento (core/bloqueioDepois.js). Acabam sozinhos com os turnos ou no descanso; o Mestre pode tirar antes.
export default function BloqueiosNaFicha() {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const isMestre = useStore(s => s.isMestre);
    const tirar = useCallback((poderId) => { updateFicha((f) => removerBloqueio(f, poderId)); callSave(); }, [updateFicha, callSave]);
    const lista = bloqueiosDaFicha(ficha);
    if (!lista.length) return null;
    return (
        <section className="estados-secao anulacoes-ficha" aria-label="Bloqueios depois do uso">
            <h3 className="estados-secao-titulo">⛔ Bloqueado depois do uso</h3>
            <ul className="anulacoes-lista">
                {lista.map(b => (
                    <li key={b.poderId} className="anulacao-item">
                        <span>{descreverBloqueioAtivo(b)}</span>
                        {isMestre && <button type="button" className="btn-neon grimorio-btn--sm" onClick={() => tirar(b.poderId)} title="Tirar o bloqueio agora (só o Mestre)">✕ Tirar</button>}
                    </li>
                ))}
            </ul>
            <p className="grimorio-form-dica">O que já está ligado continua ligado. Acaba com os turnos ou no descanso.</p>
        </section>
    );
}
