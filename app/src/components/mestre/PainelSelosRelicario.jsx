import React, { useCallback, useMemo, useState } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { ehNpc, iconeTipoPersonagem } from '../../core/tipoPersonagem';
import { ehNomeFantasma } from '../../core/ilusoes';
import { SELOS_RELICARIO, RELIQUIAS, lerSelosRelicario } from '../../core/acessoArmaEspiritual';
import { definirSeloRelicario } from '../../services/selosRelicario';

// ⚜️ Relicários (Mestre e Co-Mestre): quem tem Arma Espiritual, Forma Verdadeira e Fantasma Nobre, num lugar só.
// Os mesmos selos aparecem no topo do Relicário de cada ficha.
export default function PainelSelosRelicario() {
    const isMestre = useStore(s => s.isMestre);
    const personagens = useStore(s => s.personagens);
    const meuNome = useStore(s => s.meuNome);
    const minhaFicha = useStore(s => s.minhaFicha);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [mostrarNpcs, setMostrarNpcs] = useState(false);
    const [gravando, setGravando] = useState(null);

    const todas = useMemo(() => ({ ...(personagens || {}), ...(meuNome && minhaFicha ? { [sanitizarNome(meuNome)]: minhaFicha } : {}) }), [personagens, meuNome, minhaFicha]);
    const linhas = useMemo(() => Object.keys(todas)
        .filter(n => todas[n] && !ehNomeFantasma(n) && (mostrarNpcs || !ehNpc(todas[n])))
        .sort((a, b) => (Number(ehNpc(todas[a])) - Number(ehNpc(todas[b]))) || a.localeCompare(b))
        .map(n => ({ nome: n, ficha: todas[n], selos: lerSelosRelicario(todas[n]) })), [todas, mostrarNpcs]);
    const comArma = linhas.filter(l => l.selos.arma).length;
    const comFantasma = linhas.filter(l => l.selos.fantasma).length;

    const alternar = useCallback(async (nome, seloId, valor) => {
        const chave = `${nome}:${seloId}`;
        setGravando(chave);
        try {
            const ok = await definirSeloRelicario(nome, seloId, valor);
            if (!ok) adicionarAviso?.(`Não foi possível gravar o selo de ${nome}.`, 'alerta');
        } finally {
            setGravando(atual => (atual === chave ? null : atual));
        }
    }, [adicionarAviso]);

    if (!isMestre) return null;

    return (
        <details className="glass-panel ativo selos-relicario">
            <summary>⚜️ Relicários <span className="selos-relicario-contagem">{comArma} com Arma Espiritual · {comFantasma} com Fantasma Nobre</span></summary>
            <p className="selos-relicario-nota">Só o Mestre e os Co-Mestres decidem. Cada relíquia selada some do Relicário do jogador. Sem a Forma Verdadeira (ou o 3º estágio do Fantasma Nobre), ele não consegue ativar esse estágio. Normalmente o personagem nasce com uma das duas; a outra pode ser criada com Magia/Poder.</p>
            <label className="selos-relicario-npcs"><input type="checkbox" checked={mostrarNpcs} onChange={e => setMostrarNpcs(e.target.checked)} /> Mostrar NPCs</label>
            <div className="selos-relicario-lista">
                {linhas.length === 0 && <div className="selos-relicario-nota">Nenhum personagem na mesa.</div>}
                {linhas.map(l => (
                    <div key={l.nome} className={`selos-relicario-linha${l.selos.arma || l.selos.fantasma ? ' selos-relicario-linha--arma' : ''}`}>
                        <span className="selos-relicario-nome">{iconeTipoPersonagem(l.ficha)} {l.nome}</span>
                        {RELIQUIAS.map(r => (
                            <span key={r.chave} className="selos-relicario-chips">
                                {SELOS_RELICARIO.filter(s => s.reliquia === r.chave && (!s.depende || l.selos[s.depende])).map(s => (
                                    <label key={s.id} className={`relicario-selo${l.selos[s.id] ? ' relicario-selo--liberado' : ''}`}>
                                        <input type="checkbox" aria-label={`${s.depende ? `${s.label} ${r.chave === 'fantasmaNobre' ? 'do Fantasma Nobre' : 'da Arma Espiritual'}` : s.label} de ${l.nome}`} checked={l.selos[s.id]}
                                            disabled={gravando === `${l.nome}:${s.id}`} onChange={e => alternar(l.nome, s.id, e.target.checked)} />
                                        <span aria-hidden="true">{s.icon}</span> {s.label}
                                    </label>
                                ))}
                            </span>
                        ))}
                    </div>
                ))}
            </div>
        </details>
    );
}
