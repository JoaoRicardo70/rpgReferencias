import React from 'react';
import { MARCAS_SEM_DEFESA, aplicarSemDefesa } from '../../core/semDefesa';

// 🎯 As duas caixas "Indesviável" e "Imbloqueável" (core/semDefesa.js). `valor` = { indesviavel, imbloqueavel }.
export default function SemDefesaCampos({ valor, onChange, titulo = '' }) {
    const marcas = valor || {};
    return (
        <div className="sem-defesa" role="group" aria-label={titulo || 'Defesas que o golpe ignora'}>
            {titulo && <span className="sem-defesa-titulo">{titulo}</span>}
            {MARCAS_SEM_DEFESA.map(m => (
                <label key={m.campo} className="sem-defesa-caixa" title={m.dica}>
                    <input type="checkbox" checked={marcas[m.campo] === true} onChange={e => onChange(aplicarSemDefesa({ ...marcas }, { ...marcas, [m.campo]: e.target.checked }))} /> {m.rotulo}
                </label>
            ))}
        </div>
    );
}
