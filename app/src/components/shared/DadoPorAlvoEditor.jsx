import React, { useCallback, useEffect, useState } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { lerDadoDeDano, formatarDadoDeDano } from '../../core/danoDados';

// 🎯 Dano que cresce com o número de atingidos (core/danoDados.js > dadosPorAlvosAtingidos): em ataque de Área, soma este dado por alvo
// atingido além do primeiro. Grava direto no item da ficha em foco. colecao: 'poderes' | 'ataquesElementais'
export default function DadoPorAlvoEditor({ colecao, itemId }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const item = ((ficha && ficha[colecao]) || []).find(i => i && String(i.id) === String(itemId));
    const atual = lerDadoDeDano(item && item.dadoPorAlvo);
    const salvo = atual ? formatarDadoDeDano(atual) : '';
    const [texto, setTexto] = useState(salvo);
    useEffect(() => { setTexto(salvo); }, [salvo]);

    const gravar = useCallback(() => {
        const limpo = texto.trim();
        const dado = lerDadoDeDano(limpo);
        // Escrito errado volta ao que estava; vazio remove.
        if (limpo && !dado) { setTexto(salvo); return; }
        if ((dado ? formatarDadoDeDano(dado) : '') === salvo) { setTexto(salvo); return; }
        updateFicha((f) => {
            const alvo = (f[colecao] || []).find(i => i && String(i.id) === String(itemId));
            if (!alvo) return;
            if (dado) alvo.dadoPorAlvo = dado; else delete alvo.dadoPorAlvo;
        });
        callSave();
    }, [texto, salvo, updateFicha, callSave, colecao, itemId]);

    if (!item) return null;
    return (
        <div className="estados-golpe-linha">
            <label className="estados-golpe-check" title="Só em ataque de Área: soma este dado por alvo atingido além do primeiro (ex.: 2d6 com 3 atingidos = +4d6 para todos).">
                🎯 Dano extra por alvo além do primeiro
                <input className="input-neon estados-golpe-num" type="text" placeholder="ex.: 2d6" aria-label="Dado extra por alvo atingido além do primeiro" value={texto}
                    onChange={e => setTexto(e.target.value)} onBlur={gravar} onKeyDown={e => { if (e.key === 'Enter') gravar(); }} />
            </label>
        </div>
    );
}
