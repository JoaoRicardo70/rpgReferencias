import React from 'react';
import { adaptacaoTipoDaFicha, listarAdaptacoes, zerarAdaptacaoTipos } from '../../core/adaptacaoTipo';

// 🧬 O que o personagem já resiste por ter apanhado do mesmo tipo de golpe nesta luta (core/adaptacaoTipo.js). Só aparece para quem tem o efeito.
export default function AdaptacaoPorTipo({ ficha, updateFicha, salvar }) {
    const regra = adaptacaoTipoDaFicha(ficha);
    const lista = listarAdaptacoes(ficha);
    if (!regra && lista.length === 0) return null;
    // Mantém o marco: zerar não pode recontar os golpes que já passaram.
    const zerar = () => {
        updateFicha((f) => {
            const marco = f.combate?.adaptacaoTipos?.marco;
            zerarAdaptacaoTipos(f);
            if (marco) f.combate.adaptacaoTipos = { marco };
        });
        salvar();
    };
    return (
        <div className="adaptacao-tipo">
            <div className="adaptacao-tipo-topo">
                <strong>🧬 Adaptação por tipo de ataque</strong>
                {lista.length > 0 && <button type="button" className="btn-neon btn-small" onClick={zerar}>Zerar</button>}
            </div>
            <p className="adaptacao-estado">{regra
                ? `${regra.nome}: +${regra.porGolpe}% de resistência a cada golpe do mesmo tipo recebido na luta, até ${regra.teto}%. Zera quando a luta acaba.`
                : 'O efeito está desligado agora: a resistência acumulada volta quando ele for ligado, se a luta não acabar antes.'}</p>
            {lista.length === 0 ? <p className="adaptacao-estado">Nenhum golpe contado ainda.</p> : (
                <ul className="adaptacao-tipo-lista">
                    {lista.map(a => <li key={a.tipo}>{a.rotulo}: <strong>{a.percentual}%</strong> ({a.golpes} {a.golpes === 1 ? 'golpe' : 'golpes'})</li>)}
                </ul>
            )}
        </div>
    );
}
