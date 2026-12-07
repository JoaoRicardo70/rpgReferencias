import React, { useCallback } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { SENTIDOS, RANK_MIN, RANK_MAX, normalizarGenjutsu, normalizarSentidos } from '../../core/ilusoes';

// 🌀 Genjutsu de um Poder ou Habilidade (core/ilusoes.js): Rank (1 a 10) e os Sentidos que a ilusão engana. Grava direto no Poder da ficha em foco.
// O custo de Energia por turno é o "Custo por turno" do próprio Poder; o dano (se houver) é Dano Psíquico (Tipo de Dano).
export default function GenjutsuEditor({ colecao = 'poderes', itemId }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const item = ((ficha && ficha[colecao]) || []).find(i => i && String(i.id) === String(itemId));
    const g = normalizarGenjutsu(item && item.genjutsu);

    const gravar = useCallback((fn) => {
        updateFicha((f) => {
            const alvo = (f[colecao] || []).find(i => i && String(i.id) === String(itemId));
            if (!alvo) return;
            const novo = fn(normalizarGenjutsu(alvo.genjutsu));
            if (novo) alvo.genjutsu = novo; else delete alvo.genjutsu;
        });
        callSave();
    }, [updateFicha, callSave, colecao, itemId]);

    if (!item) return null;
    const alternarSentido = (id) => gravar(atual => ({ ...atual, sentidos: normalizarSentidos(atual.sentidos.includes(id) ? atual.sentidos.filter(x => x !== id) : [...atual.sentidos, id]) }));

    return (
        <div className="genjutsu-editor">
            <label className="genjutsu-editor-liga">
                <input type="checkbox" checked={!!g} onChange={e => gravar(() => (e.target.checked ? { rank: RANK_MIN, sentidos: ['visao', 'audicao'] } : null))} />
                🌀 Este é um Genjutsu (ilusão que engana os Sentidos)
            </label>
            {g && (
                <>
                    <div className="genjutsu-editor-linha">
                        <label>Rank
                            <select className="input-neon" aria-label="Rank do Genjutsu" value={g.rank} onChange={e => gravar(atual => normalizarGenjutsu({ ...atual, rank: e.target.value }))}>
                                {Array.from({ length: RANK_MAX - RANK_MIN + 1 }, (_, i) => RANK_MIN + i).map(n => <option key={n} value={n}>{n}</option>)}
                            </select>
                        </label>
                        <div className="tipos-dano" role="group" aria-label="Sentidos enganados">
                            <span className="tipos-dano-rotulo">Sentidos:</span>
                            {SENTIDOS.map(s => (
                                <button key={s.id} type="button" className={`tipos-dano-chip${g.sentidos.includes(s.id) ? ' tipos-dano-chip--ligado' : ''}`} aria-pressed={g.sentidos.includes(s.id)} onClick={() => alternarSentido(s.id)}>
                                    {s.icone} {s.nome}
                                </button>
                            ))}
                        </div>
                    </div>
                    <p className="genjutsu-editor-nota">A ilusão dura enquanto este Poder ficar ligado (use o Custo por turno para cobrar Energia). Se ela causar Dano, marque o Tipo 🌀 Psíquico. Quem aplica é o Mestre, em Mestre &gt; Combate &gt; Ilusões.</p>
                </>
            )}
        </div>
    );
}
