import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { separarBlocos, juntarBlocos, formatarTamanho, MIN_BLOCOS_SELETOR } from '../../core/blocosTexto';

// 📑 Escolher só algumas seções de um texto grande (core/blocosTexto.js) antes de mandar para a IA.
// `texto`: o texto inteiro. `onAplicar(textoEscolhido, { escolhidos, total })`: recebe só os blocos marcados.
// Não aparece quando o texto tem menos de MIN_BLOCOS_SELETOR seções.
export default function SeletorBlocosTexto({ texto, onAplicar, rotuloAplicar = '✂️ Usar só as marcadas', desativado = false, aviso = '' }) {
    const blocos = useMemo(() => separarBlocos(texto), [texto]);
    const [aberto, setAberto] = useState(false);
    const [marcados, setMarcados] = useState(() => new Set(blocos.map(b => b.id)));
    const idLista = useId();
    // Texto novo: tudo marcado de novo.
    useEffect(() => { setMarcados(new Set(blocos.map(b => b.id))); }, [blocos]);

    const alternar = useCallback((id) => {
        setMarcados((atual) => {
            const novo = new Set(atual);
            if (novo.has(id)) novo.delete(id); else novo.add(id);
            return novo;
        });
    }, []);
    const marcarTodos = useCallback(() => setMarcados(new Set(blocos.map(b => b.id))), [blocos]);
    const desmarcarTodos = useCallback(() => setMarcados(new Set()), []);
    const aplicar = useCallback(() => {
        if (!marcados.size || typeof onAplicar !== 'function') return;
        onAplicar(juntarBlocos(blocos, marcados), { escolhidos: marcados.size, total: blocos.length });
        setAberto(false);
    }, [blocos, marcados, onAplicar]);

    if (blocos.length < MIN_BLOCOS_SELETOR) return null;
    const tamanhoEscolhido = blocos.reduce((s, b) => s + (marcados.has(b.id) ? b.tamanho : 0), 0);
    return (
        <div className="blocos-seletor">
            <button type="button" className="blocos-seletor-abrir" aria-expanded={aberto} aria-controls={idLista} onClick={() => setAberto(v => !v)} disabled={desativado}>
                📑 Escolher partes do texto ({blocos.length} seções)
            </button>
            {aberto && (
                <div id={idLista} className="blocos-seletor-painel">
                    <div className="blocos-seletor-topo">
                        <span className="blocos-seletor-conta" aria-live="polite">{marcados.size} de {blocos.length} · {formatarTamanho(tamanhoEscolhido)}</span>
                        <button type="button" className="blocos-seletor-mini" onClick={marcarTodos}>Todas</button>
                        <button type="button" className="blocos-seletor-mini" onClick={desmarcarTodos}>Nenhuma</button>
                    </div>
                    <ul className="blocos-seletor-lista">
                        {blocos.map(b => (
                            <li key={b.id}>
                                <label className="blocos-seletor-item" title={b.texto.slice(0, 300)}>
                                    <input type="checkbox" checked={marcados.has(b.id)} onChange={() => alternar(b.id)} />
                                    <span className="blocos-seletor-titulo">{b.titulo}</span>
                                    <span className="blocos-seletor-tamanho">{formatarTamanho(b.tamanho)}</span>
                                </label>
                            </li>
                        ))}
                    </ul>
                    {aviso && <p className="blocos-seletor-aviso">{aviso}</p>}
                    <button type="button" className="blocos-seletor-aplicar" disabled={!marcados.size || desativado} onClick={aplicar}>{rotuloAplicar}</button>
                </div>
            )}
        </div>
    );
}

// 📑 Para um campo de texto (importadores): troca o conteúdo pelas partes escolhidas e guarda o texto inteiro
// para voltar (↩️). Escolher de novo parte sempre do texto inteiro.
export function SeletorBlocosCampo({ texto, onTexto, desativado = false }) {
    const [original, setOriginal] = useState(null);
    // O que este seletor escreveu no campo por último: se o campo mudar para outra coisa (colou outro texto, editou,
    // gravou e limpou), o texto inteiro guardado é esquecido e nada do que a pessoa fez é sobrescrito.
    const escritoRef = useRef(null);
    useEffect(() => {
        if (original !== null && texto !== escritoRef.current) { setOriginal(null); escritoRef.current = null; }
    }, [texto, original]);
    const aplicar = useCallback((escolhido) => {
        setOriginal(o => (o === null ? texto : o));
        escritoRef.current = escolhido;
        onTexto(escolhido);
    }, [texto, onTexto]);
    const voltar = useCallback(() => {
        if (original === null) return;
        escritoRef.current = null;
        onTexto(original);
        setOriginal(null);
    }, [original, onTexto]);
    return (
        <>
            <SeletorBlocosTexto texto={original !== null ? original : texto} onAplicar={aplicar} desativado={desativado} />
            {original !== null && (
                <div className="blocos-seletor-recorte" role="status">
                    <span>✂️ Só as partes escolhidas estão no campo.</span>
                    <button type="button" className="blocos-seletor-mini" onClick={voltar} disabled={desativado}>↩️ Texto inteiro</button>
                </div>
            )}
        </>
    );
}
