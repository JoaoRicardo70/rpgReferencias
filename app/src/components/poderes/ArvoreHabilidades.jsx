import React, { useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import { montarArvore } from '../../core/requisitosHabilidade';
import { infoCategoriaPoder } from '../../core/categoriasPoder';

const rotuloCategoria = (c) => (infoCategoriaPoder(c) || {}).singular || '';

// Só os ramos que têm alguma ligação (origem ou filhas) — o resto do livro já aparece nas abas.
const temLigacao = (no) => no.filhos.length > 0;

function NoArvore({ no, nivel }) {
    const status = no.tipo === 'ancora' ? null
        : no.faltando.length > 0 ? { cls: 'falta', txt: `⛔ falta ${no.faltando.join(' · ')}` }
            : no.liberado ? { cls: 'liberado', txt: '🔓 liberada pelo Mestre' }
                : no.ligado ? { cls: 'ligado', txt: no.tipo === 'tecnica' ? '● equipada' : '● ligada' } : null;
    return (
        <li className="arvore-no" data-nivel={nivel}>
            <div className="arvore-no-linha">
                <span className="arvore-no-nome">{no.nome}</span>
                <span className="arvore-no-grupo">{no.grupo}</span>
                {status && <span className={`arvore-no-status arvore-no-status--${status.cls}`}>{status.txt}</span>}
            </div>
            {no.filhos.length > 0 && (
                <ul className="arvore-filhos">
                    {no.filhos.map(f => <NoArvore key={f.chave} no={f} nivel={nivel + 1} />)}
                </ul>
            )}
        </li>
    );
}

// 🌳 Árvore do Grimório: o que nasce de quê (core/requisitosHabilidade.js > montarArvore), de leitura.
export default function ArvoreHabilidades({ ficha }) {
    const cenario = useStore(s => s.cenario);
    const [aberta, setAberta] = useState(false);
    const raizes = useMemo(() => (aberta ? montarArvore(ficha, cenario, rotuloCategoria).filter(temLigacao) : []), [aberta, ficha, cenario]);
    return (
        <section className="arvore-habilidades" aria-label="Árvore de Habilidades">
            <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm" aria-expanded={aberta} onClick={() => setAberta(v => !v)}>
                🌳 {aberta ? 'Fechar a Árvore' : 'Ver a Árvore de Habilidades'}
            </button>
            {aberta && (
                raizes.length === 0
                    ? <p className="grimorio-form-dica">Nenhuma Habilidade ou Técnica nasce de outra ainda. Use "🌳 Origem e Requisitos" no formulário para ligar uma à outra.</p>
                    : <ul className="arvore-raizes">{raizes.map(r => <NoArvore key={r.chave} no={r} nivel={0} />)}</ul>
            )}
        </section>
    );
}
