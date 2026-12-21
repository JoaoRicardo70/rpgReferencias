import React, { useEffect, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { MODELO_GEMINI_PADRAO } from '../../core/sextaFeira';
import { MENSAGEM_SEM_CHAVE, classificarErroLeitura } from '../../core/transcricaoIA';
import { lerRespostaDaIA } from '../../core/importadorIA';
import { SeletorBlocosCampo } from '../shared/SeletorBlocosTexto';
import { montarPromptHabilidades, prepararPreviaHabilidades, vagasDeHabilidade, selosDaPrevia } from '../../core/importadorHabilidades';

const INSTRUCAO = 'Você extrai habilidades de textos de fichas de RPG. Copie fielmente o que está escrito, sem inventar nada. Responda somente com o JSON pedido.';

// 📋 Importar as Habilidades de um Poder a partir do texto dele (core/importadorHabilidades.js). `onGravar` recebe as escolhidas.
export default function ImportarHabilidades({ poder, existentes, onGravar, onFechar }) {
    const config = useStore(s => s.sextaFeiraConfig);
    const chave = config && config.chaveGemini;
    const [texto, setTexto] = useState(String(poder.descricao || ''));
    const [resposta, setResposta] = useState('');
    const [previa, setPrevia] = useState(null);
    const [erro, setErro] = useState('');
    const [lendo, setLendo] = useState(false);
    const controle = useRef(null);
    useEffect(() => () => controle.current?.abort(), []);

    const mostrar = (bruto) => {
        const lido = lerRespostaDaIA(bruto);
        if (!lido.ok) { setErro(/vazia/.test(lido.erro) || /"habilidades"\s*:\s*\[\s*\]/.test(String(bruto)) ? 'A IA não achou habilidades nesse texto.' : lido.erro); return; }
        const lista = prepararPreviaHabilidades(lido.itens, poder, existentes);
        if (lista.length === 0) { setErro('Não achei nenhuma habilidade com nome nesse texto.'); return; }
        setErro('');
        setPrevia(lista);
    };

    const lerComIA = async () => {
        if (!texto.trim()) { setErro('Cole o texto primeiro.'); return; }
        if (!chave) { setErro(MENSAGEM_SEM_CHAVE); return; }
        const abort = new AbortController();
        controle.current = abort;
        setLendo(true);
        setErro('');
        try {
            const r = await chamarGemini({
                chave, modelo: config.modelo || MODELO_GEMINI_PADRAO, systemInstruction: INSTRUCAO,
                contents: [{ role: 'user', parts: [{ text: montarPromptHabilidades(poder.nome, texto) }] }],
                configuracaoGeracao: { responseMimeType: 'application/json' }, sinal: abort.signal,
            });
            if (!abort.signal.aborted) mostrar(r);
        } catch (e) {
            if (!abort.signal.aborted) setErro(classificarErroLeitura(e).mensagem);
        } finally {
            if (!abort.signal.aborted) setLendo(false);
        }
    };

    const copiarPrompt = async () => {
        if (!texto.trim()) { setErro('Cole o texto primeiro.'); return; }
        try { await navigator.clipboard.writeText(montarPromptHabilidades(poder.nome, texto)); setErro('Instrução copiada: cole na sua IA e traga o JSON aqui.'); }
        catch (e) { setErro('Não consegui copiar a instrução neste navegador.'); }
    };

    const marcadas = (previa || []).filter(i => i.marcado);
    const vagas = vagasDeHabilidade(poder, existentes);
    const alternar = (chaveItem) => setPrevia(lista => lista.map(i => (i.chave === chaveItem ? { ...i, marcado: !i.marcado } : i)));

    return (
        <div className="hab-importar">
            {!previa ? (
                <>
                    <textarea className="input-neon hab-form-largo" aria-label="Texto das Habilidades" placeholder="Cole o texto do Poder com as habilidades dele" value={texto} onChange={e => setTexto(e.target.value)} />
                    <SeletorBlocosCampo texto={texto} onTexto={setTexto} desativado={lendo} />
                    <div className="hab-efeitos-linha">
                        <button type="button" className="btn-neon btn-green" disabled={lendo} onClick={lerComIA}>{lendo ? 'Lendo…' : '✨ Ler com a IA'}</button>
                        <button type="button" className="btn-neon" onClick={onFechar}>Fechar</button>
                    </div>
                    <details className="hab-importar-manual">
                        <summary>Modo manual (sem a chave da mesa)</summary>
                        <button type="button" className="btn-neon" onClick={copiarPrompt}>1. Copiar instrução</button>
                        <textarea className="input-neon hab-form-largo" aria-label="Resposta da IA" placeholder="2. Cole aqui o JSON que a IA devolver" value={resposta} onChange={e => setResposta(e.target.value)} />
                        <button type="button" className="btn-neon" disabled={!resposta.trim() || lendo} onClick={() => mostrar(resposta)}>3. Ver prévia</button>
                    </details>
                </>
            ) : (
                <>
                    <div className="hab-alvos-rotulo">🔎 Confira antes de gravar. Nada do Poder atual é apagado; depois dá para editar cada uma.</div>
                    {previa.map(i => (
                        <div key={i.chave} className="hab-item">
                            <label className="hab-cabeca">
                                <input type="checkbox" checked={i.marcado} onChange={() => alternar(i.chave)} />
                                <strong>{i.habilidade.nome}</strong>
                                {selosDaPrevia(i.habilidade).map(s => <span key={s} className="hab-selo">{s}</span>)}
                                {i.repetida && <span className="hab-selo">já existe no Poder</span>}
                            </label>
                            {i.habilidade.descricao && <p className="hab-descricao">{i.habilidade.descricao}</p>}
                            {i.habilidade.efeitoMesa && <p className="hab-descricao">🧙 Mestre resolve: {i.habilidade.efeitoMesa}</p>}
                            {i.avisos.map(a => <p key={a} className="hab-aviso">⚠️ {a}</p>)}
                        </div>
                    ))}
                    {marcadas.length > vagas && <p className="hab-aviso">⚠️ Cabem só mais {vagas}: as últimas marcadas ficam de fora.</p>}
                    <div className="hab-efeitos-linha">
                        <button type="button" className="btn-neon btn-green" disabled={marcadas.length === 0 || vagas === 0} onClick={() => onGravar(marcadas.slice(0, vagas).map(i => i.habilidade))}>Gravar {Math.min(marcadas.length, vagas)} no Poder</button>
                        <button type="button" className="btn-neon" onClick={() => setPrevia(null)}>Voltar</button>
                    </div>
                </>
            )}
            {erro && <p className="hab-aviso" role="status">{erro}</p>}
        </div>
    );
}
