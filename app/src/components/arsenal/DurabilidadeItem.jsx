import React, { useCallback, useEffect, useState } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { enviarParaFeed } from '../../services/firebase-sync';
import { normalizarDurabilidade, itemQuebrado, danificarItem, consertarItem } from '../../core/durabilidade';
import { desligarOQuePerdeuRequisito } from '../../core/custoPorTurno';
import { capturarMaximosAtuais, rescalarVitaisProporcional } from '../../core/vitals';

// 🪨 Quanto dano direto o item aguenta (core/durabilidade.js). Vazio = nunca quebra. O dano no item é aplicado à mão aqui.
export default function DurabilidadeItem({ itemId }) {
    const { ficha, updateFicha, nome } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const item = ((ficha && ficha.inventario) || []).find(i => i && String(i.id) === String(itemId));
    const d = normalizarDurabilidade(item && item.durabilidade);
    const salvo = d ? String(d.max) : '';
    const [max, setMax] = useState(salvo);
    const [dano, setDano] = useState('');
    useEffect(() => { setMax(salvo); }, [salvo]);

    const mudar = useCallback((fn) => {
        updateFicha((f) => {
            const alvo = (f.inventario || []).find(i => i && String(i.id) === String(itemId));
            if (alvo) fn(alvo, f);
        });
        callSave();
    }, [updateFicha, callSave, itemId]);

    const gravarMax = () => {
        if (max === salvo) return;
        mudar((alvo) => { const antes = normalizarDurabilidade(alvo.durabilidade);
            // Mudar o limite não conserta: o que já apanhou continua contando.
            const novo = normalizarDurabilidade({ max, ...(antes ? { atual: antes.atual } : {}) }); if (novo) alvo.durabilidade = novo; else delete alvo.durabilidade; });
    };
    const bater = () => {
        let r = null;
        mudar((alvo, f) => {
            const antes = capturarMaximosAtuais(f);
            r = danificarItem(alvo, dano);
            // Quebrado sai de uso: o que dependia dele desliga, como ao desequipar.
            if (r && r.quebrou) { desligarOQuePerdeuRequisito(f); rescalarVitaisProporcional(f, antes); }
        });
        setDano('');
        if (r && r.quebrou) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🪨 ${item.nome || 'Um item'} de ${nome} quebrou!` });
    };

    if (!item) return null;
    return (
        <div className="estados-golpe-linha" role="group" aria-label="Durabilidade do item">
            <label className="estados-golpe-check" title="Dano direto no item até ele quebrar. Vazio = nunca quebra.">
                🪨 Quebra com
                <input className="input-neon estados-golpe-num" type="number" min="1" step="1" placeholder="nunca" aria-label="Dano direto que o item aguenta" value={max}
                    onChange={e => setMax(e.target.value)} onBlur={gravarMax} onKeyDown={e => { if (e.key === 'Enter') gravarMax(); }} />
                de dano direto
            </label>
            {d && !itemQuebrado(item) && (
                <>
                    <span>Resta {d.atual} de {d.max}</span>
                    <input className="input-neon estados-golpe-num" type="number" min="1" step="1" placeholder="dano" aria-label="Dano no item" value={dano} onChange={e => setDano(e.target.value)} />
                    <button type="button" className="btn-neon btn-red grimorio-btn--sm" disabled={!(Number(dano) >= 1)} onClick={bater}>Acertar o item</button>
                </>
            )}
            {itemQuebrado(item) && <strong>QUEBRADO</strong>}
            {d && d.atual < d.max && <button type="button" className="btn-neon btn-green grimorio-btn--sm" onClick={() => mudar(alvo => consertarItem(alvo))}>Consertar</button>}
        </div>
    );
}
