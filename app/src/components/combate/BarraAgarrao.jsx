// ✊ Quem está segurando alguém arremessa (gasta 1 Ação) ou solta. O jogador vê os próprios agarrões; o Mestre, todos.
// Também mostra os Nervos do Sistema Nervoso (SistemaNervoso.jsx). Para o Mestre, também mostra quem tentou se livrar de um estado (PresosMestre.jsx).
import React, { useEffect, useState } from 'react';
import useStore from '../../stores/useStore';
import { listarAgarroes, DIRECOES_DO_AGARRAO } from '../../core/agarrao';
import { listarPresos } from '../../core/livrar';
import { limparRestosDePrisao } from '../../services/livrar';
import PresosMestre from './PresosMestre';
import SistemaNervoso, { contarNervos } from './SistemaNervoso';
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
    useEffect(() => { limparRestosDePrisao({ meuNome, minhaFicha, personagens, isMestre }); }, [meuNome, minhaFicha, personagens, isMestre]);
    if (!meuNome) return null;
    const fichas = { ...(personagens || {}), [meuNome]: minhaFicha };
    const todos = listarAgarroes(fichas);
    const pares = isMestre ? todos : todos.filter(p => p.agarrador === meuNome);
    const presos = isMestre ? listarPresos(fichas) : [];
    const nervos = contarNervos(fichas, { meuNome, isMestre });
    if (pares.length + presos.length + nervos === 0) return null;
    const titulo = [nervos > 0 && '🧠 Nervos', pares.length > 0 && `✊ Agarrões (${pares.length})`, presos.length > 0 && `🔓 Presos (${presos.length})`].filter(Boolean).join(' · ');
    return (
        <div className="agarrao-barra">
            <button type="button" className="btn-neon agarrao-recolher" aria-expanded={!recolhida} onClick={() => setRecolhida(r => !r)}>{titulo} {recolhida ? '▲' : '▼'}</button>
            {!recolhida && nervos > 0 && <SistemaNervoso fichas={fichas} meuNome={meuNome} isMestre={isMestre} />}
            {!recolhida && <PresosMestre presos={presos} />}
            {!recolhida && pares.map(p => <Cartao key={`${p.agarrador}>${p.alvo}`} par={p} />)}
        </div>
    );
}
