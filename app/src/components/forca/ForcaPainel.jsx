import React, { useCallback, useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import Recolhivel from '../shared/Recolhivel';
import {
    CATALOGO_FORCA, LADOS_FORCA, FAMILIAS_FORCA, CATEGORIAS_FORCA, tecnicaDaForca, familiaDaForca, ladoDaForca, categoriaDaForca,
} from '../../core/forcaCatalogo';
import {
    MAESTRIAS_FORCA, MAESTRIA_MAXIMA, conexaoDaForca, maximoForca, atualForca, custoDaTecnica, motivoSemUsar, usarTecnicaDaForca,
    definirAcessoForca, definirLadoForca, ensinarTecnica, esquecerTecnica, definirMaestria, ajustarCustoTecnica, maestriaDe,
} from '../../core/forca';

// 🌌 A Força: barra, Lado, técnicas conhecidas (com maestria e Usar) e o catálogo para o Mestre ensinar.
// modo 'completo' (Classificação, pág. IV) mostra tudo; modo 'combate' (pág. VIII) só a barra e as técnicas para usar.
const normalizar = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const fmtPct = (v) => `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
const textoCusto = (c) => (!c ? '—' : c.passiva ? 'Passiva (0%)' : c.min === c.max ? fmtPct(c.min) : `${fmtPct(c.min)} a ${fmtPct(c.max)}`);
const POR_PAGINA = 30;

function CartaoTecnica({ id, ficha, isMestre, atualizar, usar }) {
    const t = tecnicaDaForca(id);
    const custo = custoDaTecnica(ficha, id);
    const [pct, setPct] = useState(() => (custo ? custo.min : 0));
    if (!t || !custo) return null;
    const maestria = maestriaDe(ficha, id);
    const reg = conexaoDaForca(ficha).tecnicas[id] || {};
    const familia = familiaDaForca(t.familia);
    const categoria = categoriaDaForca(t.categoria);
    const faixa = custo.max > custo.min;
    const valorPct = Math.min(custo.max, Math.max(custo.min, Number(pct) || custo.min));
    const motivo = motivoSemUsar(ficha, id, valorPct);
    return (
        <li className={`forca-tecnica forca-tecnica--${t.lado}${custo.passiva ? ' forca-tecnica--passiva' : ''}`}>
            <div className="forca-tecnica-cabeca">
                <span className="forca-tecnica-nome">{categoria?.icone} {t.nome}</span>
                <span className="forca-tecnica-custo">{textoCusto(custo)}{custo.oposto && !custo.passiva ? ' · Lado oposto ×1,5' : ''}</span>
            </div>
            <p className="forca-tecnica-desc">{t.descricao}</p>
            <div className="forca-tecnica-meta">
                <span>{ladoDaForca(t.lado)?.icone} {familia ? `${familia.icone} ${familia.rotulo}` : ladoDaForca(t.lado)?.rotulo}</span>
                <span>Maestria: <b>{MAESTRIAS_FORCA[maestria]}</b>{custo.deMaestria && !custo.passiva ? ` (vira passiva em ${MAESTRIAS_FORCA[MAESTRIA_MAXIMA]})` : ''}</span>
                <span>Usos: {Number(reg.usos) || 0}</span>
            </div>
            <div className="forca-tecnica-acoes">
                {!custo.passiva && faixa && (
                    <label className="forca-faixa">
                        <span>Gastar</span>
                        <input type="range" min={custo.min} max={custo.max} step="0.5" value={valorPct} onChange={e => setPct(e.target.value)} aria-label={`Quanto gastar em ${t.nome} (%)`} />
                        <b>{fmtPct(valorPct)}</b>
                    </label>
                )}
                {!custo.passiva && (
                    <button type="button" className="btn-neon combate-btn-mini forca-usar" disabled={!!motivo} title={motivo || `Gastar ${fmtPct(valorPct)} da Força`} aria-label={`Usar ${t.nome}`} onClick={() => usar(id, valorPct)}>🌌 Usar</button>
                )}
                {motivo && !custo.passiva && <span className="forca-motivo">{motivo}</span>}
            </div>
            {isMestre && (
                <div className="forca-mestre-linha">
                    <label className="combate-mini-campo">
                        <span>Maestria</span>
                        <select className="input-neon" value={maestria} onChange={e => atualizar(f => definirMaestria(f, id, e.target.value))} aria-label={`Maestria de ${t.nome}`}>
                            {MAESTRIAS_FORCA.map((m, i) => <option key={m} value={i}>{i} · {m}</option>)}
                        </select>
                    </label>
                    <label className="combate-mini-campo">
                        <span>Custo fixo (%){custo.oposto ? ' · antes do 1,5×' : ''}</span>
                        <input className="input-neon combate-input-curto" type="number" min="0" max="100" placeholder="catálogo" value={conexaoDaForca(ficha).custos[id] ?? ''} onChange={e => atualizar(f => ajustarCustoTecnica(f, id, e.target.value))} aria-label={`Custo fixo de ${t.nome}`} />
                    </label>
                    <button type="button" className="btn-neon combate-btn-mini forca-esquecer" aria-label={`Esquecer ${t.nome}`} onClick={() => { if (window.confirm(`Esquecer ${t.nome}? A maestria, os usos e o custo fixo desta técnica serão apagados.`)) atualizar(f => esquecerTecnica(f, id)); }}>Esquecer</button>
                </div>
            )}
        </li>
    );
}

function Catalogo({ ficha, isMestre, atualizar }) {
    const [lado, setLado] = useState('');
    const [familia, setFamilia] = useState('');
    const [categoria, setCategoria] = useState('');
    const [busca, setBusca] = useState('');
    const [limite, setLimite] = useState(POR_PAGINA);
    const conhecidas = conexaoDaForca(ficha).tecnicas;
    const filtradas = useMemo(() => {
        const b = normalizar(busca.trim());
        return CATALOGO_FORCA.filter(t => (!lado || t.lado === lado)
            && (!familia || (familia === '-' ? !t.familia : t.familia === familia))
            && (!categoria || t.categoria === categoria)
            && (!b || normalizar(`${t.nome} ${t.original} ${t.descricao}`).includes(b)));
    }, [lado, familia, categoria, busca]);
    const mudar = (fn) => (e) => { fn(e.target.value); setLimite(POR_PAGINA); };
    return (
        <Recolhivel className="def-box combate-cartao combate-recolhivel forca-catalogo" resumoClassName="combate-recolhivel-resumo" resumo={<>
            <span className="combate-cartao-titulo">📚 Catálogo da Força</span>
            <span className="combate-resumo-info">{CATALOGO_FORCA.length} técnicas · 3 Lados · {FAMILIAS_FORCA.length} Famílias</span>
        </>}>
            <div className="forca-filtros">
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
            <ul className="forca-catalogo-lista">
                {filtradas.slice(0, limite).map(t => {
                    const conhecida = Object.prototype.hasOwnProperty.call(conhecidas, t.id);
                    const custo = custoDaTecnica(ficha, t.id);
                    return (
                        <li key={t.id} className={`forca-catalogo-item forca-tecnica--${t.lado}`}>
                            <div className="forca-catalogo-texto">
                                <b>{categoriaDaForca(t.categoria)?.icone} {t.nome}</b>{t.original ? <small> ({t.original})</small> : null}
                                <span className="forca-catalogo-info"> · {familiaDaForca(t.familia)?.rotulo || ladoDaForca(t.lado)?.rotulo} · {t.custo ? textoCusto(custo) : 'maestria'}</span>
                                <p>{t.descricao}</p>
                            </div>
                            {conhecida ? <span className="forca-selo">✔ Conhecida</span>
                                : isMestre ? <button type="button" className="btn-neon combate-btn-mini" aria-label={`Ensinar ${t.nome}`} onClick={() => atualizar(f => ensinarTecnica(f, t.id))}>Ensinar</button>
                                    : null}
                        </li>
                    );
                })}
            </ul>
            {filtradas.length === 0 && <p className="combate-nota combate-nota--centro">Nenhuma técnica com esse filtro.</p>}
            {filtradas.length > limite && <button type="button" className="btn-neon combate-btn-mini" onClick={() => setLimite(l => l + POR_PAGINA)}>Mostrar mais ({filtradas.length - limite})</button>}
        </Recolhivel>
    );
}

export default function ForcaPainel({ modo = 'completo' }) {
    const { ficha, updateFicha, nome } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const isMestre = useStore(s => s.isMestre);
    const atualizar = useCallback((fn) => { updateFicha(fn); callSave(); }, [updateFicha, callSave]);
    const usar = useCallback((id, pct) => {
        let resultado = null;
        updateFicha(f => { resultado = usarTecnicaDaForca(f, id, pct); });
        callSave();
        if (resultado && resultado.ok) {
            try { enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `${nome || 'Alguém'} ${resultado.texto}` }); } catch (e) { /* sem Feed: o gasto vale mesmo assim */ }
        }
    }, [updateFicha, callSave, nome]);

    if (!ficha) return null;
    const conexao = conexaoDaForca(ficha);
    const max = maximoForca(ficha);
    const atual = atualForca(ficha);
    const pctBarra = max > 0 ? Math.max(0, Math.min(100, (atual / max) * 100)) : 0;
    const conhecidas = Object.keys(conexao.tecnicas).filter(id => tecnicaDaForca(id));
    const lado = ladoDaForca(conexao.lado);

    if (!conexao.acesso && !isMestre) {
        return <p className="combate-nota combate-nota--centro forca-sem-acesso">Sem conexão com a Força. Só o Mestre libera.</p>;
    }

    return (
        <div className={`forca-painel forca-painel--${modo}`}>
            <section className="def-box combate-cartao forca-topo">
                <div className="combate-cartao-cabeca">
                    <h3 className="combate-cartao-titulo">🌌 Conexão com a Força</h3>
                    <span className={`forca-lado forca-lado--${conexao.lado}`}>{lado?.icone} {lado?.rotulo}</span>
                </div>
                <div className="forca-barra" role="meter" aria-label="Força" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pctBarra)}>
                    <div className="forca-barra-cheio" style={{ width: `${pctBarra}%` }} />
                    <span className="forca-barra-texto">{fmtPct(Math.round(pctBarra * 10) / 10)} da Força</span>
                </div>
                <p className="combate-nota">Volta inteira no descanso e no fim da luta. Técnica do Lado oposto custa 1,5×; as Neutras custam o normal para todos.</p>
                {isMestre && modo === 'completo' && (
                    <div className="forca-mestre-linha">
                        <label className="combate-check">
                            <input type="checkbox" checked={conexao.acesso} onChange={e => atualizar(f => definirAcessoForca(f, e.target.checked))} /> Conexão com a Força liberada
                        </label>
                        <label className="combate-mini-campo">
                            <span>Lado</span>
                            <select className="input-neon" value={conexao.lado} onChange={e => atualizar(f => definirLadoForca(f, e.target.value))} aria-label="Lado da Força">
                                {LADOS_FORCA.map(l => <option key={l.id} value={l.id}>{l.icone} {l.rotulo}</option>)}
                            </select>
                        </label>
                    </div>
                )}
                {isMestre && !conexao.acesso && <p className="combate-nota">Esta ficha ainda não tem conexão com a Força: o jogador não vê esta página.</p>}
            </section>

            <section className="def-box combate-cartao forca-conhecidas">
                <h3 className="combate-cartao-titulo">✨ Técnicas conhecidas ({conhecidas.length})</h3>
                {conhecidas.length === 0
                    ? <p className="combate-nota">{isMestre ? 'Ensine técnicas pelo Catálogo abaixo.' : 'Nenhuma técnica ainda: o Mestre ensina pelo Catálogo.'}</p>
                    : <ul className="forca-lista">{conhecidas.map(id => <CartaoTecnica key={id} id={id} ficha={ficha} isMestre={isMestre && modo === 'completo'} atualizar={atualizar} usar={usar} />)}</ul>}
            </section>

            {modo === 'completo' && <Catalogo ficha={ficha} isMestre={isMestre} atualizar={atualizar} />}
        </div>
    );
}
