import React, { useCallback, useEffect, useState } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { SAVES, SKILLS } from '../../core/listaDeTestes';
import { LIMITE_CD_ATIVAR, TESTE_PURO, normalizarTesteAtivar } from '../../core/testeAtivar';

const doItem = (item) => {
    const t = normalizarTesteAtivar(item && item.testeAtivar);
    return { teste: t ? t.teste : '', cd: t ? String(t.cd) : '10' };
};

// 🎲 Teste para ligar uma Habilidade ou Forma (core/testeAtivar.js). Sem teste escolhido, remove.
export default function TesteAtivarEditor({ itemId }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const item = ((ficha && ficha.poderes) || []).find(i => i && String(i.id) === String(itemId));
    const salvo = JSON.stringify(doItem(item));
    const [form, setForm] = useState(() => JSON.parse(salvo));
    useEffect(() => { setForm(JSON.parse(salvo)); }, [salvo]);

    const gravar = useCallback((novo) => {
        const cfg = normalizarTesteAtivar(novo);
        // CD vazia ou inválida: volta ao valor salvo em vez de apagar o teste.
        if (!cfg && novo.teste) { setForm(JSON.parse(salvo)); return; }
        setForm(novo);
        if (JSON.stringify(doItem({ testeAtivar: cfg })) === salvo) return;
        updateFicha((f) => {
            const alvo = (f.poderes || []).find(i => i && String(i.id) === String(itemId));
            if (!alvo) return;
            if (cfg) alvo.testeAtivar = cfg; else delete alvo.testeAtivar;
        });
        callSave();
    }, [salvo, updateFicha, callSave, itemId]);

    // Uso direto nunca liga: não há o que testar.
    if (!item || item.uso === 'direto') return null;
    return (
        <div className="estados-golpe-linha" role="group" aria-label="Teste para ligar">
            <label className="estados-golpe-check" title="Ao clicar em Ligar, o app rola. Se falhar, não liga e não gasta energia nem uso; em combate, só dá para tentar de novo no próximo turno.">
                🎲 Para ligar:
                <select className="input-neon" aria-label="Teste para ligar" value={form.teste} onChange={e => gravar({ ...form, teste: e.target.value })}>
                    <option value="">Sem teste</option>
                    <option value={TESTE_PURO}>d20 puro</option>
                    <optgroup label="Atributos">{SAVES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</optgroup>
                    <optgroup label="Perícias">{SKILLS.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</optgroup>
                </select>
            </label>
            {form.teste && (
                <label className="estados-golpe-check">
                    precisa tirar
                    <input className="input-neon estados-golpe-num" type="number" min="1" max={LIMITE_CD_ATIVAR} step="1" aria-label="Total mínimo para ligar" value={form.cd}
                        onChange={e => setForm({ ...form, cd: e.target.value })} onBlur={() => gravar(form)} onKeyDown={e => { if (e.key === 'Enter') gravar(form); }} />
                    ou mais
                </label>
            )}
        </div>
    );
}
