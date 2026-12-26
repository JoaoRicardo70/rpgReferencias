import React, { useState, useCallback, useMemo } from 'react';
import { getBuffs } from '../../core/attributes';
import { capturarMaximosAtuais, rescalarVitaisProporcional, getTetoExibidoComFator } from '../../core/vitals';
import { getRegeneracaoManualPct, limitarRegeneracaoPct } from '../../core/regeneracao';
import { ATRIBUTO_OPTIONS, STATS, ENERGIAS } from '../ficha/FichaFormContext';
import { useFichaAtiva, useCallSaveAtivo } from './FichaAlvoContext';
import useStore from '../../stores/useStore';
import { decomporPoder, fmtMult } from '../../core/decomposicaoPoder';

// ⚙️ AJUSTES DA FICHA (página 7 da Ficha Definitiva): os editores "crus" que só existiam na aba
// antiga de Ficha — Editor de Atributos (Base / Mult Base / Regeneração) e Multiplicadores de Poder.
// Lê/grava a ficha ativa (a minha, ou a do personagem que o Mestre está vendo).

// Status (Força/Destreza/...) são gravados 1000x maiores que o número mostrado/editado.
const FATOR_EXIBICAO_STATUS = 1000;

const ESTADO_MULT_VAZIO = { base: 1, potencial: 1, geral: 1, formas: 1, absoluto: 1, unico: '1.0', danoBruto: 0 };
const ROTULO_ATRIBUTO = Object.fromEntries(ATRIBUTO_OPTIONS.map(o => [o.value, o.label]));
const fmt = (n) => (Number.isFinite(Number(n)) ? Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : '—');

// Valores que o painel mostra vindos da ficha (escala de exibição).
function lerAtributo(ficha, selecionado) {
    const k = selecionado === 'todos_status' ? 'forca' : selecionado === 'todas_energias' ? 'mana' : selecionado;
    if (!ficha || !ficha[k]) return { base: 0, mBase: 1, regeneracao: 0 };
    const st = ficha[k];
    const fator = (selecionado === 'todos_status' || STATS.includes(k)) ? FATOR_EXIBICAO_STATUS : 1;
    let teto = 0;
    try { teto = getTetoExibidoComFator(k, ficha); } catch (e) { /* atributo sem teto */ }
    return { base: (st.base || 0) / fator, mBase: st.mBase || 1, regeneracao: Math.round(getRegeneracaoManualPct(st, teto) * 100) / 100 };
}
const lerMultiplicadores = (ficha) => {
    const d = (ficha && ficha.dano) || {};
    return { base: d.mBase ?? 1, potencial: d.mPotencial ?? 1, geral: d.mGeral ?? 1, formas: d.mFormas ?? 1, absoluto: d.mAbsoluto ?? 1, unico: d.mUnico ?? '1.0', danoBruto: d.danoBruto ?? 0 };
};
const mesmoValor = (a, b) => String(a ?? '') === String(b ?? '');
// Só os campos que a pessoa tocou ficam guardados no painel; o resto vem sempre da ficha ao vivo. Assim um turno que
// regenera ou o sync do Mestre não apagam o que está sendo digitado, e salvar não desfaz o que mudou por fora em outro campo.
// Voltar ao valor gravado tira o campo das edições (deixa de ser "tocado" e volta a seguir a ficha ao vivo).
const comEdicao = (prev, campo, valor, gravado) => {
    const n = { ...prev };
    if (mesmoValor(valor, gravado[campo])) delete n[campo]; else n[campo] = valor;
    return n;
};
const temMudanca = (edicoes, gravado) => Object.keys(edicoes).some(k => !mesmoValor(edicoes[k], gravado[k]));

// Mult Único: vírgula SEPARA valores (2,3 = ×2 e ×3), igual a core/poder.js; decimal usa ponto (1.5).
function textoUnico(valor) {
    const partes = String(valor ?? '').split(',').map(v => parseFloat(v.trim())).filter(n => Number.isFinite(n) && n > 0);
    if (partes.length === 0) return 'Vírgula separa valores (2,3 = ×2 e ×3). Decimal com ponto: 1.5.';
    const total = partes.reduce((a, n) => a * n, 1);
    return `${partes.map(n => `×${fmtMult(n)}`).join(' · ')} = ×${fmtMult(total)} (vírgula separa; decimal com ponto: 1.5)`;
}

const NEUTRO = { mult: 1, div: 1, pct: 100, menos: 0 };
const ehNeutra = (e) => e.modo !== 'base' && Math.abs(Number(e.valor) - NEUTRO[e.modo]) < 1e-12;
function valorEtapa(e, isMestre) {
    if (e.id === 'divisor' && !isMestre) return 'do Mestre'; // o valor do Divisor é do Mestre (no Scouter também só ele vê)
    if (e.modo === 'base') return fmtMult(e.valor);
    if (e.modo === 'div') return `÷${fmtMult(e.valor)}`;
    if (e.modo === 'pct') return `${fmtMult(e.valor)}%`;
    if (e.modo === 'menos') return `−${fmtMult(e.valor)}%`;
    return `×${fmtMult(e.valor)}`;
}

// 🧮 De onde vem o Poder Calculado: as mesmas etapas do Scouter (core/decomposicaoPoder.js), com as fontes de cada grupo.
function DecomposicaoPoder({ ficha }) {
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);
    const isMestre = useStore(s => s.isMestre);
    const d = useMemo(() => decomporPoder(ficha, divisorPoderMesa), [ficha, divisorPoderMesa]);
    const ativas = d.etapas.filter(e => !ehNeutra(e) && e.id !== 'escala');
    const neutras = d.etapas.filter(e => ehNeutra(e));
    return (
        <section className="ajustes-bloco ajustes-cartao ajustes-decomposicao" aria-labelledby="ajustes-decomp-titulo">
            <h2 id="ajustes-decomp-titulo" className="ajustes-titulo">🧮 De onde vem o seu Poder</h2>
            <p className="ajustes-explica">O mesmo cálculo do Scouter, etapa por etapa. Aqui só se lê: os campos editáveis estão acima, e os Ganhos e o Divisor ficam com o Mestre.</p>
            <ol className="ajustes-etapas">
                {ativas.map(e => (
                    <li key={e.id} className={`ajustes-etapa ajustes-etapa--${e.modo}`} data-etapa={e.id}>
                        <div className="ajustes-etapa-linha">
                            <span className="ajustes-etapa-nome">{e.rotulo}</span>
                            <b className="ajustes-etapa-valor">{valorEtapa(e, isMestre)}</b>
                        </div>
                        {e.fontes && e.fontes.length > 0 ? (
                            <details className="ajustes-etapa-fontes">
                                <summary>{e.explica} ({e.fontes.length} fonte{e.fontes.length === 1 ? '' : 's'})</summary>
                                <ul>{e.fontes.map((f, i) => <li key={i}>{f.nome}: <b>{f.modo === 'mult' ? `×${fmtMult(f.valor)}` : `${f.valor >= 0 ? '+' : ''}${fmtMult(f.valor)}`}</b></li>)}</ul>
                            </details>
                        ) : <span className="ajustes-etapa-explica">{e.id === 'divisor' && !isMestre ? 'Ajuste de escala definido pelo Mestre.' : e.explica}</span>}
                    </li>
                ))}
            </ol>
            {!d.produtoConfere && <p className="ajustes-nota" role="note">⚠️ Nesta ficha os valores estão no limite do cálculo: as etapas acima são aproximadas, o número final é o do Scouter.</p>}
            {neutras.length > 0 && <p className="ajustes-nota">Sem efeito agora: {neutras.map(e => e.rotulo).join(', ')}.</p>}
            <p className="ajustes-poder-final">= Poder Calculado <b>{Number(d.poderGlobal || 0).toLocaleString('pt-BR')}</b> <span>(÷{fmtMult(d.etapas.find(e => e.id === 'escala')?.valor)} de escala, o mesmo número do Scouter)</span></p>
        </section>
    );
}

// Aviso de mudança não salva + Desfazer (volta ao que está gravado na ficha).
function AvisoAlterado({ ativo, onDesfazer }) {
    // A região fica sempre montada: o leitor de tela anuncia quando o texto aparece.
    return (
        <div className="ajustes-alterado" role="status">
            {ativo && <>
                <span>● Alterações não salvas</span>
                <button type="button" className="ajustes-desfazer" onClick={onDesfazer}>↺ Desfazer</button>
            </>}
        </div>
    );
}

// Mostra o quanto de buff a Classe/itens/etc. já somam naquele campo ("(Buff: +0.50)").
function Buff({ valor, ativo }) {
    if (!ativo) return null;
    return <span className="ajustes-buff">(Buff: +{Number(valor).toFixed(2)})</span>;
}

function EditorAtributos({ ficha, updateFicha, callSave }) {
    const [selecionado, setSelecionado] = useState('forca');
    const [edicoes, setEdicoes] = useState({});
    const [salvo, setSalvo] = useState(false);
    const gravado = lerAtributo(ficha, selecionado);
    const campos = { ...gravado, ...edicoes };
    const alterado = temMudanca(edicoes, gravado);

    const trocarAtributo = useCallback((e) => { setSelecionado(e.target.value); setEdicoes({}); }, []);
    const alterarCampo = useCallback((campo, valor) => { setEdicoes(prev => comEdicao(prev, campo, valor, lerAtributo(ficha, selecionado))); }, [ficha, selecionado]);
    const desfazer = useCallback(() => setEdicoes({}), []);

    const salvar = useCallback(() => {
        let alvos;
        if (selecionado === 'todos_status') alvos = [...STATS];
        else if (selecionado === 'todas_energias') alvos = [...ENERGIAS];
        else alvos = [selecionado];
        const fator = (selecionado === 'todos_status' || STATS.includes(selecionado)) ? FATOR_EXIBICAO_STATUS : 1;
        // parseFloat + arredondar: um Status de 1,5 (1500 gravado) não vira mais 1.
        const v = { base: Math.round((parseFloat(campos.base) || 0) * fator), mBase: parseFloat(campos.mBase) || 1, regen: limitarRegeneracaoPct(campos.regeneracao) };
        updateFicha((f) => {
            const vitais = alvos.filter(c => ['vida', 'mana', 'aura', 'chakra', 'corpo', 'pontosVitais', 'pontosMortais'].includes(c));
            // Guarda o "atual" proporcional: editar a Base nunca zera a Vida/Energia que sobrou.
            const antes = vitais.length > 0 ? capturarMaximosAtuais(f, vitais) : null;
            alvos.forEach(c => {
                if (!f[c]) f[c] = {};
                f[c].base = v.base; f[c].mBase = v.mBase; f[c].regeneracaoPct = v.regen; f[c].regeneracao = 0;
            });
            if (vitais.length > 0) rescalarVitaisProporcional(f, antes, vitais);
        });
        callSave();
        setEdicoes({});
        setSalvo(true);
        setTimeout(() => setSalvo(false), 2000);
    }, [selecionado, campos, updateFicha, callSave]);

    const chaveBuff = selecionado === 'todos_status' ? 'forca' : selecionado === 'todas_energias' ? 'mana' : selecionado;
    const buffs = ficha ? getBuffs(ficha, chaveBuff) : null;
    const emLote = selecionado === 'todos_status' ? STATS : selecionado === 'todas_energias' ? ENERGIAS : null;

    return (
        <section className="ajustes-bloco ajustes-cartao">
            <h2 className="ajustes-titulo">📐 Editor de Atributos</h2>
            <select className="ajustes-input ajustes-seletor" value={selecionado} onChange={trocarAtributo} aria-label="Atributo a editar">
                {ATRIBUTO_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
            {emLote
                ? <p className="ajustes-nota">Salva de uma vez em {emLote.length} atributos: {emLote.map(c => ROTULO_ATRIBUTO[c] || c).join(', ')}. Os campos mostram os valores de {ROTULO_ATRIBUTO[chaveBuff] || chaveBuff}.</p>
                : <p className="ajustes-resumo"><span>Gravado:</span> <b>Base {fmt(gravado.base)}</b> · <b>Mult ×{fmt(gravado.mBase)}</b> · <b>Regen {fmt(gravado.regeneracao)}%</b></p>}
            <div className="ajustes-grade">
                <label className={`ajustes-campo${!mesmoValor(campos.base, gravado.base) ? ' ajustes-campo--mudou' : ''}`}>Base
                    <input className="ajustes-input" type="number" step="any" value={campos.base} onChange={e => alterarCampo('base', e.target.value)} />
                </label>
                <label className={`ajustes-campo${!mesmoValor(campos.mBase, gravado.mBase) ? ' ajustes-campo--mudou' : ''}`}>Mult Base {buffs && <Buff valor={buffs.mbase} ativo={buffs._hasBuff.mbase} />}
                    <input className="ajustes-input" type="number" step="0.01" value={campos.mBase} onChange={e => alterarCampo('mBase', e.target.value)} />
                </label>
                <label className={`ajustes-campo${!mesmoValor(campos.regeneracao, gravado.regeneracao) ? ' ajustes-campo--mudou' : ''}`}>Regeneração (% do máx./turno)
                    <input className="ajustes-input" type="number" min="0" max="100" step="0.1" value={campos.regeneracao} onChange={e => alterarCampo('regeneracao', e.target.value)} />
                </label>
            </div>
            <AvisoAlterado ativo={alterado} onDesfazer={desfazer} />
            <button type="button" className={`ajustes-salvar${alterado ? ' ajustes-salvar--pendente' : ''}`} onClick={salvar}>{salvo ? 'SALVO COM SUCESSO!' : 'SALVAR ATRIBUTOS'}</button>
        </section>
    );
}

function MultiplicadoresPoder({ ficha, updateFicha, callSave }) {
    const [edicoes, setEdicoes] = useState({});
    const [salvo, setSalvo] = useState(false);
    const gravado = ficha ? lerMultiplicadores(ficha) : ESTADO_MULT_VAZIO;
    const mult = { ...gravado, ...edicoes };
    const alterado = temMudanca(edicoes, gravado);

    const alterar = useCallback((campo, valor) => { setEdicoes(prev => comEdicao(prev, campo, valor, ficha ? lerMultiplicadores(ficha) : ESTADO_MULT_VAZIO)); }, [ficha]);
    const desfazer = useCallback(() => setEdicoes({}), []);
    // Destaca o que foge do neutro (×1 / +0): bate o olho e vê o que está mexendo no Poder.
    const classeCampo = (campo, neutro) => `ajustes-campo${!mesmoValor(mult[campo], gravado[campo]) ? ' ajustes-campo--mudou' : ''}${Number(gravado[campo]) !== neutro && gravado[campo] !== '' ? ' ajustes-campo--ativo' : ''}`;

    const salvar = useCallback(() => {
        updateFicha((f) => {
            if (!f.dano) f.dano = {};
            f.dano.mBase = parseFloat(mult.base) || 1.0; f.dano.mPotencial = parseFloat(mult.potencial) || 1.0; f.dano.mGeral = parseFloat(mult.geral) || 1.0;
            f.dano.mFormas = parseFloat(mult.formas) || 1.0; f.dano.mAbsoluto = parseFloat(mult.absoluto) || 1.0; f.dano.mUnico = mult.unico || '1.0';
            f.dano.danoBruto = parseFloat(mult.danoBruto) || 0;
        });
        callSave();
        setEdicoes({});
        setSalvo(true);
        setTimeout(() => setSalvo(false), 2000);
    }, [mult, updateFicha, callSave]);

    // Sem o Grimório (ignorarPoderes): só o que entra no Poder Calculado (core/poder.js).
    const buffs = ficha ? getBuffs(ficha, 'dano', false, false, true) : { _hasBuff: {}, munico: [], fontesMgeral: [] };

    return (
        <section className="ajustes-bloco ajustes-cartao">
            <h2 className="ajustes-titulo">💥 Multiplicadores de Poder</h2>
            {/* ⚖️ Não multiplicam mais o dano: só o Poder Calculado, que decide o dano pela Disputa de Poder. */}
            <details className="ajustes-ajuda">
                <summary>ℹ️ Como funcionam</summary>
                <p className="ajustes-explica">Estes multiplicadores não multiplicam o dano: entram só no <strong>Poder Calculado</strong> do Scouter. No combate o dano é ajustado pela <strong>Disputa de Poder</strong>. Mult Base, Geral e Absoluto são grupos que <strong>somam</strong>: o total é 1 + a soma das fontes (o manual 2 sozinho dá ×3; 1 é neutro). O Mult Formas manual entra como valor − 1, o Mult Potencial multiplica direto e o Mult Único <strong>multiplica</strong> cada fonte. O quadro "De onde vem o seu Poder" mostra o total real de cada um. Os campos com borda acesa estão fora do neutro (×1, ou +0 no Dano Bruto).</p>
            </details>
            <div className="ajustes-grade">
                <label className={classeCampo('base', 1)}>Mult Base <Buff valor={buffs.mbase} ativo={buffs._hasBuff.mbase} />
                    <input className="ajustes-input" type="number" step="0.01" value={mult.base} onChange={e => alterar('base', e.target.value)} />
                </label>
                <label className={classeCampo('potencial', 1)}>Mult Potencial
                    <input className="ajustes-input" type="number" step="0.01" value={mult.potencial} onChange={e => alterar('potencial', e.target.value)} />
                </label>
                <label className={classeCampo('geral', 1)}>Mult Geral <Buff valor={buffs.mgeral} ativo={buffs._hasBuff.mgeral} />
                    <input className="ajustes-input" type="number" step="0.01" value={mult.geral} onChange={e => alterar('geral', e.target.value)} />
                </label>
                <label className={classeCampo('formas', 1)}>Mult Formas <Buff valor={buffs.mformas} ativo={buffs._hasBuff.mformas} />
                    <input className="ajustes-input" type="number" step="0.01" value={mult.formas} onChange={e => alterar('formas', e.target.value)} />
                </label>
                <label className={classeCampo('absoluto', 1)}>Mult Absoluto <Buff valor={buffs.mabs} ativo={buffs._hasBuff.mabs} />
                    <input className="ajustes-input" type="number" step="0.01" value={mult.absoluto} onChange={e => alterar('absoluto', e.target.value)} />
                </label>
                <label className={classeCampo('unico', 1)}>Mult Único {buffs.munico.length > 0 && <span className="ajustes-buff">(Buff: x{buffs.munico.join(' e x')})</span>}
                    <input className="ajustes-input" type="text" value={mult.unico} onChange={e => alterar('unico', e.target.value)} aria-describedby="ajustes-unico-dica" />
                    <span id="ajustes-unico-dica" className="ajustes-origem">{textoUnico(mult.unico)}</span>
                </label>
            </div>
            {buffs.fontesMgeral && buffs.fontesMgeral.length > 0 && (
                <details className="ajustes-origem">
                    <summary>🔍 Origem dos Buffs do Mult Geral ({buffs.fontesMgeral.length})</summary>
                    {buffs.fontesMgeral.map((fonte, i) => <span key={i}>• {fonte}</span>)}
                </details>
            )}
            <label className={`${classeCampo('danoBruto', 0)} ajustes-campo-largo`}>Dano Bruto Adicional (+) (acumulado de Anomalias)
                <input className="ajustes-input" type="number" step="0.01" value={mult.danoBruto} onChange={e => alterar('danoBruto', e.target.value)} />
                <span className="ajustes-origem">Soma-se à energia gasta nos ataques disparados pelo Grimório. O Ataque do combate usa o Dano Bruto dos itens e técnicas equipados.</span>
            </label>
            <AvisoAlterado ativo={alterado} onDesfazer={desfazer} />
            <button type="button" className={`ajustes-salvar${alterado ? ' ajustes-salvar--pendente' : ''}`} onClick={salvar}>{salvo ? 'SALVO COM SUCESSO!' : 'SALVAR MULTIPLICADORES'}</button>
        </section>
    );
}

// 🔋 Capacidade rara (Poderes, Infinities, Singularidades): liberada pelo Mestre na ficha. Habilidades podem ser
// conjuradas "como Poder" (0% de energia gasta, benefício de um Custo maior, ver core/custoPoder.js).
function CapacidadesEspeciais({ ficha, updateFicha, callSave }) {
    const isMestre = useStore(s => s.isMestre);
    const liberado = !!ficha?.combate?.conjuraComoPoder;
    const alternar = useCallback((e) => {
        if (!isMestre) return; // só o Mestre libera (o jogador vê o estado)
        const liberado = e.target.checked;
        updateFicha((f) => { if (!f.combate) f.combate = {}; f.combate.conjuraComoPoder = liberado; });
        callSave();
    }, [isMestre, updateFicha, callSave]);

    return (
        <section className="ajustes-bloco ajustes-cartao">
            <h2 className="ajustes-titulo">🔋 Conjurar como Poder <span className={`ajustes-estado${liberado ? ' ajustes-estado--ativo' : ''}`}>{liberado ? 'Liberado' : 'Bloqueado'}</span></h2>
            <p className="ajustes-explica">Capacidade rara, vinda de Poderes, Infinities e Singularidades, e <strong>liberada pelo Mestre</strong>. Com ela, Habilidades e Técnicas Elementais podem ser conjuradas <strong>sem gastar energia (0%)</strong>, recebendo o benefício de um Custo maior (dentro da margem da habilidade) com Mana, Aura e Chakra somando no Poder do golpe. Cada habilidade pode ser vetada no próprio cadastro.</p>
            <label className="ajustes-campo como-poder-permissao">
                <span><input type="checkbox" checked={liberado} onChange={alternar} disabled={!isMestre} /> Liberado para este personagem</span>
                {!isMestre && <span className="ajustes-nota">Só o Mestre pode liberar ou bloquear.</span>}
            </label>
        </section>
    );
}

export default function AjustesPanel() {
    const { ficha, updateFicha, nome } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    if (!ficha) return null;

    return (
        <div className="ajustes-painel">
            <header className="ajustes-cabecalho">
                <h1 className="ajustes-titulo-pagina">⚙️ Ajustes da Ficha</h1>
                <p className="ajustes-subtitulo">Números crus da ficha: Base e Mult dos atributos, multiplicadores do Poder Calculado e o que o Mestre libera.</p>
            </header>
            {/* key = personagem: na Troca Rápida do Mestre o editor recomeça limpo (uma edição pendente nunca cai em outra ficha). */}
            <EditorAtributos key={`attr-${nome}`} ficha={ficha} updateFicha={updateFicha} callSave={callSave} />
            <MultiplicadoresPoder key={`mult-${nome}`} ficha={ficha} updateFicha={updateFicha} callSave={callSave} />
            <DecomposicaoPoder ficha={ficha} />
            <CapacidadesEspeciais ficha={ficha} updateFicha={updateFicha} callSave={callSave} />
        </div>
    );
}
