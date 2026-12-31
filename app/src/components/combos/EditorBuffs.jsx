import React, { useState, useCallback } from 'react';
import { ATRIBUTOS_AGRUPADOS_SEM_ESTADO, GRUPO_PODER_DIRETO, getPropriedadesDoAtributo } from '../../core/efeitos-constants';
import { PROPRIEDADES_MULTIPLICADOR } from '../../core/multiplicadorComoPoder';
import { normalizarBuff, descreverBuff, LIMITES } from '../../core/combos';
import { ATRIBUTO_DANO_DADOS } from '../../core/danoDados';
import { normalizarQuando } from '../../core/efeitosCondicionais';
import CondicaoDoEfeito from '../shared/CondicaoDoEfeito';
import ValorDoEfeito from '../shared/ValorDoEfeito';
import { trocarEfeito } from '../../core/editarEfeito';

// ⚡ Poder direto só onde o motor o lê (core/poder.js > getPoderDiretoMultiplier): os Buffs da relíquia em uso (comPoderDireto).
// Combos e Suporte não o oferecem (lá ele não faria nada). Só multiplicador: mbase, mgeral, mformas, mabs, munico.
const propriedadesDe = (atributo) => (atributo === 'poder_direto' ? PROPRIEDADES_MULTIPLICADOR : getPropriedadesDoAtributo(atributo));

function buffDePoderDireto(propriedade, valor) {
    const v = parseFloat(String(valor).replace(',', '.'));
    if (!Number.isFinite(v) || !PROPRIEDADES_MULTIPLICADOR.includes(propriedade)) return null;
    if (propriedade === 'munico' && v <= 0) return null;
    return { nome: '', atributo: 'poder_direto', propriedade, valor: Math.round(v * 1000) / 1000 };
}

// Lista de buffs (os mesmos efeitos das Habilidades/Poderes: atributo + propriedade + valor) de um golpe ou de um nível de Follow Up.
export default function EditorBuffs({ buffs, onChange, rotulo = 'Buffs', comPoderDireto = false }) {
    const [atributo, setAtributo] = useState('dano');
    const [propriedade, setPropriedade] = useState('base');
    const [valor, setValor] = useState('');
    // 🎲 Só o bônus de dado de dano (valor "NdM") aceita condição ("Quando") nos buffs de Combo/Suporte.
    const [quando, setQuando] = useState('');
    const ehDado = atributo === ATRIBUTO_DANO_DADOS;
    const propriedades = propriedadesDe(atributo);
    const grupos = comPoderDireto ? [...ATRIBUTOS_AGRUPADOS_SEM_ESTADO, GRUPO_PODER_DIRETO] : ATRIBUTOS_AGRUPADOS_SEM_ESTADO;

    const trocarAtributo = useCallback((novo) => {
        // O dado ("20d6") e o número não se misturam: trocar de um para o outro limpa o valor e a condição digitados.
        if ((novo === ATRIBUTO_DANO_DADOS) !== (atributo === ATRIBUTO_DANO_DADOS)) { setValor(''); setQuando(''); }
        setAtributo(novo);
        const opcoes = propriedadesDe(novo);
        setPropriedade((atual) => (opcoes.includes(atual) ? atual : opcoes[0]));
    }, [atributo]);

    const adicionar = useCallback(() => {
        const condicao = ehDado ? normalizarQuando(quando) : '';
        if (condicao === null) { window.alert('A condição está incompleta: escolha o estado ou informe o número.'); return; }
        const novo = atributo === 'poder_direto'
            ? (comPoderDireto ? buffDePoderDireto(propriedade, valor) : null)
            : normalizarBuff({ atributo, propriedade, valor, ...(condicao ? { quando: condicao } : {}) });
        if (!novo || buffs.length >= LIMITES.buffs) { if (!novo && ehDado) window.alert('Dado de dano inválido: escreva no formato NdM, por exemplo 20d6.'); return; }
        onChange([...buffs, novo]);
        setValor('');
        setQuando('');
    }, [atributo, propriedade, valor, quando, ehDado, buffs, onChange, comPoderDireto]);

    // ✏️ Muda só o valor de um buff já na lista; o que não vale para ele é recusado (false = o campo volta ao que era).
    const trocarValor = useCallback((i, editado) => {
        const novo = editado.atributo === 'poder_direto' ? buffDePoderDireto(editado.propriedade, editado.valor) : normalizarBuff(editado);
        if (!novo) { window.alert('Este valor não serve para este buff. Ele continua como estava.'); return false; }
        onChange(trocarEfeito(buffs, i, { ...buffs[i], ...novo, nome: buffs[i].nome ?? novo.nome }));
        return novo;
    }, [buffs, onChange]);

    return (
        <div className="combo-buffs">
            <span className="combo-rotulo">{rotulo}</span>
            {buffs.length === 0 && <span className="combo-vazio">Nenhum buff.</span>}
            {buffs.map((b, i) => (
                <div key={`${b.atributo}-${b.propriedade}-${i}`} className="combo-buff">
                    <span>{descreverBuff(b)}</span>
                    <ValorDoEfeito efeito={b} onChange={(novo) => trocarValor(i, novo)} />
                    <button type="button" className="combo-mini" aria-label={`Remover buff ${descreverBuff(b)}`} onClick={() => onChange(buffs.filter((_, j) => j !== i))}>✕</button>
                </div>
            ))}
            <div className="combo-buff-novo">
                <select className="input-neon" aria-label="Atributo do buff" value={atributo} onChange={(e) => trocarAtributo(e.target.value)}>
                    {grupos.map(g => (
                        <optgroup key={g.label} label={g.label}>{g.options.map(o => <option key={o} value={o}>{o}</option>)}</optgroup>
                    ))}
                </select>
                <select className="input-neon" aria-label="Propriedade do buff" value={propriedade} onChange={(e) => setPropriedade(e.target.value)}>
                    {propriedades.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
                <input className="input-neon" type={ehDado ? "text" : "number"} step="any" aria-label="Valor do buff" placeholder={ehDado ? "ex.: 20d6" : "valor"} value={valor} onChange={(e) => setValor(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') adicionar(); }} />
                <button type="button" className="btn-neon combo-mini-botao" onClick={adicionar} disabled={valor === '' || buffs.length >= LIMITES.buffs}>➕ Buff</button>
            </div>
            {ehDado && <CondicaoDoEfeito atributo={atributo} propriedade={propriedade} quando={quando} onQuando={setQuando} escopo="" onEscopo={() => {}} />}
        </div>
    );
}
