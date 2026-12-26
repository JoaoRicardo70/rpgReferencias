import React, { useMemo } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { leisNaCena, infoTipoLei, potenciaDaLei, rotuloNivel } from '../../core/leisDaCena';

// 📜 Leis da Cena em vigor (core/leisDaCena.js): públicas para a mesa toda, como as Expansões de Domínio abertas.
// Só aparece quando há alguma Lei aprovada de alguém que está na cena ativa.
export default function LeisDaCenaPainel() {
    const personagens = useStore(s => s.personagens);
    const minhaFicha = useStore(s => s.minhaFicha);
    const meuNome = useStore(s => s.meuNome);
    const cenaId = useStore(s => (s.cenario && s.cenario.ativa) || 'default');

    const leis = useMemo(() => {
        const todas = { ...(personagens || {}), ...(meuNome && minhaFicha ? { [sanitizarNome(meuNome)]: minhaFicha } : {}) };
        return leisNaCena(todas, cenaId);
    }, [personagens, minhaFicha, meuNome, cenaId]);

    if (leis.length === 0) return null;
    return (
        <section className="glass-panel ativo leis-cena-painel" aria-label="Leis da Cena em vigor">
            <h3 className="leis-cena-titulo">📜 Leis da Cena</h3>
            <ul className="leis-cena-lista">
                {leis.map(({ autor, lei }) => {
                    const tipo = infoTipoLei(lei.tipo);
                    return (
                        <li key={`${autor}-${lei.id}`} className="leis-cena-item">
                            <span className="leis-cena-texto">«{lei.texto}»</span>
                            <span className="leis-cena-meta">
                                {autor} · {tipo.rotulo}{tipo.atributo ? ` −${potenciaDaLei(lei.nivel)}` : ''} · {lei.alcance === 'inimigos' ? 'inimigos' : 'todos'} · {rotuloNivel(lei.nivel)}
                            </span>
                        </li>
                    );
                })}
            </ul>
            <p className="leis-cena-nota">Não obedece quem está acima do nível da Lei na Hierarquia da Alma ou tem mais Autoridade de Realidade que o autor. A Lei do próprio Mestre (decretada numa ficha sem a Vertente Conceitual) vale para todos.</p>
        </section>
    );
}
