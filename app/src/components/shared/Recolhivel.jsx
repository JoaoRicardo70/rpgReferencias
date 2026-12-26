import React, { useEffect, useState } from 'react';

// 📂 <details> com o aberto/fechado em estado próprio: `abrir` (ex.: crítico forçado, fórmula digitada) só ABRE,
// nunca fecha na mão de quem está usando — um `open` controlado pelo React fecharia o painel quando a condição some.
export default function Recolhivel({ className, abrir = false, resumo, resumoClassName, children, ...resto }) {
    const [aberto, setAberto] = useState(!!abrir);
    useEffect(() => { if (abrir) setAberto(true); }, [abrir]);
    return (
        <details className={className} open={aberto} onToggle={e => { if (e.target === e.currentTarget) setAberto(e.currentTarget.open); }} {...resto}>
            <summary className={resumoClassName}>{resumo}</summary>
            {children}
        </details>
    );
}
