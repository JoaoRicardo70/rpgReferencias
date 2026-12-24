import React, { useMemo, useState, useCallback } from 'react';
import useStore from '../../stores/useStore';
import { salvarCaminhosDoCenario } from '../../services/firebase-sync';
import { infoCategoriaPoder } from '../../core/categoriasPoder';
import { listaDeContadores } from '../../core/contadores';
import {
    opcoesDeOrigem, valorDaOrigem, normalizarOrigem, normalizarRequisitos, requisitoDaOrigem, mesmoRequisito,
    descreverRequisito, requisitoAtendido, tiposArmaDaMesa, tiposArmaExtra, normalizarNomeTipoArma,
    LIMITE_REQUISITOS, LIMITE_TIPOS_ARMA_MESA, armaEspiritualDisponivel, semAcento,
} from '../../core/requisitosHabilidade';

const rotuloCategoria = (c) => (infoCategoriaPoder(c) || {}).nome || '';

// 🌳 Origem (de onde nasce) e Requisitos (o que precisa para ligar/usar) de uma Habilidade ou Técnica.
// Controlado: `origem`/`requisitos` vêm do formulário de quem usa; `chaveAtual` ('poder:12' / 'tecnica:5') tira o próprio item
// (e as filhas dele) das opções de origem, para não criar ciclo.
const TIPOS_NOVO = [
    { id: 'poder', rotulo: 'Habilidade / Forma / Poder ligado' },
    { id: 'tecnica', rotulo: 'Técnica Elemental equipada' },
    { id: 'armaTipo', rotulo: 'Tipo de arma na mão' },
    { id: 'desarmado', rotulo: 'Estar desarmado' },
    { id: 'arma', rotulo: 'Uma arma específica equipada' },
    { id: 'pacto', rotulo: 'Pacto sincronizado' },
    { id: 'contador', rotulo: 'Contador da ficha (mínimo)' },
];

const lista = (v) => Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []);
// O item já exige ESTE (chaveAtual) ligado? Então este não pode exigir ele: um travaria o outro para sempre.
const exigeAtual = (item, chaveAtual) => !!chaveAtual && normalizarRequisitos(item && item.requisitos).some(r => r.tipo === 'ligado' && `${r.ref.tipo}:${r.ref.id}` === chaveAtual);

export default function OrigemRequisitosCampos({ ficha, chaveAtual = '', origem, setOrigem, requisitos, setRequisitos }) {
    const cenario = useStore(s => s.cenario);
    const isMestre = useStore(s => s.isMestre);
    const reqs = useMemo(() => normalizarRequisitos(requisitos), [requisitos]);
    const opcoes = useMemo(() => opcoesDeOrigem(ficha, chaveAtual, (c) => rotuloCategoria(c) || 'Habilidades'), [ficha, chaveAtual]);
    const grupos = useMemo(() => {
        const m = new Map();
        opcoes.forEach(o => { if (!m.has(o.grupo)) m.set(o.grupo, []); m.get(o.grupo).push(o); });
        return [...m.entries()];
    }, [opcoes]);
    const valorOrigem = valorDaOrigem(origem, ficha);
    const reqDaOrigem = requisitoDaOrigem(origem);
    const exigeOrigem = !!reqDaOrigem && reqs.some(r => mesmoRequisito(r, reqDaOrigem));

    const [tipoNovo, setTipoNovo] = useState('poder');
    const [refNova, setRefNova] = useState('');
    const [tiposArmaNovos, setTiposArmaNovos] = useState([]);
    const [nomeTipoMesa, setNomeTipoMesa] = useState('');
    const [minimo, setMinimo] = useState('1');
    const tiposArma = useMemo(() => tiposArmaDaMesa(cenario), [cenario]);
    const cheio = reqs.length >= LIMITE_REQUISITOS;

    const mudarOrigem = useCallback((valor) => {
        const escolhida = opcoes.find(o => o.valor === valor);
        const nova = escolhida ? normalizarOrigem(escolhida.origem) : null;
        // Troca o requisito "a origem ligada": sai o da antiga; entra o da nova (por padrão exige; desmarcar é uma escolha).
        let lista2 = reqs.filter(r => !(reqDaOrigem && mesmoRequisito(r, reqDaOrigem)));
        const reqNova = requisitoDaOrigem(nova);
        if (reqNova && (exigeOrigem || !valorOrigem) && lista2.length < LIMITE_REQUISITOS) lista2 = [...lista2, reqNova];
        setOrigem(nova);
        setRequisitos(lista2);
    }, [opcoes, reqs, reqDaOrigem, exigeOrigem, valorOrigem, setOrigem, setRequisitos]);

    const alternarExigeOrigem = useCallback((marcado) => {
        if (!reqDaOrigem) return;
        if (marcado) { if (!exigeOrigem && !cheio) setRequisitos([...reqs, reqDaOrigem]); }
        else setRequisitos(reqs.filter(r => !mesmoRequisito(r, reqDaOrigem)));
    }, [reqDaOrigem, exigeOrigem, cheio, reqs, setRequisitos]);

    const remover = useCallback((i) => setRequisitos(reqs.filter((_, j) => j !== i)), [reqs, setRequisitos]);

    const montarNovo = () => {
        switch (tipoNovo) {
            case 'poder': case 'tecnica': return refNova ? { tipo: 'ligado', ref: { tipo: tipoNovo, id: refNova } } : null;
            case 'armaTipo': return tiposArmaNovos.length ? { tipo: 'armaTipo', valores: tiposArmaNovos } : null;
            case 'desarmado': return { tipo: 'desarmado' };
            case 'arma': return refNova ? { tipo: 'arma', id: refNova } : null;
            case 'pacto': return refNova ? { tipo: 'pacto', id: refNova } : null;
            case 'contador': return refNova ? { tipo: 'contador', id: refNova, minimo } : null;
            default: return null;
        }
    };
    const novo = montarNovo();
    const repetido = !!novo && reqs.some(r => mesmoRequisito(r, novo));
    // "Desarmado" junto de uma arma nunca valeria: avisa em vez de deixar montar um requisito impossível.
    const contraditorio = !!novo && ((novo.tipo === 'desarmado' && reqs.some(r => r.tipo === 'armaTipo' || r.tipo === 'arma')) || ((novo.tipo === 'armaTipo' || novo.tipo === 'arma') && reqs.some(r => r.tipo === 'desarmado')));
    const adicionar = () => {
        if (!novo || repetido || contraditorio || cheio) return;
        setRequisitos([...reqs, novo]);
        setRefNova(''); setTiposArmaNovos([]); setMinimo('1');
    };

    const itensDoTipo = useMemo(() => {
        if (tipoNovo === 'poder') return lista(ficha && ficha.poderes).filter(p => p && p.id !== undefined && `poder:${p.id}` !== chaveAtual && !exigeAtual(p, chaveAtual)).map(p => ({ id: String(p.id), nome: p.nome || 'Sem nome', grupo: rotuloCategoria(p.categoria) || 'Habilidades' }));
        if (tipoNovo === 'tecnica') return lista(ficha && ficha.ataquesElementais).filter(t => t && t.id !== undefined && `tecnica:${t.id}` !== chaveAtual && !exigeAtual(t, chaveAtual)).map(t => ({ id: String(t.id), nome: t.nome || 'Sem nome', grupo: 'Técnicas' }));
        if (tipoNovo === 'arma') {
            const armas = lista(ficha && ficha.inventario).filter(i => i && (i.tipo === 'arma' || (i.tipo === 'artefato' && i.armaTipo))).map(i => ({ id: String(i.id), nome: i.nome || 'Arma', grupo: 'Armas' }));
            const ea = armaEspiritualDisponivel(ficha);
            return ea ? [...armas, { id: String(ea.id), nome: ea.nome, grupo: 'Armas' }] : armas;
        }
        if (tipoNovo === 'pacto') return lista(ficha && ficha.seresSelados).filter(s => s && s.id !== undefined).map(s => ({ id: String(s.id), nome: `Pacto com ${s.nome || 'o ser'}`, grupo: 'Pactos' }));
        if (tipoNovo === 'contador') return listaDeContadores(ficha).filter(c => c.id).map(c => ({ id: String(c.id), nome: c.nome || 'Contador', grupo: 'Contadores' }));
        return [];
    }, [tipoNovo, ficha, chaveAtual]);

    const alternarTipoArma = (id) => setTiposArmaNovos(atual => atual.some(v => semAcento(v) === semAcento(id)) ? atual.filter(v => semAcento(v) !== semAcento(id)) : [...atual, id]);

    // 🛠️ Só o Mestre cria tipos de arma novos (valem para a mesa toda: cenario.tiposArmaExtra).
    const extras = tiposArmaExtra(cenario);
    const criarTipoMesa = () => {
        const nome = normalizarNomeTipoArma(nomeTipoMesa);
        if (!nome) return;
        if (tiposArma.some(t => semAcento(t.id) === semAcento(nome))) { alert(`"${nome}" já existe.`); return; }
        if (extras.length >= LIMITE_TIPOS_ARMA_MESA) { alert(`A mesa já tem ${LIMITE_TIPOS_ARMA_MESA} tipos criados.`); return; }
        Promise.resolve(salvarCaminhosDoCenario({ tiposArmaExtra: [...extras.map(t => t.id), nome] })).then(ok => { if (ok === false) alert('Não foi possível gravar o tipo novo.'); });
        setNomeTipoMesa('');
    };
    const apagarTipoMesa = (id) => {
        if (!window.confirm(`Apagar o tipo "${id}" da mesa? Armas e requisitos que já usam ele continuam com o nome.`)) return;
        Promise.resolve(salvarCaminhosDoCenario({ tiposArmaExtra: extras.map(t => t.id).filter(v => v !== id) })).catch(() => {});
    };

    return (
        <div className="origem-req">
            <label className="grimorio-form-campo grimorio-form-span-tudo">
                <span className="grimorio-form-rotulo">Nasce de (origem)</span>
                <select value={valorOrigem} onChange={e => mudarOrigem(e.target.value)} aria-label="Origem">
                    <option value="">Nada (Habilidade própria)</option>
                    {grupos.map(([grupo, itens]) => (
                        <optgroup key={grupo} label={grupo}>
                            {itens.map(o => <option key={o.valor} value={o.valor}>{o.nome}</option>)}
                        </optgroup>
                    ))}
                    {valorOrigem && !opcoes.some(o => o.valor === valorOrigem) && <option value={valorOrigem}>(origem que não existe mais)</option>}
                </select>
                <span className="grimorio-form-dica">Só organiza: ela aparece dentro da origem na Árvore do Grimório.</span>
            </label>
            {reqDaOrigem && (
                <label className="origem-req-exige">
                    <input type="checkbox" checked={exigeOrigem} onChange={e => alternarExigeOrigem(e.target.checked)} disabled={!exigeOrigem && cheio} />
                    Só funciona com a origem {reqDaOrigem.tipo === 'pacto' ? 'sincronizada' : reqDaOrigem.tipo === 'arma' ? 'equipada' : 'ligada'}
                </label>
            )}

            <div className="origem-req-lista" role="group" aria-label="Requisitos">
                <span className="grimorio-form-rotulo">Requisitos para usar ({reqs.length}/{LIMITE_REQUISITOS})</span>
                {reqs.length === 0 && <p className="grimorio-form-dica">Sem requisitos: pode ser usada a qualquer momento.</p>}
                {reqs.map((r, i) => (
                    <div key={i} className={`origem-req-item${requisitoAtendido(ficha, r) ? ' ok' : ''}`}>
                        <span>{requisitoAtendido(ficha, r) ? '✅' : '⛔'} {descreverRequisito(ficha, r, cenario)}</span>
                        <button type="button" className="btn-neon btn-red grimorio-btn grimorio-btn--sm" onClick={() => remover(i)} aria-label={`Tirar o requisito ${descreverRequisito(ficha, r, cenario)}`}>✖</button>
                    </div>
                ))}
            </div>

            {!cheio && (
                <div className="origem-req-novo">
                    <select value={tipoNovo} onChange={e => { setTipoNovo(e.target.value); setRefNova(''); setTiposArmaNovos([]); }} aria-label="Tipo de requisito">
                        {TIPOS_NOVO.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
                    </select>
                    {(tipoNovo === 'poder' || tipoNovo === 'tecnica' || tipoNovo === 'arma' || tipoNovo === 'pacto' || tipoNovo === 'contador') && (
                        <select value={refNova} onChange={e => setRefNova(e.target.value)} aria-label="Qual">
                            <option value="">{itensDoTipo.length ? 'Escolha...' : 'Nada para escolher na ficha'}</option>
                            {itensDoTipo.map(o => <option key={o.id} value={o.id}>{tipoNovo === 'poder' ? `${o.nome} (${o.grupo})` : o.nome}</option>)}
                        </select>
                    )}
                    {tipoNovo === 'contador' && (
                        <label className="origem-req-tipo">pelo menos
                            <input className="hab-form-curto" type="number" min="1" max="9999" value={minimo} onChange={e => setMinimo(e.target.value)} aria-label="Valor mínimo do contador" />
                        </label>
                    )}
                    {tipoNovo === 'armaTipo' && (
                        <div className="origem-req-tipos" role="group" aria-label="Tipos de arma (qualquer um serve)">
                            {tiposArma.map(t => (
                                <label key={t.id} className="origem-req-tipo">
                                    <input type="checkbox" checked={tiposArmaNovos.some(v => semAcento(v) === semAcento(t.id))} onChange={() => alternarTipoArma(t.id)} />
                                    {t.rotulo}
                                </label>
                            ))}
                        </div>
                    )}
                    <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm" onClick={adicionar} disabled={!novo || repetido || contraditorio}>+ Adicionar requisito</button>
                    {repetido && <span className="grimorio-form-dica">Esse requisito já está na lista.</span>}
                    {contraditorio && <span className="grimorio-form-dica">"Desarmado" não combina com exigir arma.</span>}
                </div>
            )}

            {isMestre && tipoNovo === 'armaTipo' && (
                <div className="origem-req-mesa">
                    <span className="grimorio-form-rotulo">Tipos de arma da mesa (só o Mestre)</span>
                    <div className="origem-req-novo">
                        <input type="text" maxLength={30} placeholder="Novo tipo (ex: Tridente)" value={nomeTipoMesa} onChange={e => setNomeTipoMesa(e.target.value)} aria-label="Nome do tipo de arma novo" />
                        <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm" onClick={criarTipoMesa} disabled={!normalizarNomeTipoArma(nomeTipoMesa)}>+ Criar tipo</button>
                    </div>
                    {extras.length > 0 && (
                        <div className="origem-req-tipos">
                            {extras.map(t => <button key={t.id} type="button" className="btn-neon grimorio-btn grimorio-btn--sm" onClick={() => apagarTipoMesa(t.id)} title="Apagar este tipo">{t.rotulo} ✖</button>)}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
