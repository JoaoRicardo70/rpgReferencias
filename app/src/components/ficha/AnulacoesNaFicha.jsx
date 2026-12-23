import React, { useCallback } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { anulacoesDaFicha, descreverAnulacao, removerAnulacao } from '../../core/anulacao';

// 🚫 O que alguém anulou neste personagem (core/anulacao.js): vale até o começo do próximo turno dele.
// Só o Mestre tira antes da hora (fora de combate não há turno para acabar).
export default function AnulacoesNaFicha() {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const isMestre = useStore(s => s.isMestre);
    const tirar = useCallback((id) => {
        updateFicha((f) => {
            const lista = removerAnulacao(f.anulacoes, id);
            if (lista.length) f.anulacoes = lista; else delete f.anulacoes;
        });
        callSave();
    }, [updateFicha, callSave]);
    const lista = anulacoesDaFicha(ficha);
    if (!lista.length) return null;
    return (
        <section className="estados-secao anulacoes-ficha" aria-label="Anulações">
            <h3 className="estados-secao-titulo">🚫 Anulado até o próximo turno</h3>
            <ul className="anulacoes-lista">
                {lista.map(a => (
                    <li key={a.id} className="anulacao-item">
                        <span>{descreverAnulacao(a)}</span>
                        {isMestre && <button type="button" className="btn-neon grimorio-btn--sm" onClick={() => tirar(a.id)} title="Tirar a anulação agora (só o Mestre)">✕ Tirar</button>}
                    </li>
                ))}
            </ul>
            <p className="grimorio-form-dica">A habilidade anulada não liga nem é usada, e o atributo fica só com a base (sem bônus nem multiplicadores).</p>
        </section>
    );
}
