import React, { useCallback } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { SENTIDOS, RANK_MIN, RANK_MAX, normalizarGenjutsu, normalizarSentidos, maestriaDa } from '../../core/ilusoes';

const NOTA_PODER = 'A ilusão dura enquanto este Poder ficar ligado (use o Custo por turno para cobrar Energia).';
const NOTA_TECNICA = 'A ilusão desta Técnica dura até ser quebrada ou o Mestre encerrar.';
const NOTA_COMUM = 'Se ela causar Dano, marque o Tipo 🌀 Psíquico. Quem aplica é o Mestre, em Mestre > Combate > Ilusões.';

// Campos do Genjutsu (sem saber onde gravam): `valor` é o `genjutsu` atual; `onChange(novo | null)`.
export function GenjutsuCampos({ valor, onChange, rotulo, nota, comMaestria = false, maestriaPadrao = 0 }) {
    const g = normalizarGenjutsu(valor);
    const alternarSentido = (id) => onChange({ ...g, sentidos: normalizarSentidos(g.sentidos.includes(id) ? g.sentidos.filter(x => x !== id) : [...g.sentidos, id]) });
    return (
        <div className="genjutsu-editor">
            <label className="genjutsu-editor-liga">
                <input type="checkbox" checked={!!g} onChange={e => onChange(e.target.checked ? { rank: RANK_MIN, sentidos: ['visao', 'audicao'] } : null)} />
                {rotulo}
            </label>
            {g && (
                <>
                    <div className="genjutsu-editor-linha">
                        <label>Rank
                            <select className="input-neon" aria-label="Rank do Genjutsu" value={g.rank} onChange={e => onChange(normalizarGenjutsu({ ...g, rank: e.target.value }))}>
                                {Array.from({ length: RANK_MAX - RANK_MIN + 1 }, (_, i) => RANK_MIN + i).map(n => <option key={n} value={n}>{n}</option>)}
                            </select>
                        </label>
                        {comMaestria && (
                            <label>Maestria %
                                <input className="input-neon genjutsu-editor-maestria" type="number" min="0" max="100" aria-label="Maestria do Genjutsu" value={g.maestria ?? maestriaPadrao} onChange={e => onChange(normalizarGenjutsu({ ...g, maestria: e.target.value }))} />
                            </label>
                        )}
                        <div className="tipos-dano" role="group" aria-label="Sentidos enganados">
                            <span className="tipos-dano-rotulo">Sentidos:</span>
                            {SENTIDOS.map(s => (
                                <button key={s.id} type="button" className={`tipos-dano-chip${g.sentidos.includes(s.id) ? ' tipos-dano-chip--ligado' : ''}`} aria-pressed={g.sentidos.includes(s.id)} onClick={() => alternarSentido(s.id)}>
                                    {s.icone} {s.nome}
                                </button>
                            ))}
                        </div>
                    </div>
                    <label className="genjutsu-editor-liga">
                        <input type="checkbox" checked={!!g.concentracao} onChange={e => onChange(normalizarGenjutsu({ ...g, concentracao: e.target.checked }))} />
                        🧘 Sutil: só é percebido por quem se concentrar (nem o Instinto Superior percebe sozinho)
                    </label>
                    <p className="genjutsu-editor-nota">{nota} {NOTA_COMUM}</p>
                </>
            )}
        </div>
    );
}

// 🌀 Genjutsu de um Poder, Habilidade ou Técnica elemental (core/ilusoes.js). Grava direto no item da ficha em foco.
// Nas Formas de um Poder o mesmo campo é editado dentro da Forma (shared/FormasEditor.jsx).
export default function GenjutsuEditor({ colecao = 'poderes', itemId }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const item = ((ficha && ficha[colecao]) || []).find(i => i && String(i.id) === String(itemId));
    const gravar = useCallback((novo) => {
        updateFicha((f) => {
            const alvo = (f[colecao] || []).find(i => i && String(i.id) === String(itemId));
            if (!alvo) return;
            if (novo) alvo.genjutsu = novo; else delete alvo.genjutsu;
        });
        callSave();
    }, [updateFicha, callSave, colecao, itemId]);

    if (!item) return null;
    const tecnica = colecao === 'ataquesElementais';

    return (
        <GenjutsuCampos
            valor={item.genjutsu}
            onChange={gravar}
            rotulo="🌀 Este é um Genjutsu (ilusão que engana os Sentidos)"
            nota={tecnica ? NOTA_TECNICA : NOTA_PODER}
            comMaestria={tecnica}
            maestriaPadrao={maestriaDa(item)}
        />
    );
}
