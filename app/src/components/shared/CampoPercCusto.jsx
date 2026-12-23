import React, { useCallback, useEffect, useState } from 'react';
import { limitarPercCusto, getMargemCusto } from '../../core/custoPoder';

// 🔋 Campo "quanto gastar" (% de energia) dentro da margem de Custo [mín, máx]. Enquanto se digita vale o texto; ao sair do campo
// (ou Enter) o valor entra na margem e vai para `aoMudar`. Vazio = Custo mínimo (undefined).
export default function CampoPercCusto({ hab, valor, aoMudar, rotulo }) {
    const { min, max } = getMargemCusto(hab);
    const salvo = String(limitarPercCusto(hab, valor));
    const [texto, setTexto] = useState(salvo);
    useEffect(() => { setTexto(salvo); }, [salvo]);
    const confirmar = useCallback(() => {
        const vazio = !Number.isFinite(parseFloat(texto));
        const novo = limitarPercCusto(hab, texto);
        setTexto(String(novo));
        if (String(novo) !== salvo || (vazio && valor !== undefined)) aoMudar(vazio ? undefined : novo);
    }, [texto, hab, salvo, valor, aoMudar]);
    return (
        <input className="input-neon" type="number" min={min} max={max} step="any" aria-label={rotulo} value={texto}
            onChange={e => setTexto(e.target.value)} onBlur={confirmar} onKeyDown={e => { if (e.key === 'Enter') confirmar(); }} />
    );
}
