import React, { useCallback, useEffect, useMemo, useState } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { salvarFichaSilencioso, salvarFichaAlvoSilencioso, iniciarSincronizacaoFichaAlvo, pararSincronizacaoFichaAlvo } from '../../services/firebase-sync';
import Recolhivel from '../shared/Recolhivel';
import {
    CATALOGO_FORCA, LADOS_FORCA, FAMILIAS_FORCA, CATEGORIAS_FORCA, familiaDaForca, ladoDaForca, categoriaDaForca,
} from '../../core/forcaCatalogo';
import { conexaoDaForca, custoDaTecnica, ensinarTecnica } from '../../core/forca';

// 🌌 Catálogo da Força no Grimório Supremo (Compêndio › 📚 Grimório Supremo), só para o Mestre/Co-Mestre: todas as técnicas,
// com filtros, e o botão Ensinar para o personagem escolhido. No Grimório de cada um (Capítulo 14) aparecem só as que ele aprendeu.
const normalizar = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const fmtPct = (v) => `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
const textoCusto = (c) => (!c ? '—' : c.passiva ? 'Passiva (0%)' : c.min === c.max ? fmtPct(c.min) : `${fmtPct(c.min)} a ${fmtPct(c.max)}`);
const POR_PAGINA = 30;
const ehNpc = (f) => !!(f && (f.isNPC || (f.bio && f.bio.mesa === 'npc')));

export default function CatalogoForca() {
    const isMestre = useStore(s => s.isMestre);
    const personagens = useStore(s => s.personagens);
    const meuNome = useStore(s => s.meuNome);
    const minhaFicha = useStore(s => s.minhaFicha);
    const updateFichaAlvo = useStore(s => s.updateFichaAlvo);
    const [aluno, setAluno] = useState('');
    const [lado, setLado] = useState('');
    const [familia, setFamilia] = useState('');
    const [categoria, setCategoria] = useState('');
    const [busca, setBusca] = useState('');
    const [limite, setLimite] = useState(POR_PAGINA);
    const [aviso, setAviso] = useState('');

    const eu = sanitizarNome(meuNome || '');
    const fichaDe = useCallback((n) => (n && n === eu ? minhaFicha : (personagens || {})[n]), [eu, minhaFicha, personagens]);
    // Jogadores primeiro, depois NPCs; o Mestre também aparece se tiver ficha.
    const nomes = useMemo(() => {
        const lista = Object.keys(personagens || {}).filter(n => personagens[n]);
        if (eu && minhaFicha && !lista.includes(eu)) lista.push(eu);
        return lista.sort((a, b) => Number(ehNpc(fichaDe(a))) - Number(ehNpc(fichaDe(b))) || a.localeCompare(b, 'pt-BR'));
    }, [personagens, eu, minhaFicha, fichaDe]);
    // Ficha de outro escolhida: sincroniza como o Grimório da Entidade (FichaAlvoContext) para o ensino não se perder se a mesa
    // mudar durante o debounce, e só o que mudou ir ao servidor. Trocar de aluno (ou sair) grava o que estiver pendente.
    useEffect(() => {
        if (!aluno || aluno === eu) return undefined;
        iniciarSincronizacaoFichaAlvo(aluno);
        return () => pararSincronizacaoFichaAlvo(aluno);
    }, [aluno, eu]);
    const fichaAluno = aluno ? fichaDe(aluno) : null;
    const conhecidas = fichaAluno ? conexaoDaForca(fichaAluno).tecnicas : {};
    const semAcesso = !!fichaAluno && !conexaoDaForca(fichaAluno).acesso;

    const filtradas = useMemo(() => {
        const b = normalizar(busca.trim());
        return CATALOGO_FORCA.filter(t => (!lado || t.lado === lado)
            && (!familia || (familia === '-' ? !t.familia : t.familia === familia))
            && (!categoria || t.categoria === categoria)
            && (!b || normalizar(`${t.nome} ${t.original} ${t.descricao}`).includes(b)));
    }, [lado, familia, categoria, busca]);
    const mudar = (fn) => (e) => { fn(e.target.value); setLimite(POR_PAGINA); };

    const ensinar = useCallback((t) => {
        if (isMestre !== true || !aluno) return;
        let ok = false;
        const aplicou = updateFichaAlvo(aluno, (f) => { ok = ensinarTecnica(f, t.id); });
        if (!aplicou || !ok) { setAviso(`Não consegui ensinar ${t.nome} a ${aluno}.`); return; }
        if (aluno === eu) salvarFichaSilencioso(); else salvarFichaAlvoSilencioso(aluno);
        setAviso(`✔ ${aluno} aprendeu ${t.nome}.`);
    }, [isMestre, aluno, eu, updateFichaAlvo]);

    if (isMestre !== true) return null;
    return (
        <Recolhivel className="def-box combate-cartao combate-recolhivel forca-catalogo registro-forca" resumoClassName="combate-recolhivel-resumo" resumo={<>
            <span className="combate-cartao-titulo">🌌 Técnicas da Força</span>
            <span className="combate-resumo-info">{CATALOGO_FORCA.length} técnicas · 3 Lados · {FAMILIAS_FORCA.length} Famílias</span>
        </>}>
            <p className="combate-nota">Escolha quem aprende e clique em Ensinar. No Grimório de cada personagem (Capítulo 14, A Força) aparecem só as técnicas que ele já aprendeu.</p>
            <div className="forca-filtros">
                <select className="input-neon" value={aluno} onChange={e => { setAluno(e.target.value); setAviso(''); }} aria-label="Ensinar para">
                    <option value="">Ensinar para...</option>
                    {nomes.map(n => <option key={n} value={n}>{ehNpc(fichaDe(n)) ? '👹' : '🧑'} {n}</option>)}
                </select>
                <select className="input-neon" value={lado} onChange={mudar(setLado)} aria-label="Filtrar por Lado">
                    <option value="">Todos os Lados</option>
                    {LADOS_FORCA.map(l => <option key={l.id} value={l.id}>{l.icone} {l.rotulo}</option>)}
                </select>
                <select className="input-neon" value={familia} onChange={mudar(setFamilia)} aria-label="Filtrar por Família">
                    <option value="">Todas as Famílias</option>
                    <option value="-">Sem Família (técnicas dos Lados)</option>
                    {FAMILIAS_FORCA.map(f => <option key={f.id} value={f.id}>{f.icone} {f.rotulo} — {f.tema}</option>)}
                </select>
                <select className="input-neon" value={categoria} onChange={mudar(setCategoria)} aria-label="Filtrar por tipo">
                    <option value="">Todos os tipos</option>
                    {CATEGORIAS_FORCA.map(c => <option key={c.id} value={c.id}>{c.icone} {c.rotulo}</option>)}
                </select>
                <input className="input-neon" type="search" placeholder="Buscar técnica..." value={busca} onChange={mudar(setBusca)} aria-label="Buscar técnica da Força" />
            </div>
            {semAcesso && <p className="combate-nota">⚠️ {aluno} ainda não tem a conexão com a Força liberada (Grimório dele › Capítulo 14): ele só vê as técnicas depois disso.</p>}
            {aviso && <p className="combate-nota" role="status">{aviso}</p>}
            <ul className="forca-catalogo-lista">
                {filtradas.slice(0, limite).map(t => {
                    const conhecida = Object.prototype.hasOwnProperty.call(conhecidas, t.id);
                    const custo = fichaAluno ? custoDaTecnica(fichaAluno, t.id) : null;
                    return (
                        <li key={t.id} className={`forca-catalogo-item forca-tecnica--${t.lado}`}>
                            <div className="forca-catalogo-texto">
                                <b>{categoriaDaForca(t.categoria)?.icone} {t.nome}</b>{t.original ? <small> ({t.original})</small> : null}
                                <span className="forca-catalogo-info"> · {familiaDaForca(t.familia)?.rotulo || ladoDaForca(t.lado)?.rotulo} · {t.custo ? (custo ? textoCusto(custo) : 'custo pela afinidade') : 'maestria'}</span>
                                <p>{t.descricao}</p>
                            </div>
                            {conhecida ? <span className="forca-selo">✔ Conhecida</span>
                                : <button type="button" className="btn-neon combate-btn-mini" disabled={!aluno} aria-label={`Ensinar ${t.nome}`} title={aluno ? `Ensinar a ${aluno}` : 'Escolha quem aprende'} onClick={() => ensinar(t)}>Ensinar</button>}
                        </li>
                    );
                })}
            </ul>
            {filtradas.length === 0 && <p className="combate-nota combate-nota--centro">Nenhuma técnica com esse filtro.</p>}
            {filtradas.length > limite && <button type="button" className="btn-neon combate-btn-mini" onClick={() => setLimite(l => l + POR_PAGINA)}>Mostrar mais ({filtradas.length - limite})</button>}
        </Recolhivel>
    );
}
