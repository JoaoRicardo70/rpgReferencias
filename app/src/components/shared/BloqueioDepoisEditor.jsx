import React, { useCallback, useEffect, useState } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { ENERGIAS_BLOQUEAVEIS, LIMITE_TURNOS_BLOQUEIO, ROTULO_ENERGIA_BLOQUEADA, normalizarBloqueioDepois } from '../../core/bloqueioDepois';

const doItem = (item) => {
    const b = normalizarBloqueioDepois(item && item.bloqueioDepois);
    return { turnos: b ? String(b.turnos) : '', energias: (b && b.energias) || [], tecnicas: !!(b && b.tecnicas) };
};

// ⛔ Bloqueio pós-uso de uma Habilidade ou Forma (core/bloqueioDepois.js): ao desligar, quantos turnos sem gastar certas energias
// e/ou sem usar Técnicas. Só grava quando há turnos E algo marcado; sem turnos, remove.
export default function BloqueioDepoisEditor({ itemId }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const item = ((ficha && ficha.poderes) || []).find(i => i && String(i.id) === String(itemId));
    const salvo = JSON.stringify(doItem(item));
    const [form, setForm] = useState(() => JSON.parse(salvo));
    useEffect(() => { setForm(JSON.parse(salvo)); }, [salvo]);

    const gravar = useCallback((novo) => {
        setForm(novo);
        const cfg = normalizarBloqueioDepois(novo);
        // Pela metade (só turnos, ou só marcado) fica na tela, sem mexer no que estava salvo até completar ou esvaziar os turnos.
        if (!cfg && String(novo.turnos).trim() !== '') return;
        if (JSON.stringify(doItem({ bloqueioDepois: cfg })) === salvo) return;
        updateFicha((f) => {
            const alvo = (f.poderes || []).find(i => i && String(i.id) === String(itemId));
            if (!alvo) return;
            if (cfg) alvo.bloqueioDepois = cfg; else delete alvo.bloqueioDepois;
        });
        callSave();
    }, [salvo, updateFicha, callSave, itemId]);

    // Uso direto nunca liga nem desliga: não tem "depois".
    if (!item || item.uso === 'direto') return null;
    const alternar = (e) => gravar({ ...form, energias: form.energias.includes(e) ? form.energias.filter(x => x !== e) : [...form.energias, e] });
    const incompleto = String(form.turnos).trim() !== '' && !normalizarBloqueioDepois(form);
    return (
        <div className="estados-golpe-linha" role="group" aria-label="Bloqueio depois do uso">
            <label className="estados-golpe-check" title="Quando esta Habilidade desligar, o dono fica estes turnos sem gastar o que estiver marcado. Vazio = sem bloqueio.">
                ⛔ Depois de desligar, por
                <input className="input-neon estados-golpe-num" type="number" min="1" max={LIMITE_TURNOS_BLOQUEIO} step="1" placeholder="0" aria-label="Turnos de bloqueio depois de desligar" value={form.turnos}
                    onChange={e => setForm({ ...form, turnos: e.target.value })} onBlur={() => gravar(form)} onKeyDown={e => { if (e.key === 'Enter') gravar(form); }} />
                turno(s), não usa:
            </label>
            {ENERGIAS_BLOQUEAVEIS.map(e => (
                <label key={e} className="estados-golpe-check">
                    <input type="checkbox" checked={form.energias.includes(e)} onChange={() => alternar(e)} /> {ROTULO_ENERGIA_BLOQUEADA[e]}
                </label>
            ))}
            <label className="estados-golpe-check">
                <input type="checkbox" checked={form.tecnicas} onChange={() => gravar({ ...form, tecnicas: !form.tecnicas })} /> Técnicas
            </label>
            {incompleto && <span className="descricoes-ataque-dica">Marque o que fica bloqueado (os turnos vão de 1 a {LIMITE_TURNOS_BLOQUEIO}).</span>}
        </div>
    );
}
