import React, { useState, useCallback } from 'react';
import useStore from '../../stores/useStore';
import { MODOS_NAVEGACAO } from '../../core/modoNavegacao';
import { TEMAS_APP, lerTemaSalvo, aplicarTemaNoBody, salvarTema } from '../../core/temasApp';
import { NIVEIS_ROLAGEM } from '../../core/rolagemDado';
import { NIVEIS_COLORIVEIS, coresPadraoDoDado, lerCoresDado, salvarCoresDado, clarearCor } from '../../core/coresDado';
import GrimorioPersonalizar from './GrimorioPersonalizar';

const ROTULOS_DADO = { normal: 'Comum', critico: 'Crítico', fatal: 'Crítico Fatal', falha: 'Falha Crítica' };

// 🎨 Aparência: estilo visual do app (Medieval, Moderno, Futurista, Mescla, Grimório e os clássicos) e as cores do dado.
// Preferências só deste aparelho: cada jogador escolhe o que prefere sem mudar a tela dos outros.
export default function AparenciaPanel() {
    const modoNavegacao = useStore(s => s.modoNavegacao);
    const naTelaDeCelular = useStore(s => s.naTelaDeCelular);
    const setModoNavegacao = useStore(s => s.setModoNavegacao);
    const [tema, setTema] = useState(() => lerTemaSalvo());
    const [coresDado, setCoresDado] = useState(() => lerCoresDado());

    const escolherTema = useCallback((id) => {
        setTema(id);
        aplicarTemaNoBody(id);
        salvarTema(id);
    }, []);

    const mudarCorDado = useCallback((nivel, cor) => {
        setCoresDado(salvarCoresDado({ ...coresDado, [nivel]: cor }));
    }, [coresDado]);

    const restaurarCoresDado = useCallback(() => {
        setCoresDado(salvarCoresDado(coresPadraoDoDado()));
    }, []);

    const grupo = (id, titulo) => (
        <>
            <div className="aparencia-subtitulo">{titulo}</div>
            <div className="aparencia-temas">
                {TEMAS_APP.filter(t => t.grupo === id).map(t => (
                    <button key={t.id} type="button" className={`aparencia-tema${tema === t.id ? ' ativo' : ''}`} aria-pressed={tema === t.id} onClick={() => escolherTema(t.id)}>
                        <span className="aparencia-tema-emoji">{t.emoji}</span>
                        <span className="aparencia-tema-nome">{t.nome}</span>
                        <span className="aparencia-tema-desc">{t.descricao}</span>
                    </button>
                ))}
            </div>
        </>
    );

    return (
        <div className="def-box aparencia-panel">
            <h3 className="aparencia-titulo">🎨 Aparência</h3>
            <p className="aparencia-nota">Vale só para este aparelho: cada jogador escolhe a navegação e o visual que prefere. Ctrl+K abre a busca "Ir para..." em qualquer modo.</p>

            <div className="aparencia-subtitulo">🧭 Navegação</div>
            {naTelaDeCelular && <p className="aparencia-nota aparencia-nota-celular">📱 No celular a navegação é sempre a barra de baixo. O modo escolhido aqui vale quando você abre o app numa tela grande.</p>}
            <div className="aparencia-nav">
                {MODOS_NAVEGACAO.map(m => (
                    <button key={m.id} type="button" className={`aparencia-tema${modoNavegacao === m.id ? ' ativo' : ''}`} aria-pressed={modoNavegacao === m.id} onClick={() => setModoNavegacao(m.id)}>
                        <span className="aparencia-tema-emoji">{m.emoji}</span>
                        <span className="aparencia-tema-nome">{m.nome}</span>
                        <span className="aparencia-tema-desc">{m.descricao}</span>
                    </button>
                ))}
            </div>

            {grupo('estilo', 'Estilo visual')}
            <GrimorioPersonalizar tema={tema} />
            {grupo('classico', 'Temas clássicos')}

            <div className="aparencia-subtitulo">🎲 Cores do dado</div>
            <div className="aparencia-dado">
                {NIVEIS_COLORIVEIS.map(n => (
                    <label key={n} className="aparencia-dado-item">
                        <input type="color" value={coresDado[n]} onChange={e => mudarCorDado(n, e.target.value)} aria-label={`Cor do dado: ${ROTULOS_DADO[n]}`} />
                        <span className="aparencia-dado-amostra" style={{ '--cor-amostra': coresDado[n], '--cor-amostra-texto': clarearCor(coresDado[n], 0.4) }}>{NIVEIS_ROLAGEM[n].icone} {ROTULOS_DADO[n]}</span>
                    </label>
                ))}
                <button type="button" className="btn-neon aparencia-dado-restaurar" onClick={restaurarCoresDado}>Restaurar cores</button>
            </div>
        </div>
    );
}
