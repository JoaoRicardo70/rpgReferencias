import React, { useState, useCallback, useEffect } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { TIPOS_AO_ACERTAR, PERCENTUAIS_NO_ALVO, FATOR_CURA_MIN, FATOR_CURA_MAX, MODOS_AO_ACERTAR, ENERGIAS_AO_ACERTAR, ATRIBUTOS_DEBUFF_AO_ACERTAR, LIMITE_DURACAO_DEBUFF, LIMITE_AO_ACERTAR, normalizarAoAcertar, lerFatorCura } from '../../core/aoAcertar';
import { lerAlvoDeEditor, acharAlvoParaGravar } from './alvoDeEditor';

const ROTULO_ATRIBUTO_DEBUFF = { evasiva: 'Evasiva (CA)', resistencia: 'Resistência (CA/save)', acerto: 'Acerto', cd: 'CD das habilidades' };

// 💚 Lista de "o que acontece com quem acertou" (core/aoAcertar.js): cura ou energia, valor fixo / % do atual / % do máximo.
// `onChange` grava na hora (selects, caixas, +/remover); `onDigitar` só atualiza a lista local enquanto se digita um valor (campo vazio
// ou '5,' não pode fazer a linha sumir); o valor é gravado ao sair do campo (onBlur).
export function ListaAoAcertar({ lista, onChange, onDigitar }) {
    const itens = Array.isArray(lista) ? lista : [];
    const alterar = (i, patch) => onChange(itens.map((e, j) => (j === i ? { ...e, ...patch } : e)));
    const digitar = (i, campo, valor) => (onDigitar || onChange)(itens.map((e, j) => (j === i ? { ...e, [campo]: valor } : e)));
    return (
        <div className="estados-golpe-lista">
            {itens.map((e, i) => (
                <div key={i} className="estados-golpe-linha">
                    <select className="input-neon" aria-label="O que acontece" value={e.tipo} onChange={ev => alterar(i, ev.target.value === 'reduzirCuraAlvo' ? { tipo: 'reduzirCuraAlvo', fator: lerFatorCura(e.fator) ?? 0.5, duracao: e.duracao ?? 1 } : { tipo: ev.target.value })}>
                        {TIPOS_AO_ACERTAR.map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
                    </select>
                    {(e.tipo === 'energiaAtacante' || e.tipo === 'drenarEnergiaAlvo') && (
                        <select className="input-neon" aria-label={e.tipo === 'drenarEnergiaAlvo' ? 'Energia drenada do alvo' : 'Energia restaurada'} value={e.energia || 'mana'} onChange={ev => alterar(i, { energia: ev.target.value })}>
                            {ENERGIAS_AO_ACERTAR.map(k => <option key={k} value={k}>{k}</option>)}
                        </select>
                    )}
                    {e.tipo === 'drenarEnergiaAlvo' && (
                        <label className="estados-golpe-check" title="Quem acertou recebe exatamente o que saiu do alvo (no máximo o que ele tinha)."><input type="checkbox" checked={!!e.roubar} onChange={ev => alterar(i, { roubar: ev.target.checked })} /> rouba p/ mim</label>
                    )}
                    {e.tipo === 'reduzirCuraAlvo' ? (
                        <label className="estados-golpe-check">cura x <input className="input-neon estados-golpe-num" type="number" min={FATOR_CURA_MIN} max={FATOR_CURA_MAX} step="0.05" aria-label="Fator da cura do alvo" title="0.5 = a cura do alvo cai pela metade; 0.33 = 1/3" value={e.fator ?? 0.5} onChange={ev => digitar(i, 'fator', ev.target.value)} onBlur={() => onChange(itens)} /></label>
                    ) : (
                    <input className="input-neon estados-golpe-num" type="number" min="0" aria-label="Valor" title={e.tipo === 'estenderDebuffAlvo' ? 'Quantos turnos a mais ganham os estados negativos e buffs negativos com prazo que o alvo já tinha (1 a 20)' : e.tipo === 'debuffAlvo' ? 'Quantos pontos o alvo perde (ex.: 3 = -3)' : 'Valor fixo na escala exibida (como o Dano) ou a porcentagem'} value={e.valor} onChange={ev => digitar(i, 'valor', ev.target.value)} onBlur={() => onChange(itens)} />
                    )}
                    {e.tipo !== 'debuffAlvo' && e.tipo !== 'reduzirCuraAlvo' && e.tipo !== 'estenderDebuffAlvo' && !PERCENTUAIS_NO_ALVO[e.tipo] && (
                        <select className="input-neon" aria-label="Como o valor é medido" value={e.modo} onChange={ev => alterar(i, { modo: ev.target.value })}>
                            {MODOS_AO_ACERTAR.map(m => <option key={m.id} value={m.id}>{m.rotulo}</option>)}
                        </select>
                    )}
                    {PERCENTUAIS_NO_ALVO[e.tipo] && <span className="estados-golpe-check">{e.tipo === 'executarAlvo' ? '% da Vida máxima ou menos' : '% do dano causado'}</span>}
                    {e.tipo === 'reduzirCuraAlvo' && (
                        <label className="estados-golpe-check">por <input className="input-neon estados-golpe-num" type="number" min="1" max={LIMITE_DURACAO_DEBUFF} aria-label="Duração em turnos do alvo" title="Turnos do alvo" value={e.duracao ?? 1} onChange={ev => digitar(i, 'duracao', ev.target.value)} onBlur={() => onChange(itens)} /> turno(s)</label>
                    )}
                    {e.tipo === 'debuffAlvo' && (
                        <>
                            <select className="input-neon" aria-label="O que o debuff reduz" value={e.atributo || 'evasiva'} onChange={ev => alterar(i, { atributo: ev.target.value })}>
                                {ATRIBUTOS_DEBUFF_AO_ACERTAR.map(a => <option key={a} value={a}>{ROTULO_ATRIBUTO_DEBUFF[a]}</option>)}
                            </select>
                            <label className="estados-golpe-check">por <input className="input-neon estados-golpe-num" type="number" min="1" max={LIMITE_DURACAO_DEBUFF} aria-label="Duração em turnos do alvo" title="Turnos do alvo" value={e.duracao ?? 3} onChange={ev => digitar(i, 'duracao', ev.target.value)} onBlur={() => onChange(itens)} /> turno(s)</label>
                            <label className="estados-golpe-check" title="Cada golpe soma um debuff novo; sem isto, golpes seguidos só renovam o prazo."><input type="checkbox" checked={!!e.empilha} onChange={ev => alterar(i, { empilha: ev.target.checked })} /> empilha</label>
                            {e.empilha && (
                                <label className="estados-golpe-check" title="Teto do acúmulo, em pontos (ex.: 15 com 5 por golpe = para em -15). Vazio = sem teto.">teto <input className="input-neon estados-golpe-num" type="number" min="0" aria-label="Teto do acúmulo do debuff" value={e.maximo ?? ''} onChange={ev => digitar(i, 'maximo', ev.target.value)} onBlur={() => onChange(itens)} /></label>
                            )}
                        </>
                    )}
                    <label className="estados-golpe-check"><input type="checkbox" checked={!!e.apenasCritico} onChange={ev => alterar(i, { apenasCritico: ev.target.checked })} /> só em crítico</label>
                    <button type="button" className="descricoes-ataque-remover" aria-label="Remover efeito ao acertar" onClick={() => onChange(itens.filter((_, j) => j !== i))}>✖</button>
                </div>
            ))}
            {itens.length < LIMITE_AO_ACERTAR && (
                <button type="button" className="descricoes-ataque-adicionar" onClick={() => onChange([...itens, { tipo: 'curarAtacante', modo: 'percMax', valor: 5 }])}>+ Ao acertar</button>
            )}
        </div>
    );
}

// Editor no card de um item da ficha (Poder ou Técnica elemental): grava direto nele. colecao: 'poderes' | 'ataquesElementais' | 'inventario'.
export default function AoAcertarEditor({ colecao, itemId }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const [aberto, setAberto] = useState(false);
    const item = lerAlvoDeEditor(ficha, colecao, itemId, 'base');
    // Lista em edição (inclui linhas com valor ainda incompleto); volta ao que está na ficha quando ela muda por fora.
    const [local, setLocal] = useState(() => (item && Array.isArray(item.aoAcertar) ? item.aoAcertar : []));
    const chaveFicha = `${itemId}|${JSON.stringify((item && item.aoAcertar) || [])}`;
    useEffect(() => { setLocal(item && Array.isArray(item.aoAcertar) ? item.aoAcertar : []); }, [chaveFicha]); // eslint-disable-line react-hooks/exhaustive-deps

    const gravar = useCallback((valor) => {
        setLocal(valor);
        // A lista editada fica como o usuário digitou (valor em texto) até salvar: normaliza só o que vai para a ficha.
        updateFicha((f) => {
            const alvo = acharAlvoParaGravar(f, colecao, itemId, 'base');
            if (!alvo) return;
            const limpa = normalizarAoAcertar(valor);
            if (limpa.length > 0) alvo.aoAcertar = limpa; else delete alvo.aoAcertar;
        });
        callSave();
    }, [updateFicha, callSave, colecao, itemId]);

    if (!item) return null;
    const lista = local;

    return (
        <div className="descricoes-ataque estados-golpe">
            <button type="button" className="descricoes-ataque-titulo" aria-expanded={aberto} onClick={() => setAberto(a => !a)}>
                💚 Ao acertar {lista.length > 0 ? `(${lista.length})` : ''} {aberto ? '▲' : '▼'}
            </button>
            {aberto && (
                <div className="descricoes-ataque-corpo">
                    <p className="descricoes-ataque-dica">O que acontece quando este golpe atinge um alvo e causa Dano, com alvo marcado. Em quem acertou (💚 🔋): vale uma vez por golpe, mesmo em área, e nunca passa do máximo. No alvo (🕳️ ⬇️ 🩹): vale em cada alvo atingido, só se for um personagem com ficha (entidades do Mapa não têm).</p>
                    <ListaAoAcertar lista={lista} onChange={gravar} onDigitar={setLocal} />
                </div>
            )}
        </div>
    );
}
