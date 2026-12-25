import React, { useMemo } from 'react';
import useStore from '../../stores/useStore';
import { ehNpc } from '../../core/tipoPersonagem';

// 👻 Quem entra em campo: cópias de quem usa, ou um NPC da mesa com ficha própria (espírito, familiar). Só o Mestre escolhe o NPC,
// porque a lista mostraria aos jogadores nomes que eles não conhecem.
export default function EspiritoInvocado({ invoca, onChange }) {
    const isMestre = useStore(s => s.isMestre);
    const personagens = useStore(s => s.personagens);
    const npcs = useMemo(() => (isMestre ? Object.keys(personagens || {}).filter(n => ehNpc(personagens[n]) && !personagens[n].invocacao).sort((a, b) => a.localeCompare(b)) : []), [isMestre, personagens]);
    const quem = invoca.quem || '';
    if (!isMestre) return quem ? <em>👻 {quem}, com ficha própria</em> : null;
    const escolher = (nome) => {
        const { quem: _antigo, ...resto } = invoca;
        onChange(nome ? { ...resto, quem: nome, nome, quantidade: 1 } : { ...resto, nome: 'Sombra' });
    };
    return (
        <label>Quem
            <select className="input-neon" aria-label="Quem é invocado" value={quem} onChange={e => escolher(e.target.value)}>
                <option value="">cópias de quem usa</option>
                {npcs.map(n => <option key={n} value={n}>{n} (ficha própria)</option>)}
                {quem && !npcs.includes(quem) && <option value={quem}>{quem} (não está na mesa)</option>}
            </select>
        </label>
    );
}
