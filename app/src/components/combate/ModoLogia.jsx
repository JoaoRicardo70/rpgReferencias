import React, { useCallback, useMemo } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { ELEMENTOS_LOGIA, logiaLigada, logiasLiberadas } from '../../core/modoLogia';
import { getTipoPersonagem, TIPO_JOGADOR } from '../../core/tipoPersonagem';
import { enviarParaFeed } from '../../services/firebase-sync';

// 🌫️ Modo Logia (core/modoLogia.js): só aparece para quem o Mestre liberou. Um elemento por vez; clicar no ligado desliga.
export default function ModoLogia() {
    const { ficha, updateFicha, nome } = useFichaAtiva();
    const salvar = useCallSaveAtivo();
    const cenario = useStore(s => s.cenario);
    const liberadas = useMemo(() => logiasLiberadas(cenario, nome), [cenario, nome]);
    const ligada = logiaLigada(ficha, nome, cenario);

    const trocar = useCallback((el) => {
        const desligar = el.id === ligada;
        updateFicha((f) => { f.logiaAtiva = desligar ? null : el.id; });
        salvar();
        // O de um NPC é segredo do Mestre.
        if (getTipoPersonagem(ficha) !== TIPO_JOGADOR) return;
        enviarParaFeed({ tipo: 'sistema', nome, texto: desligar ? `🌫️ ${nome} voltou ao corpo normal (Modo Logia desligado).` : `🌫️ ${nome} virou ${el.nome} (Modo Logia)!`, ts: Date.now() });
    }, [ficha, ligada, nome, salvar, updateFicha]);

    if (liberadas.length === 0) return null;
    return (
        <section className="def-box combate-cartao fade-in modo-logia">
            <h3 className="combate-cartao-titulo">🌫️ Modo Logia</h3>
            <p className="combate-nota">Ligado, ataques Físicos sem energia (a energia Corpo não conta) não causam dano, mas seu corpo fica com as vantagens e desvantagens do elemento.</p>
            <div className="combate-linha">
                {ELEMENTOS_LOGIA.filter(e => liberadas.includes(e.id)).map(e => (
                    <button key={e.id} type="button" className={`btn-neon modo-logia-botao${e.id === ligada ? ' btn-gold' : ''}`} aria-pressed={e.id === ligada} onClick={() => trocar(e)}>
                        {e.icone} {e.nome}{e.id === ligada ? ': ligado' : ''}
                    </button>
                ))}
            </div>
        </section>
    );
}
