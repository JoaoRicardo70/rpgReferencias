import React, { useCallback, useEffect, useState } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { EFEITOS_SE_BLOQUEADO, normalizarSeBloqueado } from '../../core/bloqueioParcial';

// 🛡️ Golpe que passa pelo Bloqueio (core/bloqueioParcial.js): quem o segura ainda leva parte do dano. Vazio = bloqueio normal (nada passa).
// Grava direto no item da ficha em foco. colecao: 'poderes' | 'ataquesElementais'
export default function SeBloqueadoEditor({ colecao, itemId }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const item = ((ficha && ficha[colecao]) || []).find(i => i && String(i.id) === String(itemId));
    const atual = normalizarSeBloqueado(item && item.seBloqueado);
    const salvo = atual ? String(atual.dano) : '';
    const [texto, setTexto] = useState(salvo);
    useEffect(() => { setTexto(salvo); }, [salvo]);

    const gravar = useCallback((novo) => {
        const limpo = normalizarSeBloqueado(novo);
        updateFicha((f) => {
            const alvo = (f[colecao] || []).find(i => i && String(i.id) === String(itemId));
            if (!alvo) return;
            if (limpo) alvo.seBloqueado = limpo; else delete alvo.seBloqueado;
        });
        callSave();
    }, [updateFicha, callSave, colecao, itemId]);

    const sair = useCallback(() => {
        const limpo = texto.trim();
        const novo = normalizarSeBloqueado({ dano: limpo });
        // Escrito errado volta ao que estava; vazio remove.
        if ((limpo && !novo) || String(novo ? novo.dano : '') === salvo) { setTexto(salvo); return; }
        gravar(novo ? { dano: novo.dano, efeitos: atual ? atual.efeitos : 'reduzidos' } : null);
    }, [texto, salvo, atual, gravar]);

    if (!item) return null;
    return (
        <div className="estados-golpe-linha">
            <label className="estados-golpe-check" title="Quando o alvo escolhe Bloqueio e segura o golpe: a % do dano que ainda passa (50 = metade). Vazio = bloqueio normal, nada passa.">
                🛡️ Se for bloqueado, ainda passa
                <input className="input-neon estados-golpe-num" type="number" min="0" max="100" placeholder="ex.: 50" aria-label="Porcentagem do dano que passa pelo Bloqueio" value={texto}
                    onChange={e => setTexto(e.target.value)} onBlur={sair} onKeyDown={e => { if (e.key === 'Enter') sair(); }} />
                % do dano
            </label>
            {atual && (
                <select className="input-neon" aria-label="Efeitos do golpe bloqueado" value={atual.efeitos} onChange={e => gravar({ dano: atual.dano, efeitos: e.target.value })}>
                    {EFEITOS_SE_BLOQUEADO.map(o => <option key={o.id} value={o.id}>{o.rotulo}</option>)}
                </select>
            )}
        </div>
    );
}
