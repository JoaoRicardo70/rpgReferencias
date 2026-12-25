import React, { useCallback, useRef, useState } from 'react';
import useStore from '../../stores/useStore';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { gastarAcoes } from '../../core/acoesTecnica';
import { getDeteccoesIlusao } from '../../core/ilusoes';
import { custoDeConcentrar } from '../../core/concentrar';
import { concentrarSentidos } from '../../services/ilusoes';

// 🧘 CONCENTRAR OS SENTIDOS (core/ilusoes.js > aoSeConcentrar): gasta uma Ação (ou o que core/concentrar.js disser) para procurar ilusões que nem o Instinto Superior percebe sozinho.
// Só aparece para quem tem `detectar_ilusao` valendo agora. A resposta não diz se há uma ilusão que venceu.
export default function ConcentrarSentidos() {
    const { ficha, updateFicha, nome } = useFichaAtiva();
    const salvar = useCallSaveAtivo();
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const ultimoClique = useRef(0);
    const emAndamento = useRef(false);
    const [ocupado, setOcupado] = useState(false);
    const concentrar = useCallback(async () => {
        // Clique repetido (duplo, ou enquanto a gravação não volta) não gasta duas Ações.
        if (emAndamento.current || Date.now() - ultimoClique.current < 500) return;
        ultimoClique.current = Date.now();
        emAndamento.current = true;
        setOcupado(true);
        let r;
        try {
            r = await concentrarSentidos({ nome, ficha, gastar: (tipo) => { updateFicha(f => { gastarAcoes(f, [tipo]); }); salvar(); } });
        } catch (e) {
            r = { ok: false, erro: 'Não foi possível se concentrar agora. Tente de novo.' };
        } finally {
            emAndamento.current = false;
            setOcupado(false);
        }
        if (r.erro) adicionarAviso?.(r.erro, 'alerta');
        if (r.ok) adicionarAviso?.(r.percebeu ? '🧘 Algo está errado com os seus sentidos.' : '🧘 Você se concentra e não percebe nada de errado.', r.percebeu ? 'alerta' : 'info');
    }, [nome, ficha, updateFicha, salvar, adicionarAviso]);

    if (!ficha || !nome || !getDeteccoesIlusao(ficha).imediata) return null;
    return (
        <div className="segurar-acao">
            <div className="segurar-acao-cabecalho">
                <strong className="segurar-acao-titulo">🧘 Concentrar os sentidos</strong>
                <span className="segurar-acao-contagem">{custoDeConcentrar(ficha).rotulo}</span>
            </div>
            <div className="segurar-acao-form">
                <button type="button" className="btn-neon segurar-acao-botao" onClick={concentrar} disabled={ocupado}>🧘 Concentrar</button>
            </div>
            <p className="segurar-acao-dica">Procura ilusões sutis, que o seu instinto não percebe sozinho.</p>
        </div>
    );
}
