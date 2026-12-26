import React, { useCallback, useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import Recolhivel from '../shared/Recolhivel';
import {
    CATALOGO_FORCA, LADOS_FORCA, FAMILIAS_FORCA, CATEGORIAS_FORCA, tecnicaDaForca, familiaDaForca, ladoDaForca, categoriaDaForca,
} from '../../core/forcaCatalogo';
import {
    MAESTRIA_MAXIMA, nomeMaestria, conexaoDaForca, maximoForca, atualForca, custoDaTecnica, motivoSemUsar, usarTecnicaDaForca,
    definirAcessoForca, definirAfinidade, ensinarTecnica, esquecerTecnica, definirMaestria, ajustarCustoTecnica, maestriaDe,
    estadosDaTecnica, definirEstadosTecnica,
} from '../../core/forca';
import { ListaAplicaEstados } from '../shared/EstadosGolpeEditor';
import { aplicarEfeitosDaHabilidade } from '../../services/habilidadesEfeitos';
import { nomeDoEstado, iconeDoEstado } from '../../core/condicoes';
import { rotuloDoTeste } from '../../core/listaDeTestes';
import { aplicarVisaoEnganada, ehNomeFantasma } from '../../core/ilusoes';
import { ocultoPara } from '../../core/invocacao';
import { idAlvoPersonagem } from '../../core/alvoCombate';
import useCegueira, { useNomeNaTela } from '../shared/useCegueira';

// 🌌 A Força: barra, afinidade com cada Lado, técnicas conhecidas (com maestria e Usar) e o catálogo para o Mestre ensinar.
// modo 'completo' (Grimório > Elementos, Capítulo 14) mostra tudo; modo 'combate' (Ficha, pág. VIII) só o necessário para usar.
const normalizar = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const fmtPct = (v) => `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
const textoCusto = (c) => (!c ? '—' : c.passiva ? 'Passiva (0%)' : c.min === c.max ? fmtPct(c.min) : `${fmtPct(c.min)} a ${fmtPct(c.max)}`);
const POR_PAGINA = 30;

// 🩸 Resumo de um estado da técnica: "🩸 Sangrando ×2 · ⏳ 3 turnos · teste de Constituição CD 15".
function textoEstado(e) {
    const partes = [`${iconeDoEstado(e.id)} ${nomeDoEstado(e.id)}${e.stacks > 1 ? ` ×${e.stacks}` : ''}`];
    if (e.duracao !== undefined && e.duracao !== null && e.duracao !== '') partes.push(`⏳ ${e.duracao}${/^\d+$/.test(String(e.duracao)) ? (Number(e.duracao) === 1 ? ' turno' : ' turnos') : ''}`);
    if (e.teste) partes.push(`teste de ${rotuloDoTeste(e.teste.atributo)} ${e.teste.contra ? `contra ${rotuloDoTeste(e.teste.contra)}` : `CD ${e.teste.cd}`}`);
    return partes.join(' · ');
}

// Quem pode ser alvo de uma técnica com estados: as mesmas regras do Usar das Habilidades (components/poderes/UsoDireto.jsx):
// sem quem está oculto no Mapa, sem quem uma ilusão escondeu e, cego, só o vulto mirado.
function useAlvosDaForca(nome) {
    const personagens = useStore(s => s.personagens);
    const cenario = useStore(s => s.cenario);
    const isMestre = useStore(s => s.isMestre);
    const meuNome = useStore(s => s.meuNome);
    const alvoSelecionado = useStore(s => s.alvoSelecionado);
    const cegueira = useCegueira();
    return useMemo(() => {
        const cenaId = (cenario && cenario.ativa) || 'default';
        const visiveis = aplicarVisaoEnganada(personagens || {}, { ilusoes: cenario && cenario.ilusoes, meuNome, cenaId, personagens, isMestre }) || {};
        const outros = Object.keys(visiveis).filter(n => n && n !== nome && visiveis[n] && !ehNomeFantasma(n)
            && !ocultoPara({ nome: n, ficha: visiveis[n], tokensOcultos: cenario && cenario.tokensOcultos, isMestre, meuNome }))
            .sort((a, b) => a.localeCompare(b, 'pt-BR'));
        if (cegueira !== null && cegueira < 2) return outros.filter(n => cegueira === 1 && alvoSelecionado === idAlvoPersonagem(n));
        return outros;
    }, [personagens, cenario, isMestre, meuNome, alvoSelecionado, cegueira, nome]);
}

function CartaoTecnica({ id, ficha, isMestre, atualizar, usar, alvosPossiveis = [] }) {
    const t = tecnicaDaForca(id);
    const custo = custoDaTecnica(ficha, id);
    const [pct, setPct] = useState(() => (custo ? custo.min : 0));
    const [mirando, setMirando] = useState(false); // escolhendo os alvos dos estados
    const [escolhidos, setEscolhidos] = useState([]);
    const nomeNaTela = useNomeNaTela(); // cego: "vulto" em vez do nome (como no Usar das Habilidades)
    if (!t || !custo) return null;
    const maestria = maestriaDe(ficha, id);
    const reg = conexaoDaForca(ficha).tecnicas[id] || {};
    const familia = familiaDaForca(t.familia);
    const categoria = categoriaDaForca(t.categoria);
    const faixa = custo.max > custo.min;
    const valorPct = Math.round(Math.min(custo.max, Math.max(custo.min, Number(pct) || custo.min)) * 100) / 100; // step livre: o máximo da faixa é alcançável
    const motivo = motivoSemUsar(ficha, id, valorPct);
    const estados = estadosDaTecnica(ficha, id);
    const alternarAlvo = (n) => setEscolhidos(l => (l.includes(n) ? l.filter(x => x !== n) : [...l, n]));
    const clicarUsar = () => {
        if (estados.length === 0) { usar(id, valorPct, []); return; }
        setEscolhidos(l => l.filter(n => alvosPossiveis.includes(n)));
        setMirando(true);
    };
    const validos = escolhidos.filter(n => alvosPossiveis.includes(n)); // quem sumiu da vista com o seletor aberto não recebe
    const confirmar = (alvos) => { usar(id, valorPct, alvos); setMirando(false); setEscolhidos([]); };
    return (
        <li className={`forca-tecnica forca-tecnica--${t.lado}${custo.passiva ? ' forca-tecnica--passiva' : ''}`}>
            <div className="forca-tecnica-cabeca">
                <span className="forca-tecnica-nome">{categoria?.icone} {t.nome}</span>
                <span className="forca-tecnica-custo">{textoCusto(custo)}{!custo.passiva && custo.fator > 1.0001 ? ` · afinidade ${Math.round(custo.afinidade)}% (×${custo.fator.toLocaleString('pt-BR', { maximumFractionDigits: 2 })})` : ''}</span>
            </div>
            <p className="forca-tecnica-desc">{t.descricao}</p>
            <div className="forca-tecnica-meta">
                <span>{ladoDaForca(t.lado)?.icone} {familia ? `${familia.icone} ${familia.rotulo}` : ladoDaForca(t.lado)?.rotulo}</span>
                <span>Maestria: <b>{nomeMaestria(maestria)} · {maestria}%</b>{custo.deMaestria && !custo.passiva ? ' (vira passiva em 100%)' : ''}</span>
                <span>Usos: {Number(reg.usos) || 0}</span>
            </div>
            <div className="forca-mini-barra" role="meter" aria-label={`Maestria de ${t.nome}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={maestria}><span style={{ width: `${maestria}%` }} /></div>
            {estados.length > 0 && (
                <ul className="forca-tecnica-estados" aria-label={`Estados de ${t.nome}`}>
                    {estados.map((e, i) => <li key={i}>{textoEstado(e)}</li>)}
                </ul>
            )}
            <div className="forca-tecnica-acoes">
                {!custo.passiva && faixa && (
                    <label className="forca-faixa">
                        <span>Gastar</span>
                        <input type="range" min={custo.min} max={custo.max} step="any" value={valorPct} onChange={e => setPct(e.target.value)} aria-label={`Quanto gastar em ${t.nome} (%)`} />
                        <b>{fmtPct(valorPct)}</b>
                    </label>
                )}
                {!custo.passiva && (
                    <button type="button" className="btn-neon combate-btn-mini forca-usar" disabled={!!motivo || mirando} title={motivo || `Gastar ${fmtPct(valorPct)} da Força`} aria-label={`Usar ${t.nome}`} onClick={clicarUsar}>🌌 Usar</button>
                )}
                {motivo && !custo.passiva && <span className="forca-motivo">{motivo}</span>}
            </div>
            {mirando && (
                <fieldset className="forca-alvos">
                    <legend>🎯 Em quem {t.nome} acerta?</legend>
                    {alvosPossiveis.length === 0
                        ? <p className="combate-nota">Ninguém à vista para receber os estados.</p>
                        : alvosPossiveis.map(n => (
                            <label key={n} className="combate-check"><input type="checkbox" checked={escolhidos.includes(n)} onChange={() => alternarAlvo(n)} /> {nomeNaTela(n)}</label>
                        ))}
                    <div className="forca-alvos-acoes">
                        <button type="button" className="btn-neon combate-btn-mini" disabled={validos.length === 0 || !!motivo} onClick={() => confirmar(validos)} aria-label={`Confirmar ${t.nome}`}>Confirmar ({validos.length})</button>
                        <button type="button" className="btn-neon combate-btn-mini" disabled={!!motivo} onClick={() => confirmar([])} title="Gasta a Força sem aplicar os estados (errou, ou o alvo não está na lista)">Usar sem alvo</button>
                        <button type="button" className="btn-neon combate-btn-mini" onClick={() => { setMirando(false); setEscolhidos([]); }}>Cancelar</button>
                    </div>
                </fieldset>
            )}
            {isMestre && (
                <div className="forca-mestre-linha">
                    <label className="combate-mini-campo forca-ajuste">
                        <span>Maestria (%)</span>
                        <span className="forca-ajuste-linha">
                            <input type="range" min="0" max={MAESTRIA_MAXIMA} step="1" value={maestria} onChange={e => atualizar(f => definirMaestria(f, id, e.target.value))} aria-label={`Ajustar maestria de ${t.nome}`} />
                            <input className="input-neon combate-input-curto" type="number" min="0" max={MAESTRIA_MAXIMA} value={maestria} onChange={e => { if (e.target.value !== '') atualizar(f => definirMaestria(f, id, e.target.value)); }} aria-label={`Maestria de ${t.nome} (%)`} />
                        </span>
                    </label>
                    <label className="combate-mini-campo">
                        <span>Custo fixo (%){custo.fator > 1.0001 ? ' · antes da afinidade' : ''}</span>
                        <input className="input-neon combate-input-curto" type="number" min="0" max="100" placeholder="catálogo" value={conexaoDaForca(ficha).custos[id] ?? ''} onChange={e => atualizar(f => ajustarCustoTecnica(f, id, e.target.value))} aria-label={`Custo fixo de ${t.nome}`} />
                    </label>
                    <details className="forca-estados-editor">
                        <summary>🩸 Estados (debuffs){estados.length ? ` (${estados.length})` : ''}</summary>
                        <p className="combate-nota">O que {t.nome} aplica em quem ela atinge. Ao Usar, o jogador escolhe os alvos e cada um pode resistir com o teste.</p>
                        <ListaAplicaEstados lista={estados} semCritico onChange={(l) => atualizar(f => definirEstadosTecnica(f, id, l))} />
                    </details>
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
    const alvosPossiveis = useAlvosDaForca(nome);
    // Gasta a Força e, se a técnica tem estados e alguém foi escolhido, aplica neles (teste de resistência, imunidade e regra de PvP
    // iguais às Habilidades: services/habilidadesEfeitos.js).
    const usar = useCallback((id, pct, alvos = []) => {
        let resultado = null;
        let estados = [];
        updateFicha(f => { resultado = usarTecnicaDaForca(f, id, pct); estados = estadosDaTecnica(f, id); });
        callSave();
        if (!resultado || !resultado.ok) return;
        const partes = [`${nome || 'Alguém'} ${resultado.texto}`];
        let textoMestre = '';
        if (estados.length > 0 && alvos.length > 0) {
            try {
                const t = tecnicaDaForca(id);
                const efeitos = aplicarEfeitosDaHabilidade({ hab: { nome: t ? t.nome : id, tipo: 'ativa', estados }, poder: null, alvos, usuario: { nome, updateFicha, salvar: callSave } });
                partes.push(...efeitos.textos);
                textoMestre = (efeitos.textosMestre || []).join(' · ');
            } catch (e) {
                console.error('Estados da técnica da Força falharam', e);
                partes.push('⚠️ Não consegui aplicar os estados: aplique à mão.');
            }
        }
        try { enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: partes.join(' · '), ...(textoMestre ? { textoMestre } : {}) }); } catch (e) { /* sem Feed: o gasto vale mesmo assim */ }
    }, [updateFicha, callSave, nome]);

    if (!ficha) return null;
    const conexao = conexaoDaForca(ficha);
    const max = maximoForca(ficha);
    const atual = atualForca(ficha);
    const pctBarra = max > 0 ? Math.max(0, Math.min(100, (atual / max) * 100)) : 0;
    const conhecidas = Object.keys(conexao.tecnicas).filter(id => tecnicaDaForca(id));

    if (!conexao.acesso && !isMestre) {
        return <p className="combate-nota combate-nota--centro forca-sem-acesso">Sem conexão com a Força. Só o Mestre libera.</p>;
    }

    return (
        <div className={`forca-painel forca-painel--${modo}`}>
            <section className="def-box combate-cartao forca-topo">
                <h3 className="combate-cartao-titulo">🌌 Conexão com a Força</h3>
                <div className="forca-barra" role="meter" aria-label="Força" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pctBarra)}>
                    <div className="forca-barra-cheio" style={{ width: `${pctBarra}%` }} />
                    <span className="forca-barra-texto">{fmtPct(Math.round(pctBarra * 10) / 10)} da Força</span>
                </div>
                {/* ☯️ Afinidade com cada Lado: dá para ter os três altos. Muda o custo (100% = normal, 0% = 1,5×); só o Mestre ajusta. */}
                <div className="forca-afinidades">
                    {LADOS_FORCA.map(l => {
                        const pct = conexao.afinidades[l.id];
                        const editar = isMestre && modo === 'completo';
                        return (
                            <div key={l.id} className={`forca-afinidade forca-afinidade--${l.id}`}>
                                <span className="forca-afinidade-nome">{l.icone} {l.rotulo}</span>
                                <div className="forca-mini-barra" role="meter" aria-label={`Afinidade com ${l.rotulo}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${pct}%` }} /></div>
                                {editar
                                    ? <input className="input-neon combate-input-curto" type="number" min="0" max="100" value={pct} onChange={e => { if (e.target.value !== '') atualizar(f => definirAfinidade(f, l.id, e.target.value)); }} aria-label={`Afinidade com ${l.rotulo} (%)`} />
                                    : <b className="forca-afinidade-pct">{pct}%</b>}
                            </div>
                        );
                    })}
                </div>
                <p className="combate-nota">Volta inteira no descanso e no fim da luta. A afinidade com o Lado da técnica muda o custo: 100% = normal, 0% = 1,5×.</p>
                {isMestre && modo === 'completo' && (
                    <div className="forca-mestre-linha">
                        <label className="combate-check">
                            <input type="checkbox" checked={conexao.acesso} onChange={e => atualizar(f => definirAcessoForca(f, e.target.checked))} /> Conexão com a Força liberada
                        </label>
                    </div>
                )}
                {isMestre && !conexao.acesso && <p className="combate-nota">Esta ficha ainda não tem conexão com a Força: o jogador não vê esta página.</p>}
            </section>

            <section className="def-box combate-cartao forca-conhecidas">
                <h3 className="combate-cartao-titulo">✨ Técnicas conhecidas ({conhecidas.length})</h3>
                {conhecidas.length === 0
                    ? <p className="combate-nota">{isMestre ? (modo === 'combate' ? 'Ensine técnicas no Grimório › Elementos, Capítulo 14 (A Força).' : 'Ensine técnicas pelo Catálogo abaixo.') : 'Nenhuma técnica ainda: o Mestre ensina pelo Catálogo.'}</p>
                    : <ul className="forca-lista">{conhecidas.map(id => <CartaoTecnica key={id} id={id} ficha={ficha} isMestre={isMestre && modo === 'completo'} atualizar={atualizar} usar={usar} alvosPossiveis={alvosPossiveis} />)}</ul>}
            </section>

            {modo === 'completo' && <Catalogo ficha={ficha} isMestre={isMestre} atualizar={atualizar} />}
        </div>
    );
}
