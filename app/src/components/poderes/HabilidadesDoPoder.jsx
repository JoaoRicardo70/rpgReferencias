import React, { useCallback, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import useGastarAcao from '../../hooks/useGastarAcao';
import { enviarParaFeed } from '../../services/firebase-sync';
import { registrarGastoDeEnergia } from '../../core/zenkaiMedicao';
import { ENERGIAS_CUSTO, lerCustosPorTurno } from '../../core/custoPorTurno';
import { PERIODOS_DE_USO } from '../../core/usosPoder';
import { GenjutsuCampos } from '../shared/GenjutsuEditor';
import ImportarHabilidades from './ImportarHabilidades';
import EfeitosHabilidadeCampos, { efeitosParaFormulario } from './EfeitosHabilidadeCampos';
import { aplicarEfeitosDaHabilidade, habilidadeAgride, motivoNaoAgredir } from '../../services/habilidadesEfeitos';
import { aplicarVisaoEnganada, ehNomeFantasma } from '../../core/ilusoes';
import {
    listarHabilidades, normalizarHabilidade, motivoNaoPodeUsar, usarHabilidade, descreverLimites, rolarDados, habilidadeEhSecreta, normalizarDados,
    temEfeitosAutomaticos, precisaDeAlvos, maximoDeAlvos, normalizarValorDano,
    TIPOS_HABILIDADE, LIMITE_HABILIDADES, LIMITE_NOME_HABILIDADE, LIMITE_DESCRICAO_HABILIDADE, LIMITE_EFEITO_MESA
} from '../../core/habilidadesPoder';
import useCegueira, { useNomeNaTela, mascararNomesAgora } from '../shared/useCegueira';
import { idAlvoPersonagem } from '../../core/alvoCombate';

const VAZIA = { id: '', nome: '', descricao: '', tipo: 'acao', dados: '', custoValor: '', custoModo: 'fixo', custoEnergia: 'mana', usosMax: '', usosPor: 'descanso', recargaTurnos: '', efeitoMesa: '', semPoderLigado: false, secreta: false, genjutsu: null, ...efeitosParaFormulario({}) };

const paraFormulario = (h) => {
    const custo = Array.isArray(h.custo) ? h.custo[0] : h.custo;
    return {
        ...VAZIA, ...h, dados: h.dados || '', efeitoMesa: h.efeitoMesa || '', usosMax: h.usosMax || '', usosPor: h.usosPor || 'descanso',
        recargaTurnos: h.recargaTurnos || '', custoValor: custo?.valor || '', custoModo: custo?.modo || 'fixo', custoEnergia: custo?.energia || 'mana',
        genjutsu: h.genjutsu || null,
        ...efeitosParaFormulario(h),
    };
};
// Custos além do primeiro (vindos de importação) são mantidos: o formulário só edita o primeiro.
const doFormulario = (f, original) => {
    const extras = original && Array.isArray(original.custo) ? original.custo.slice(1) : [];
    const principal = String(f.custoValor).trim() === '' ? null : { valor: f.custoValor, modo: f.custoModo, energia: f.custoEnergia };
    return normalizarHabilidade({ ...f, custo: principal ? [principal, ...extras] : null });
};

function Formulario({ inicial, onSalvar, onCancelar }) {
    const [f, setF] = useState(inicial);
    const [erro, setErro] = useState('');
    const mudar = (campo, valor) => setF(a => ({ ...a, [campo]: valor }));
    const salvar = () => {
        if (!f.nome.trim()) { setErro('Dê um nome à Habilidade.'); return; }
        if (f.dados.trim() && !normalizarDados(f.dados)) { setErro('Dado inválido: use o formato 1d4 ou 2d6+3.'); return; }
        // Custo inválido seria descartado em silêncio e a Habilidade sairia de graça.
        const custoRuim = String(f.custoValor).trim() === '' ? '' : lerCustosPorTurno({ valor: f.custoValor, modo: f.custoModo, energia: f.custoEnergia }).aviso;
        if (custoRuim) { setErro('Custo inválido: use um número positivo (em % do máximo, até 100).'); return; }
        if (f.tipo !== 'passiva' && String(f.dano.valor).trim() && !normalizarValorDano(f.dano.valor)) { setErro('Dano inválido: use um número (300) ou dados (4d10+20).'); return; }
        onSalvar(f);
    };
    return (
        <div className="hab-form">
            <input className="input-neon hab-form-largo" aria-label="Nome da Habilidade" placeholder="Nome (ex.: Limbo)" maxLength={LIMITE_NOME_HABILIDADE} value={f.nome} onChange={e => mudar('nome', e.target.value)} />
            <textarea className="input-neon hab-form-largo" aria-label="Descrição da Habilidade" placeholder="O que ela é e como funciona" maxLength={LIMITE_DESCRICAO_HABILIDADE} value={f.descricao} onChange={e => mudar('descricao', e.target.value)} />
            <label>Como se usa
                <select className="input-neon" value={f.tipo} onChange={e => mudar('tipo', e.target.value)}>
                    {TIPOS_HABILIDADE.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
                </select>
            </label>
            <label>Dado
                <input className="input-neon hab-form-curto" placeholder="1d4" value={f.dados} onChange={e => mudar('dados', e.target.value)} />
            </label>
            <label>Custo ao usar
                <input className="input-neon hab-form-curto" type="number" min="0" placeholder="0" value={f.custoValor} onChange={e => mudar('custoValor', e.target.value)} />
                <select className="input-neon" aria-label="Modo do custo" value={f.custoModo} onChange={e => mudar('custoModo', e.target.value)}><option value="fixo">fixo</option><option value="percMax">% do máx.</option></select>
                <select className="input-neon" aria-label="Energia do custo" value={f.custoEnergia} onChange={e => mudar('custoEnergia', e.target.value)}>{ENERGIAS_CUSTO.map(k => <option key={k} value={k}>{k}</option>)}</select>
            </label>
            <label>Usos
                <input className="input-neon hab-form-curto" type="number" min="0" placeholder="livre" value={f.usosMax} onChange={e => mudar('usosMax', e.target.value)} />
                <select className="input-neon" aria-label="Quando os usos voltam" value={f.usosPor} onChange={e => mudar('usosPor', e.target.value)}>{PERIODOS_DE_USO.map(p => <option key={p.id} value={p.id}>{p.rotulo}</option>)}</select>
            </label>
            <label>Recarga (turnos)
                <input className="input-neon hab-form-curto" type="number" min="0" placeholder="0" value={f.recargaTurnos} onChange={e => mudar('recargaTurnos', e.target.value)} />
            </label>
            <input className="input-neon hab-form-largo" aria-label="Efeito que o Mestre resolve" placeholder="Efeito que o app não calcula: sai no aviso de uso (com 'Não anunciar', só o Mestre vê)" maxLength={LIMITE_EFEITO_MESA} value={f.efeitoMesa} onChange={e => mudar('efeitoMesa', e.target.value)} />
            <label><input type="checkbox" checked={!!f.semPoderLigado} onChange={e => mudar('semPoderLigado', e.target.checked)} /> Pode ser usada sem ativar o Poder</label>
            <label><input type="checkbox" checked={!!f.secreta} onChange={e => mudar('secreta', e.target.checked)} /> Não anunciar no feed</label>
            <div className="hab-form-largo">
                <GenjutsuCampos
                    valor={f.genjutsu}
                    onChange={g => mudar('genjutsu', g)}
                    rotulo="🌀 Esta Habilidade é um Genjutsu"
                    nota={f.semPoderLigado ? 'A ilusão dura até ser quebrada ou o Mestre encerrar.' : 'A ilusão dura enquanto o Poder ficar ligado.'}
                />
            </div>
            {f.tipo !== 'passiva' && <EfeitosHabilidadeCampos f={f} mudar={mudar} />}
            {erro && <p className="hab-aviso hab-form-largo" role="alert">{erro}</p>}
            <div className="hab-form-largo hab-acoes">
                <button type="button" className="btn-neon btn-green" onClick={salvar}>Salvar Habilidade</button>
                <button type="button" className="btn-neon" onClick={onCancelar}>Cancelar</button>
            </div>
        </div>
    );
}

// ⚡ Habilidades de um Poder (core/habilidadesPoder.js). No Grimório: criar, editar e usar. `somenteUso` (Mapa): só as utilizáveis.
export default function HabilidadesDoPoder({ poderId, somenteUso = false }) {
    const { ficha, updateFicha, nome, souEuMesmo } = useFichaAtiva();
    const personagens = useStore(s => s.personagens);
    const [importando, setImportando] = useState(false);
    const [mirando, setMirando] = useState({ id: '', alvos: [] });
    const callSave = useCallSaveAtivo();
    const gastarAcao = useGastarAcao();
    const cenario = useStore(s => s.cenario);
    const cegueira = useCegueira();
    const nomeNaTela = useNomeNaTela();
    const cenaId = cenario?.ativa || 'default';
    const [aberto, setAberto] = useState(null);
    const [editando, setEditando] = useState(null); // { ...formulário } ou null
    const [aviso, setAviso] = useState({ id: '', texto: '' });
    const trava = useRef({});

    const poder = (ficha?.poderes || []).find(p => p && String(p.id) === String(poderId));
    const todas = listarHabilidades(poder);

    const gravarLista = useCallback((fn) => {
        updateFicha((f) => {
            const p = (f.poderes || []).find(x => x && String(x.id) === String(poderId));
            if (!p) return;
            const lista = fn(listarHabilidades(p));
            if (lista.length) p.habilidades = lista; else delete p.habilidades;
        });
        callSave();
    }, [updateFicha, callSave, poderId]);

    if (!poder) return null;
    const lista = somenteUso ? todas.filter(h => h.tipo !== 'passiva' && (h.semPoderLigado || poder.ativa === true)) : todas;
    if (somenteUso && lista.length === 0) return null;
    const mostrar = somenteUso || (aberto ?? todas.length > 0);

    const salvar = (formulario) => {
        const nova = doFormulario(formulario, todas.find(h => h.id === formulario.id));
        if (!nova) return;
        gravarLista(atual => (atual.some(h => h.id === nova.id) ? atual.map(h => (h.id === nova.id ? nova : h)) : [...atual, nova].slice(0, LIMITE_HABILIDADES)));
        setEditando(null);
    };

    const gravarImportadas = (novas) => {
        gravarLista(atual => [...atual, ...novas].slice(0, LIMITE_HABILIDADES));
        setImportando(false);
        setAberto(true);
    };

    const apagar = (h) => {
        if (!window.confirm(`Apagar a Habilidade "${h.nome}"?`)) return;
        gravarLista(atual => atual.filter(x => x.id !== h.id));
    };

    // Com efeitos automáticos em alvos, primeiro escolhe quem recebe.
    const pedirUso = (h) => {
        if (!precisaDeAlvos(h)) { usar(h, temEfeitosAutomaticos(h) ? [nome] : []); return; }
        const motivo = motivoNaoPodeUsar(ficha, poder, h, { cenaId, cenario });
        if (motivo) { setAviso({ id: h.id, texto: motivo }); return; }
        setAviso({ id: '', texto: '' });
        setMirando({ id: h.id, alvos: [] });
    };
    const marcarAlvo = (h, alvo) => setMirando((m) => {
        if (m.alvos.includes(alvo)) return { ...m, alvos: m.alvos.filter(x => x !== alvo) };
        const max = maximoDeAlvos(h);
        return { ...m, alvos: max === 1 ? [alvo] : (m.alvos.length < max ? [...m.alvos, alvo] : m.alvos) };
    });
    const confirmarAlvos = (h) => {
        const alvos = mirando.alvos;
        // Se o PvP barra todos os alvos, não gasta o uso.
        const motivo = habilidadeAgride(h) && alvos.every(a => motivoNaoAgredir(nome, a)) ? motivoNaoAgredir(nome, alvos[0]) : '';
        if (motivo) { setAviso({ id: h.id, texto: motivo }); return; }
        setMirando({ id: '', alvos: [] });
        usar(h, alvos);
    };
    // O jogador não vê na lista quem está oculto no Mapa nem quem uma ilusão escondeu dele.
    const possiveisAlvos = () => {
        const { isMestre, meuNome, alvoSelecionado } = useStore.getState();
        const visiveis = aplicarVisaoEnganada(personagens || {}, { ilusoes: cenario?.ilusoes, meuNome, cenaId, personagens, isMestre }) || {};
        const ocultos = isMestre ? [] : (cenario?.tokensOcultos || []);
        const outros = Object.keys(visiveis).filter(n => n && n !== nome && visiveis[n] && !ehNomeFantasma(n) && !ocultos.includes(n)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
        // 🕶️ Cego sem distinguir: só eu e o vulto mirado no Mapa (quem não percebe nada não tem vulto).
        if (cegueira !== null && cegueira < 2) return [nome, ...outros.filter(n => cegueira === 1 && alvoSelecionado === idAlvoPersonagem(n))];
        return [nome, ...outros];
    };

    const usar = (h, alvos = []) => {
        const agora = Date.now();
        if (agora - (trava.current[h.id] || 0) < 500) return; // duplo clique não gasta duas vezes
        trava.current[h.id] = agora;
        const motivo = motivoNaoPodeUsar(ficha, poder, h, { cenaId, cenario });
        if (motivo) { setAviso({ id: h.id, texto: motivo }); return; }
        if (!gastarAcao({ tipoAcao: h.tipo })) return;
        let r = null;
        updateFicha((f) => {
            r = usarHabilidade(f, poder.id, h.id, { cenaId, cenario });
            if (r.ok && r.gastos.length > 0 && Number(f.iniciativa) > 0) registrarGastoDeEnergia(f, { drenos: r.gastos });
        });
        if (!r || !r.ok) { setAviso({ id: h.id, texto: r?.motivo || 'Não foi possível usar.' }); return; }
        callSave();
        const rolagem = rolarDados(h.dados);
        const partes = [];
        if (rolagem) partes.push(`🎲 ${rolagem.dados}: ${rolagem.total}`);
        if (h.efeitoMesa) partes.push(`Mestre resolve: ${h.efeitoMesa}`);
        if (r.textoCusto) partes.push(r.textoCusto);
        let textosMestre = [];
        if (temEfeitosAutomaticos(h)) {
            try {
                const efeitos = aplicarEfeitosDaHabilidade({ hab: h, poder, alvos, usuario: { nome, souEuMesmo, updateFicha, salvar: callSave } });
                partes.push(...efeitos.textos);
                textosMestre = efeitos.textosMestre;
            } catch (e) {
                console.error('Efeitos da Habilidade falharam', e);
                partes.push('⚠️ Não consegui aplicar os efeitos: confira os alvos e aplique à mão.');
            }
        }
        const secreta = habilidadeEhSecreta(h);
        // Em segredo a linha vai marcada como privada: só o Mestre a vê no feed (core/dadosMestre.js).
        const linha = [`⚡ ${nome} usou ${h.nome} (${poder.nome})`, ...partes, ...(h.genjutsu ? ['🌀 Genjutsu: aplique em Mestre > Combate > Ilusões'] : [])].join(' · ');
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: linha, ...(textosMestre.length ? { textoMestre: textosMestre.join(' · ') } : {}), ...(secreta ? { privado: true, rotuloPrivado: '🔒 Habilidade em segredo: só o Mestre vê' } : {}) });
        setAviso({ id: h.id, texto: [`✔ Usada${secreta ? ' (só o Mestre foi avisado)' : ''}`, ...partes].join(' · ') });
    };

    return (
        <div className="hab-poder">
            {somenteUso
                ? <div className="hab-titulo">⚡ {poder.nome}</div>
                : <button type="button" className="hab-titulo" aria-expanded={mostrar} onClick={() => setAberto(!mostrar)}>{mostrar ? '▼' : '▶'} ⚡ Habilidades ({todas.length})</button>}
            {mostrar && (
                <>
                    {lista.map((h) => (editando && editando.id === h.id ? (
                        <Formulario key={h.id} inicial={editando} onSalvar={salvar} onCancelar={() => setEditando(null)} />
                    ) : (
                        <div key={h.id} className="hab-item">
                            <div className="hab-cabeca">
                                <strong>{h.nome}</strong>
                                {descreverLimites(ficha, poder, h, cenaId).map(s => <span key={s} className="hab-selo">{s}</span>)}
                                <span className="hab-acoes">
                                    {h.tipo !== 'passiva' && <button type="button" className="btn-neon btn-green" aria-label={`Usar ${h.nome}`} onClick={() => pedirUso(h)}>Usar</button>}
                                    {!somenteUso && <button type="button" className="btn-neon" aria-label={`Editar ${h.nome}`} onClick={() => setEditando(paraFormulario(h))}>Editar</button>}
                                    {!somenteUso && <button type="button" className="btn-neon btn-red" aria-label={`Apagar ${h.nome}`} onClick={() => apagar(h)}>✖</button>}
                                </span>
                            </div>
                            {!somenteUso && h.descricao && <p className="hab-descricao">{h.descricao}</p>}
                            {!somenteUso && h.efeitoMesa && <p className="hab-descricao">🧙 Mestre resolve: {h.efeitoMesa}</p>}
                            {mirando.id === h.id && (
                                <div className="hab-alvos" role="group" aria-label={`Alvos de ${h.nome}`}>
                                    <span className="hab-alvos-rotulo">{maximoDeAlvos(h) === 1 ? 'Quem é o alvo?' : `Alvos (até ${maximoDeAlvos(h)}):`}</span>
                                    {possiveisAlvos().map(n => (
                                        <button key={n} type="button" className={`registro-chip${mirando.alvos.includes(n) ? ' ativo' : ''}`} aria-pressed={mirando.alvos.includes(n)} onClick={() => marcarAlvo(h, n)}>{n === nome ? `${n} (eu)` : nomeNaTela(n)}</button>
                                    ))}
                                    <span className="hab-acoes">
                                        <button type="button" className="btn-neon btn-green" disabled={mirando.alvos.length === 0} onClick={() => confirmarAlvos(h)}>Confirmar</button>
                                        <button type="button" className="btn-neon" onClick={() => setMirando({ id: '', alvos: [] })}>Cancelar</button>
                                    </span>
                                </div>
                            )}
                            {aviso.id === h.id && <p className="hab-aviso" role="status">{mascararNomesAgora(aviso.texto)}</p>}
                        </div>
                    )))}
                    {!somenteUso && (editando && !editando.id ? (
                        <Formulario inicial={editando} onSalvar={salvar} onCancelar={() => setEditando(null)} />
                    ) : (
                        todas.length < LIMITE_HABILIDADES && (
                            <div className="hab-efeitos-linha">
                                <button type="button" className="btn-neon hab-nova" onClick={() => setEditando({ ...VAZIA })}>+ Habilidade</button>
                                <button type="button" className="btn-neon hab-nova" aria-expanded={importando} onClick={() => setImportando(v => !v)}>📋 Importar do texto</button>
                            </div>
                        )
                    ))}
                </>
            )}
            {/* Fora do bloco recolhível: recolher a lista não perde o texto nem a prévia. */}
            {!somenteUso && importando && <ImportarHabilidades poder={poder} onGravar={gravarImportadas} onFechar={() => setImportando(false)} />}
        </div>
    );
}
