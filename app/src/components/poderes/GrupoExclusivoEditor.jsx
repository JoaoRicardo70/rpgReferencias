import React, { useState } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { desligarOutrosDoGrupo } from '../../core/custoPorTurno';
import { LIMITE_GRUPO_EXCLUSIVO, companheirosDeGrupo, gruposDaFicha, normalizarGrupoExclusivo } from '../../core/grupoExclusivo';

// 🔀 Só um por vez (core/grupoExclusivo.js): itens com o mesmo nome de grupo não ficam ligados juntos.
export default function GrupoExclusivoEditor({ poder }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const [texto, setTexto] = useState(null); // null = fechado
    // Uso direto nunca fica ligado: não entra em grupo.
    if (!poder || poder.uso === 'direto') return null;
    const grupo = normalizarGrupoExclusivo(poder.grupoExclusivo);
    const outros = companheirosDeGrupo(ficha, poder);
    const idLista = `grupos-exclusivos-${poder.id}`;
    const gravar = (valor) => {
        const novo = normalizarGrupoExclusivo(valor);
        updateFicha((f) => {
            const p = (f.poderes || []).find(x => x && String(x.id) === String(poder.id));
            if (!p) return;
            if (novo) p.grupoExclusivo = novo; else delete p.grupoExclusivo;
            // Já havia outro do grupo ligado: fica só este (é edição, sem o bloqueio pós-uso).
            if (novo && p.ativa) desligarOutrosDoGrupo(f, p, { semBloqueio: true });
        });
        callSave();
        setTexto(null);
    };
    return (
        <div className="dominio-simples-editor">
            <button type="button" className="hab-titulo" aria-expanded={texto !== null} onClick={() => setTexto(texto === null ? grupo : null)}>
                {texto !== null ? '▼' : '▶'} 🔀 {grupo || texto !== null ? 'Só um por vez' : 'Limitar a um por vez'}
            </button>
            {texto === null && grupo && <div className="uso-direto-selos"><span className="hab-selo">Grupo {grupo}{outros.length ? `: troca com ${outros.join(', ')}` : ': ainda sem outro item'}</span></div>}
            {texto !== null && (
                <div className="hab-form">
                    <label>Nome do grupo
                        <input className="input-neon" type="text" list={idLista} maxLength={LIMITE_GRUPO_EXCLUSIVO} value={texto} placeholder="Ex: Espíritos" onChange={e => setTexto(e.target.value)} />
                        <datalist id={idLista}>{gruposDaFicha(ficha).map(g => <option key={g} value={g} />)}</datalist>
                    </label>
                    <p className="grimorio-form-dica hab-form-largo">Dê o mesmo nome aos itens que não podem ficar ligados juntos. Ligar um desliga os outros do grupo.</p>
                    <div className="hab-form-largo hab-acoes">
                        <button type="button" className="btn-neon btn-green" onClick={() => gravar(texto)}>Salvar</button>
                        {grupo && <button type="button" className="btn-neon btn-red" onClick={() => gravar('')}>Tirar do grupo</button>}
                        <button type="button" className="btn-neon" onClick={() => setTexto(null)}>Cancelar</button>
                    </div>
                </div>
            )}
        </div>
    );
}
