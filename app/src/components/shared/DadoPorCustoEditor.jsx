import React, { useCallback, useEffect, useState } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { formatarDadoDeDano, normalizarDadoPorCusto } from '../../core/danoDados';
import { getMargemCusto } from '../../core/custoPoder';

// 🔋 Dano que cresce com a energia gasta (core/danoDados.js > dadoPorCusto): soma este dado a cada N% pagos acima do Custo mínimo.
// Grava direto no item da ficha em foco. colecao: 'poderes' | 'ataquesElementais'
export default function DadoPorCustoEditor({ colecao, itemId }) {
    const { ficha, updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const item = ((ficha && ficha[colecao]) || []).find(i => i && String(i.id) === String(itemId));
    const atual = normalizarDadoPorCusto(item && item.dadoPorCusto);
    const dadoSalvo = atual ? formatarDadoDeDano(atual) : '';
    const cadaSalvo = String(atual ? atual.cada : 1);
    const [dado, setDado] = useState(dadoSalvo);
    const [cada, setCada] = useState(cadaSalvo);
    useEffect(() => { setDado(dadoSalvo); setCada(cadaSalvo); }, [dadoSalvo, cadaSalvo]);

    const gravar = useCallback(() => {
        const limpo = dado.trim();
        const novo = limpo ? normalizarDadoPorCusto({ dado: limpo, cada: String(cada).trim() || cadaSalvo }) : null;
        // Escrito errado volta ao que estava; dado vazio remove.
        if (limpo && !novo) { setDado(dadoSalvo); setCada(cadaSalvo); return; }
        if ((novo ? formatarDadoDeDano(novo) : '') === dadoSalvo && (!novo || String(novo.cada) === cadaSalvo)) { setDado(dadoSalvo); setCada(cadaSalvo); return; }
        updateFicha((f) => {
            const alvo = (f[colecao] || []).find(i => i && String(i.id) === String(itemId));
            if (!alvo) return;
            if (novo) alvo.dadoPorCusto = novo; else delete alvo.dadoPorCusto;
        });
        callSave();
    }, [dado, cada, dadoSalvo, cadaSalvo, updateFicha, callSave, colecao, itemId]);

    if (!item) return null;
    const margem = getMargemCusto(item);
    const aoTeclar = (e) => { if (e.key === 'Enter') gravar(); };
    return (
        <div className="estados-golpe-linha" role="group" aria-label="Dano extra por energia gasta">
            <label className="estados-golpe-check" title="A cada N% de energia pagos acima do Custo mínimo, o golpe rola mais este dado. Quanto gastar é escolhido na hora do ataque.">
                🔋 Dano extra por energia
                <input className="input-neon estados-golpe-num" type="text" placeholder="ex.: 1d10" aria-label="Dado extra por energia gasta acima do mínimo" value={dado}
                    onChange={e => setDado(e.target.value)} onBlur={gravar} onKeyDown={aoTeclar} />
            </label>
            <label className="estados-golpe-check">
                a cada
                <input className="input-neon estados-golpe-num" type="number" min="0.1" max="100" step="any" aria-label="A cada quantos % acima do mínimo" value={cada}
                    onChange={e => setCada(e.target.value)} onBlur={gravar} onKeyDown={aoTeclar} />
                % acima do mínimo
            </label>
            {atual && margem.max <= margem.min && <span className="descricoes-ataque-dica">Preencha o Custo máximo (Reescrever) para poder gastar mais.</span>}
        </div>
    );
}
