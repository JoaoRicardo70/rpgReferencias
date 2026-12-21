import React, { useEffect, useRef, useState } from 'react';

// ➕ Formulário de criar/editar que fica recolhido quando já há itens na lista: o que você (e a Sexta-Feira) criou
// aparece primeiro, e o formulário abre com um clique. Abre sozinho ao reescrever um item (`editando`), quando há
// rascunho não gravado ou quando a lista está vazia (`forcarAberto`). O conteúdo continua montado (só some da tela),
// então rascunhos e referências do formulário não se perdem ao recolher.
export default function FormularioRecolhivel({ rotulo, forcarAberto = false, editando = false, children }) {
    const [aberto, setAberto] = useState(false);
    const mostra = aberto || forcarAberto || editando;
    const ref = useRef(null);
    // Reescrever um item: depois que o formulário aparece, ele vem para a tela.
    useEffect(() => {
        if (!editando || !ref.current || typeof ref.current.scrollIntoView !== 'function') return;
        ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, [editando]);
    const travado = forcarAberto || editando;
    return (
        <div ref={ref} className={`formulario-recolhivel${mostra ? ' aberto' : ''}`}>
            {!travado && (
                <button type="button" className="formulario-recolhivel-barra" aria-expanded={mostra} onClick={() => setAberto(v => !v)}>
                    <span aria-hidden="true">{mostra ? '▾' : '➕'}</span> {mostra ? `Recolher: ${rotulo}` : rotulo}
                </button>
            )}
            <div className="formulario-recolhivel-conteudo">{children}</div>
        </div>
    );
}
