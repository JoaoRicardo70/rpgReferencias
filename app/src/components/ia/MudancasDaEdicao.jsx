import React from 'react';
import { linhasDaEdicao } from '../../core/edicaoSexta';

// ✏️ O que uma edição muda no item que já existe (core/edicaoSexta.js): antes → depois.
export default function MudancasDaEdicao({ edicao }) {
    const linhas = linhasDaEdicao(edicao);
    return (
        <div className="sexta-criacao-mudancas sexta-criacao-edicao">
            <span className="sexta-criacao-mudancas-titulo">✏️ O que muda em "{String(edicao?.nome || 'item')}"</span>
            <ul>{linhas.map((m, i) => <li key={i}>{m}</li>)}</ul>
        </div>
    );
}

// Pedido de edição já verificado (core/pedidoEdicao.js): o que muda, ou por que ele não vale.
export function EdicaoDoPedido({ verificada }) {
    if (!verificada || verificada.erro) return <p className="sexta-criacao-estado">⚠️ {verificada?.erro || 'Pedido de edição inválido.'} Recuse o pedido.</p>;
    return <MudancasDaEdicao edicao={verificada} />;
}
