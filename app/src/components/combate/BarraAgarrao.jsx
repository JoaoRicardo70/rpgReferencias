// ✊ Quem está segurando alguém arremessa (gasta 1 Ação) ou solta. O jogador vê os próprios agarrões; o Mestre, todos.
import React, { useState } from 'react';
import useStore from '../../stores/useStore';
import { listarAgarroes, DIRECOES_DO_AGARRAO } from '../../core/agarrao';
import { pedirArremessoDoAgarrado, soltar, avisarAgarrao } from '../../services/agarrao';

function Cartao({ par }) {
    const [direcao, setDirecao] = useState('longe');
    const [aviso, setAviso] = useState('');
    return (
        <div className="agarrao-cartao" role="region" aria-label={`Agarrão em ${par.alvo}`}>
            <span>✊ <strong>{par.agarrador}</strong> segura <strong>{par.alvo}</strong>{par.firme ? ' com firmeza' : ''}</span>
            <div className="tentativa-botoes">
                <select className="input-neon" aria-label={`Direção do arremesso de ${par.alvo}`} value={direcao} onChange={e => setDirecao(e.target.value)}>
                    {DIRECOES_DO_AGARRAO.map(d => <option key={d.id} value={d.id}>{d.rotulo}</option>)}
                </select>
                <button type="button" className="btn-neon" title="Gasta 1 Ação" onClick={() => setAviso(pedirArremessoDoAgarrado({ atacante: par.agarrador, alvo: par.alvo, direcao }))}>💥 Arremessar</button>
                <button type="button" className="btn-neon btn-red" onClick={() => { if (soltar(par.alvo)) avisarAgarrao(`✊ ${par.agarrador} soltou ${par.alvo}.`, [par.agarrador, par.alvo]); }}>Soltar</button>
            </div>
            {aviso && <span role="status">{aviso}</span>}
        </div>
    );
}

export default function BarraAgarrao() {
    const personagens = useStore(s => s.personagens);
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const isMestre = useStore(s => s.isMestre);
    const [recolhida, setRecolhida] = useState(false);
    if (!meuNome) return null;
    const todos = listarAgarroes({ ...(personagens || {}), [meuNome]: minhaFicha });
    const pares = isMestre ? todos : todos.filter(p => p.agarrador === meuNome);
    if (pares.length === 0) return null;
    return (
        <div className="agarrao-barra">
            <button type="button" className="btn-neon agarrao-recolher" aria-expanded={!recolhida} onClick={() => setRecolhida(r => !r)}>✊ Agarrões ({pares.length}) {recolhida ? '▲' : '▼'}</button>
            {!recolhida && pares.map(p => <Cartao key={`${p.agarrador}>${p.alvo}`} par={p} />)}
        </div>
    );
}
