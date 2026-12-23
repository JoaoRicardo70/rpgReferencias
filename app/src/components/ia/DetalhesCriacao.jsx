import React from 'react';
import { resumirProposta, descreverExtrasProposta, linhasDasHabilidadesInternas } from '../../core/sextaFeiraCriacao';
import { linhasDoNpc } from '../../core/npcSexta';

// 🛠️ Detalhes de uma criação: cartão da resposta da Sexta-Feira, pedidos pendentes no painel dela e
// pedido em destaque no Grimório da aba do Mestre.
export default function DetalhesCriacao({ tipo, objeto, avisos }) {
    if (!objeto) return null;
    // 👹 Ficha de NPC (core/npcSexta.js): resumo, aparência/história e os números (* = calibrado pela ameaça).
    if (tipo === 'npc') {
        const linhas = linhasDoNpc(objeto);
        return (
            <div className="sexta-criacao-detalhes">
                <div className="sexta-criacao-resumo">{resumirProposta(tipo, objeto, { extras: false })}</div>
                {objeto.aparencia && <p className="sexta-criacao-descricao">{objeto.aparencia}</p>}
                {objeto.historia && <p className="sexta-criacao-descricao">{objeto.historia}</p>}
                <ul className="sexta-criacao-efeitos">
                    {linhas.map((linha, i) => <li key={i} style={{ '--i': i }}>{linha}</li>)}
                </ul>
                {(objeto.calculados || []).length > 0 && <p className="sexta-criacao-nota">* calibrado pela ameaça e pela média do grupo.</p>}
                {(avisos || []).length > 0 && (
                    <ul className="sexta-criacao-avisos">
                        {avisos.map((a, i) => <li key={i}>⚠️ {a}</li>)}
                    </ul>
                )}
            </div>
        );
    }
    const extras = descreverExtrasProposta(objeto);
    const internas = tipo === 'poder' ? linhasDasHabilidadesInternas(objeto) : [];
    const efeitos = [...(objeto.efeitos || []).map(e => ({ ...e, passivo: false })), ...(objeto.efeitosPassivos || []).map(e => ({ ...e, passivo: true }))];
    return (
        <div className="sexta-criacao-detalhes">
            <div className="sexta-criacao-resumo">{resumirProposta(tipo, objeto, { extras: false })}</div>
            {objeto.descricao && <p className="sexta-criacao-descricao">{objeto.descricao}</p>}
            {extras.length > 0 && (
                <ul className="sexta-criacao-efeitos">
                    {extras.map((linha, i) => <li key={i} style={{ '--i': i }}>{linha}</li>)}
                </ul>
            )}
            {efeitos.length > 0 && (
                <ul className="sexta-criacao-efeitos">
                    {efeitos.map((e, i) => (
                        <li key={i} style={{ '--i': extras.length + i }}>{e.passivo ? '🛡️' : '⚡'} {e.nome}: <code>{e.atributo}</code> · <code>{e.propriedade}</code> = <strong>{e.valor}</strong></li>
                    ))}
                </ul>
            )}
            {internas.length > 0 && (
                <div className="sexta-criacao-habilidades">
                    <div className="sexta-criacao-habilidades-titulo">🧩 {internas.length} habilidade{internas.length === 1 ? '' : 's'} de dentro (cada uma vira um item na categoria Habilidades, que precisa do Poder ligado)</div>
                    <ul className="sexta-criacao-efeitos">
                        {internas.map((h, i) => (
                            <li key={`${h.nome}-${i}`} style={{ '--i': extras.length + efeitos.length + i }}>
                                <strong>{h.nome}</strong> <span className="sexta-criacao-habilidade-tipo">({h.tipo})</span>
                                {h.partes.length > 0 && <span>: {h.partes.join(' · ')}</span>}
                                {h.descricao && <p className="sexta-criacao-habilidade-desc" tabIndex={0}>{h.descricao}</p>}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {tipo === 'combo' && (
                <ol className="sexta-criacao-efeitos">
                    {[objeto.iniciador, ...(objeto.passos || [])].map((g, i) => (
                        <li key={i}>{i === 0 ? '⚡' : '➡️'} <strong>{g.nome}</strong> ({g.acao}){(g.buffs || []).map((b, j) => <span key={j}> · <code>{b.atributo}</code> {b.propriedade} = <strong>{b.valor}</strong></span>)}</li>
                    ))}
                </ol>
            )}
            {tipo === 'followup' && (
                <ol className="sexta-criacao-efeitos">
                    {(objeto.niveis || []).map((n, i) => (
                        <li key={i}>Nível {i + 1} (a partir de {n.combos} Combos){(n.buffs || []).map((b, j) => <span key={j}> · <code>{b.atributo}</code> {b.propriedade} = <strong>{b.valor}</strong></span>)}</li>
                    ))}
                </ol>
            )}
            {tipo === 'tierlist' && (
                <ul className="sexta-criacao-efeitos">
                    {(objeto.ranks || []).map(r => <li key={r.nome}><strong>{r.rank}</strong> · {r.nome}</li>)}
                </ul>
            )}
            {(avisos || []).length > 0 && (
                <ul className="sexta-criacao-avisos">
                    {avisos.map((a, i) => <li key={i}>⚠️ {a}</li>)}
                </ul>
            )}
        </div>
    );
}
