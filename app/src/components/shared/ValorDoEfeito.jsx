import React, { useState, useEffect, useRef } from 'react';
import { editarValorDoEfeito } from '../../core/editarEfeito';

// ✏️ O valor de um efeito já registrado, editável na própria linha (core/editarEfeito.js). Confirma ao sair do campo ou com Enter;
// Esc desfaz. `onChange(efeitoNovo)` pode devolver false para recusar (o campo volta ao valor de antes) ou o efeito como ficou gravado.
export default function ValorDoEfeito({ efeito, onChange }) {
    const guardado = String((efeito && efeito.valor) ?? '');
    const [texto, setTexto] = useState(guardado);
    const desfazendo = useRef(false);
    useEffect(() => { setTexto(guardado); }, [guardado]);

    const confirmar = () => {
        if (desfazendo.current) { desfazendo.current = false; setTexto(guardado); return; }
        if (texto.trim() === guardado.trim()) { setTexto(guardado); return; }
        const r = editarValorDoEfeito(efeito, texto);
        if (r.erro) { setTexto(guardado); alert(`${r.erro} O valor continua ${guardado || 'vazio'}.`); return; }
        // O campo mostra sempre o que ficou guardado, mesmo se o número é igual ("5,0") ou se a lista o arredondou.
        const gravado = onChange(r.efeito);
        if (gravado === false) setTexto(guardado); else setTexto(String((gravado && gravado.valor) ?? r.efeito.valor));
    };
    const teclar = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === 'Escape') { e.stopPropagation(); desfazendo.current = true; e.currentTarget.blur(); }
    };

    return (
        <input type="text" className="efeito-valor-editavel" aria-label={`Valor de ${(efeito && efeito.nome) || (efeito && efeito.atributo) || 'efeito'}`}
            title="Mude o valor aqui: Enter confirma, Esc desfaz" value={texto} onChange={(e) => setTexto(e.target.value)} onBlur={confirmar} onKeyDown={teclar} />
    );
}
