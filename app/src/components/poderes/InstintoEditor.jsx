import React, { useState } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { TIPOS_INSTINTO, nomeDoInstinto, normalizarTipoInstinto } from '../../core/nervos';

// 🌌 Marca "É um Instinto" (core/nervos.js): é por ela que o app sabe o que os Nervos de alguém podem enfraquecer ou romper.
export default function InstintoEditor({ poder }) {
    const { updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const [aberto, setAberto] = useState(false);
    if (!poder || poder.uso === 'direto') return null;
    const tipo = normalizarTipoInstinto(poder.tipoInstinto);
    const gravar = (valor) => {
        const novo = normalizarTipoInstinto(valor);
        updateFicha((f) => {
            const p = (f.poderes || []).find(x => x && String(x.id) === String(poder.id));
            if (!p) return;
            if (novo) p.tipoInstinto = novo; else delete p.tipoInstinto;
        });
        callSave();
    };
    return (
        <div className="dominio-simples-editor">
            <button type="button" className="hab-titulo" aria-expanded={aberto} onClick={() => setAberto(a => !a)}>
                {aberto ? '▼' : '▶'} 🌌 {tipo ? `É um Instinto ${nomeDoInstinto(tipo)}` : 'É um Instinto?'}
            </button>
            {aberto && (
                <div className="hab-form">
                    <label>Tipo de Instinto
                        <select className="input-neon" value={tipo} onChange={e => gravar(e.target.value)}>
                            <option value="">Não é um Instinto</option>
                            {TIPOS_INSTINTO.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
                        </select>
                    </label>
                    <p className="grimorio-form-dica hab-form-largo">Marque o Instinto Superior ou o Bestial. O Sistema Nervoso de um inimigo pode atrapalhar ou romper o que estiver marcado.</p>
                </div>
            )}
        </div>
    );
}
