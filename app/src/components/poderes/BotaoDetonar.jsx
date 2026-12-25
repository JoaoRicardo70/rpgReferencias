import React, { useState } from 'react';
import { useFichaAtiva } from '../Ficha Def/FichaAlvoContext';
import { ACOES_DETONAR, normalizarAura } from '../../core/auraTurno';
import { detonarAura } from '../../services/auraTurno';

// 💥 Detona a área fixa aberta de um item (core/auraTurno.js > age 'detonar'). Só aparece com a área no Mapa.
export default function BotaoDetonar({ poder }) {
    const { nome } = useFichaAtiva();
    const [erro, setErro] = useState('');
    const aura = poder && poder.ativa && poder.auraNoChao ? normalizarAura(poder.auraTurno) : null;
    if (!aura || aura.age !== 'detonar') return null;
    const acao = ACOES_DETONAR.find(a => a.id && a.id === aura.acaoDetonar);
    const detonar = () => { const r = detonarAura(poder.id, nome); setErro(r.ok ? '' : r.motivo); };
    return (
        <>
            <button type="button" className="btn-neon btn-red" onClick={detonar} aria-label={`Detonar ${poder.nome || 'a área'}`}>💥 Detonar{acao ? ` (${acao.rotulo})` : ''}</button>
            {erro && <span className="hab-aviso" role="alert">{erro}</span>}
        </>
    );
}
