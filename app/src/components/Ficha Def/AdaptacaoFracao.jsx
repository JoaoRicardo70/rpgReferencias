import React, { useEffect, useRef } from 'react';
import { definirFracaoManual, limitarFracaoAdaptacao, ADAPTACAO_FRACAO_PADRAO } from '../../core/adaptacao';
import { fracaoDaAdaptacao, FRACAO_POR_CATEGORIA } from '../../core/origemAdaptacao';

// 🧬 Fração da diferença de Poder que a Adaptação ganha por turno: automática pela categoria da origem, ou digitada (sempre vence).
// Só grava ao sair do campo (não a cada tecla); campo vazio volta à automática.
export default function AdaptacaoFracao({ ficha, updateFicha, salvar }) {
    const { valor, manual, daCategoria, categoria } = fracaoDaAdaptacao(ficha);
    const campo = useRef(null);
    // Campo não controlado: acompanha o valor quando ele muda por fora (origem que evoluiu, botões, outro aparelho).
    useEffect(() => { if (campo.current) campo.current.value = String(valor); }, [valor, manual]);
    const gravar = (v) => { updateFicha(f => { definirFracaoManual(f, v); }); salvar(); };
    const aoSair = (e) => {
        // Número pela metade ("1e") chega vazio: não é um pedido para voltar à automática.
        if (e.target.validity && e.target.validity.badInput) { e.target.value = String(valor); return; }
        const bruto = e.target.value.trim();
        if (bruto === '') {
            e.target.value = String(daCategoria);
            if (manual) gravar(null);
            return;
        }
        const n = limitarFracaoAdaptacao(bruto);
        e.target.value = String(n);
        if (n !== valor) gravar(n);
    };
    const voltar = () => { campo.current.value = String(daCategoria); gravar(null); };
    // Fixa o que está escrito no campo (mesmo ainda não gravado); vazio ou inválido = a fração em vigor.
    const fixar = () => {
        const bruto = campo.current.value.trim();
        const n = bruto === '' ? valor : limitarFracaoAdaptacao(bruto);
        campo.current.value = String(n);
        gravar(n);
    };
    // O clique no botão não tira o foco do campo: sem isto o blur gravaria antes e trocaria o botão sob o mouse.
    const manterFoco = (e) => e.preventDefault();
    return (
        <div className="adaptacao-fracao">
            <label className="adaptacao-origem-campo">
                <span>Fração da diferença (%)</span>
                <input
                    ref={campo} type="number" min="0" max="100" className="input-neon" defaultValue={String(valor)}
                    onBlur={aoSair} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                />
            </label>
            <span className="adaptacao-fracao-nota" role="status">
                {manual ? 'Ajuste manual, entre 0 e 100.' : `Automática${categoria ? ` pela origem (${categoria})` : ''}. Digite outro valor para ajustar à mão.`}
            </span>
            {manual
                ? <button key="voltar" type="button" className="adaptacao-fracao-auto" onMouseDown={manterFoco} onClick={voltar}>↩️ Voltar à automática ({daCategoria}%)</button>
                : <button key="fixar" type="button" className="adaptacao-fracao-auto" onMouseDown={manterFoco} onClick={fixar}>📌 Fixar à mão</button>}
            <span className="adaptacao-fracao-nota">
                Poder {ADAPTACAO_FRACAO_PADRAO}% · Infinity {FRACAO_POR_CATEGORIA.infinity}% · Singularidade {FRACAO_POR_CATEGORIA.singularidade}%
            </span>
        </div>
    );
}
