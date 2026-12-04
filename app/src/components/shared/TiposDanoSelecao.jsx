import React from 'react';
import { TIPOS_DANO, normalizarTiposDano } from '../../core/tiposDano';

// 🗡️ Marcadores de Tipo de Dano (vários de uma vez). `valor` = lista de ids; `aoMudar` recebe a nova lista.
export default function TiposDanoSelecao({ valor, aoMudar, rotulo = 'Tipo de Dano' }) {
    const marcados = normalizarTiposDano(valor);
    const alternar = (id) => aoMudar(marcados.includes(id) ? marcados.filter(x => x !== id) : normalizarTiposDano([...marcados, id]));
    return (
        <div className="tipos-dano" role="group" aria-label={rotulo}>
            <span className="tipos-dano-rotulo">{rotulo}:</span>
            {TIPOS_DANO.map(t => (
                <button key={t.id} type="button" className={`tipos-dano-chip${marcados.includes(t.id) ? ' tipos-dano-chip--ligado' : ''}`} aria-pressed={marcados.includes(t.id)} title={t.descricao ? `${t.nome}: ${t.descricao}` : t.nome} onClick={() => alternar(t.id)}>
                    {t.icone} {t.nome}
                </button>
            ))}
        </div>
    );
}
