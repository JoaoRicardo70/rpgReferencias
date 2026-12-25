import React, { useCallback, useMemo, useState } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { ehNpc, iconeTipoPersonagem } from '../../core/tipoPersonagem';
import { ehNomeFantasma } from '../../core/ilusoes';
import { SELOS_HIERARQUIA, GRAUS_HIERARQUIA, lerSelosHierarquia, grauDaSingularidade } from '../../core/partesClassificacao';
import { acessoDaSingularidade, resumoDespertares, PASSO_ACESSO } from '../../core/singularidadeAcesso';
import { arquivoDaSingularidade } from '../../core/singularidade';
import { definirSeloHierarquia, definirGrauSingularidade, definirAcessoSingularidade } from '../../services/selosHierarquia';

// 📖 Hierarquia da Alma (Mestre e Co-Mestre): quem tem Poder, Infinity, Singularidade e Poderes Oculares, num lugar só.
// Os mesmos selos aparecem no topo da Classificação de cada ficha. Para A Singularidade (Grau 0), o Acesso de 5 em 5%.
export default function PainelHierarquia() {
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
        .map(n => ({ nome: n, ficha: todas[n], selos: lerSelosHierarquia(todas[n]), grau: grauDaSingularidade(todas[n]) })), [todas, mostrarNpcs]);
    const conta = (id) => linhas.filter(l => l.selos[id]).length;

    const gravar = useCallback(async (chave, nome, acao) => {
        setGravando(chave);
        try {
            const ok = await acao();
            if (!ok) adicionarAviso?.(`Não foi possível gravar em ${nome}.`, 'alerta');
        } finally {
            setGravando(atual => (atual === chave ? null : atual));
        }
    }, [adicionarAviso]);

    if (!isMestre) return null;

    return (
        <details className="glass-panel ativo selos-relicario selos-hierarquia">
            <summary>📖 Hierarquia da Alma <span className="selos-relicario-contagem">{conta('poder')} Poder · {conta('infinity')} Infinity · {conta('singularidade')} Singularidade</span></summary>
            <p className="selos-relicario-nota">Só o Mestre e os Co-Mestres decidem. Cada parte selada some da Classificação do jogador (e a aba dela no Grimório fica fechada). Os três acumulam.</p>
            <label className="selos-relicario-npcs"><input type="checkbox" checked={mostrarNpcs} onChange={e => setMostrarNpcs(e.target.checked)} /> Mostrar NPCs</label>
            <div className="selos-relicario-lista">
                {linhas.length === 0 && <div className="selos-relicario-nota">Nenhum personagem na mesa.</div>}
                {linhas.map(l => {
                    const algum = l.selos.poder || l.selos.infinity || l.selos.singularidade;
                    const acesso = l.grau === '0' ? acessoDaSingularidade(l.ficha) : 0;
                    const desp = l.grau === '0' ? resumoDespertares(l.ficha) : null;
                    const pendentes = l.grau === '0' ? arquivoDaSingularidade(l.ficha).filter(e => e.estado === 'pendente').length : 0;
                    return (
                        <div key={l.nome} className={`selos-relicario-linha${algum ? ' selos-relicario-linha--arma' : ''}`}>
                            <span className="selos-relicario-nome">{iconeTipoPersonagem(l.ficha)} {l.nome}</span>
                            <span className="selos-relicario-chips">
                                {SELOS_HIERARQUIA.map(s => (
                                    <label key={s.id} className={`relicario-selo${l.selos[s.id] ? ' relicario-selo--liberado' : ''}`}>
                                        <input type="checkbox" aria-label={`${s.label} de ${l.nome}`} checked={l.selos[s.id]}
                                            disabled={gravando === `${l.nome}:${s.id}`}
                                            onChange={e => { const v = e.target.checked; gravar(`${l.nome}:${s.id}`, l.nome, () => definirSeloHierarquia(l.nome, s.id, v)); }} />
                                        <span aria-hidden="true">{s.icon}</span> {s.label}
                                    </label>
                                ))}
                                {l.selos.singularidade && (
                                    <select className="selos-hierarquia-grau" aria-label={`Grau da Singularidade de ${l.nome}`} value={l.grau}
                                        disabled={gravando === `${l.nome}:grau`}
                                        onChange={e => { const v = e.target.value; gravar(`${l.nome}:grau`, l.nome, () => definirGrauSingularidade(l.nome, v)); }}>
                                        {GRAUS_HIERARQUIA.map(g => <option key={g.valor} value={g.valor}>Grau {g.valor}</option>)}
                                    </select>
                                )}
                                {l.grau === '0' && (
                                    <span className="selos-hierarquia-acesso">
                                        <button type="button" className="selos-hierarquia-passo" aria-label={`Diminuir o acesso de ${l.nome}`} disabled={acesso <= 0 || gravando === `${l.nome}:acesso`}
                                            onClick={() => gravar(`${l.nome}:acesso`, l.nome, () => definirAcessoSingularidade(l.nome, acesso - PASSO_ACESSO))}>−</button>
                                        <span>🌌 {acesso}% · {desp.usados}/{desp.total} Despertares{pendentes > 0 ? ` · ${pendentes} a confirmar` : ''}</span>
                                        <button type="button" className="selos-hierarquia-passo" aria-label={`Aumentar o acesso de ${l.nome}`} disabled={acesso >= 100 || gravando === `${l.nome}:acesso`}
                                            onClick={() => gravar(`${l.nome}:acesso`, l.nome, () => definirAcessoSingularidade(l.nome, acesso + PASSO_ACESSO))}>+</button>
                                    </span>
                                )}
                            </span>
                        </div>
                    );
                })}
            </div>
        </details>
    );
}
