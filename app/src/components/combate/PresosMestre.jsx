// 🔓 Só o Mestre: decide quem se soltou (core/livrar.js) e escreve a dica do Instinto Superior.
import React, { useEffect, useState } from 'react';
import { nomeDoEstado, iconeDoEstado } from '../../core/condicoes';
import { rotuloDoTeste } from '../../core/listaDeTestes';
import { LIMITE_DICA } from '../../core/livrar';
import { resolverTentativa, enviarDica } from '../../services/livrar';

function CartaoPreso({ preso }) {
    const { nome, estados, tentativa, instinto, dica } = preso;
    const [texto, setTexto] = useState(dica);
    useEffect(() => { setTexto(dica); }, [dica]);
    return (
        <div className="agarrao-cartao" role="region" aria-label={`${nome} preso`}>
            <span><strong>{nome}</strong>: {estados.map(c => `${iconeDoEstado(c.id)} ${nomeDoEstado(c.id)}${c.fonte ? ` (${c.fonte})` : ''}`).join(', ')}</span>
            {tentativa && (
                <>
                    <span role="status">🔓 Tentou se livrar de {nomeDoEstado(tentativa.estado)}: {rotuloDoTeste(tentativa.teste)} <strong>{tentativa.total}</strong>{tentativa.instinto ? ' (com o Instinto)' : ''}</span>
                    <div className="tentativa-botoes">
                        <button type="button" className="btn-neon" onClick={() => resolverTentativa(nome, true)}>🔓 Se soltou</button>
                        <button type="button" className="btn-neon btn-red" onClick={() => resolverTentativa(nome, false)}>Continua preso</button>
                    </div>
                </>
            )}
            {instinto && (
                <div className="tentativa-botoes">
                    <input className="input-neon" value={texto} maxLength={LIMITE_DICA} onChange={e => setTexto(e.target.value)} placeholder="🌌 Dica do Instinto (só ele lê)" aria-label={`Dica do Instinto para ${nome}`} />
                    <button type="button" className="btn-neon" disabled={texto.trim() === dica} onClick={() => enviarDica(nome, texto)}>{texto.trim() || !dica ? 'Enviar dica' : 'Apagar dica'}</button>
                </div>
            )}
        </div>
    );
}

export default function PresosMestre({ presos }) {
    return presos.map(p => <CartaoPreso key={p.nome} preso={p} />);
}
