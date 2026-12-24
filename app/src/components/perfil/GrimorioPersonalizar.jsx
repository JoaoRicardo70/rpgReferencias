import React, { useState, useCallback } from 'react';
import { TEMA_GRIMORIO } from '../../core/temasApp';
import {
    ENERGIAS_GRIMORIO, PAGINAS_GRIMORIO, lerGrimorio, salvarGrimorio, aplicarVariaveisGrimorio, nomeDaCor
} from '../../core/aparenciaGrimorio';

// 📖 Cores do estilo Grimório (energia e página), recolhidas por padrão. Só deste aparelho, como o próprio estilo.
// Na Ficha, o painel Aparência (recolhível, embaixo do Sumário) junta estas cores com as da carta e das barras.
export default function GrimorioPersonalizar({ tema }) {
    const [aberto, setAberto] = useState(false);
    const [escolha, setEscolha] = useState(() => lerGrimorio());

    const mudar = useCallback((campo, cor) => {
        const nova = salvarGrimorio({ ...escolha, [campo]: cor });
        setEscolha(nova);
        if (tema === TEMA_GRIMORIO) aplicarVariaveisGrimorio(nova);
    }, [escolha, tema]);

    if (tema !== TEMA_GRIMORIO) return null;

    return (
        <div className="grim-personalizar">
            <button type="button" className="grim-personalizar-cabeca" aria-expanded={aberto} onClick={() => setAberto(a => !a)}>
                <span className="grim-personalizar-titulo">Cores do Grimório</span>
                <span className="grim-personalizar-amostras" aria-hidden="true">
                    <span className="grim-amostra-redonda" style={{ background: escolha.energia }} />
                    <span className="grim-amostra-quadrada" style={{ background: escolha.pagina }} />
                </span>
                <span className={`grim-personalizar-seta${aberto ? ' aberta' : ''}`} aria-hidden="true">▾</span>
            </button>
            {aberto && (
                <div className="grim-personalizar-corpo">
                    <PaletasDoGrimorio escolha={escolha} onMudar={mudar} />
                    <p className="grim-nota">A página do Grimório é sempre escura: uma cor livre clara demais é escurecida para a letra continuar legível. Se a energia sumiria na página, os textos e bordas nessa cor ficam só um pouco mais claros. As cores da carta e das barras ficam no painel Aparência, dentro da Ficha.</p>
                </div>
            )}
        </div>
    );
}

// Paletas de energia e página (+ cor livre). Usadas aqui e no painel Aparência dentro da Ficha.
export function PaletasDoGrimorio({ escolha, onMudar }) {
    const mudar = onMudar;
    return (
        <>
            <div className="grim-rotulo">Energia · {nomeDaCor(ENERGIAS_GRIMORIO, escolha.energia)}</div>
            <div className="grim-paleta">
                {ENERGIAS_GRIMORIO.map(e => (
                    <button key={e.cor} type="button" title={e.nome} aria-label={`Energia ${e.nome}`} aria-pressed={e.cor.toLowerCase() === escolha.energia.toLowerCase()}
                        className="grim-cor-redonda" style={{ background: e.cor }} onClick={() => mudar('energia', e.cor)} />
                ))}
                <label className="grim-cor-livre grim-cor-redonda" title="Cor livre da energia">+
                    <input type="color" value={escolha.energia} onChange={ev => mudar('energia', ev.target.value)} aria-label="Cor livre da energia" />
                </label>
            </div>
            <div className="grim-rotulo">Página · {nomeDaCor(PAGINAS_GRIMORIO, escolha.pagina)}</div>
            <div className="grim-paleta">
                {PAGINAS_GRIMORIO.map(p => (
                    <button key={p.cor} type="button" title={p.nome} aria-label={`Página ${p.nome}`} aria-pressed={p.cor.toLowerCase() === escolha.pagina.toLowerCase()}
                        className="grim-cor-quadrada" style={{ background: p.cor }} onClick={() => mudar('pagina', p.cor)} />
                ))}
                <label className="grim-cor-livre grim-cor-quadrada" title="Cor livre da página">+
                    <input type="color" value={escolha.pagina} onChange={ev => mudar('pagina', ev.target.value)} aria-label="Cor livre da página" />
                </label>
            </div>
        </>
    );
}
