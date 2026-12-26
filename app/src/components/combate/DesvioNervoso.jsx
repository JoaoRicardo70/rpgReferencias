// 🧠 No golpe que espera a defesa: quem tem 3 Nervos no atacante pode desviá-lo (Golpe Desviado), e quem ligou o aliado atacado pode tirá-lo do
// caminho. Regras em core/sistemaNervoso.js.
import React, { useState } from 'react';
import useStore from '../../stores/useStore';
import { mesmoNome } from '../../core/escolhaDefesa';
import { ligacoesDaFicha } from '../../core/nervos';
import { comandoPorId } from '../../core/sistemaNervoso';
import { opcaoDeDesvioNervoso } from '../../services/escolhaDefesa';
import { comandarNervo, conduzo, esquivarPeloAliado, fichasDaMesa, motivoDoComandoAgora, motivoNaoEsquivar } from '../../services/sistemaNervoso';
import useNomeVisivel from '../shared/useNomeVisivel';

function acharNome(fichas, nome) { return Object.keys(fichas).find(n => mesmoNome(n, nome)) || nome; }

// Quem este aparelho conduz e pode mexer neste golpe: { desvios: [dono], esquivas: [{ dono, aliado }] }.
function oQueDaParaFazer(pedido, faltam) {
    const fichas = fichasDaMesa();
    const meus = (l) => { const dono = acharNome(fichas, l.dono); return conduzo(dono, fichas[dono]) ? dono : null; };
    const atacante = acharNome(fichas, pedido.atacante);
    const desvios = ligacoesDaFicha(fichas[atacante]).filter(l => l.n >= 3 && !l.aliado).map(meus).filter(Boolean);
    const esquivas = faltam.flatMap((a) => {
        const aliado = acharNome(fichas, a);
        return ligacoesDaFicha(fichas[aliado]).filter(l => l.n > 0 && l.aliado).map(meus).filter(Boolean).map(dono => ({ dono, aliado: a }));
    });
    return { atacante, desvios, esquivas };
}

export function temDesvioNervoso(pedido, faltam) {
    const r = oQueDaParaFazer(pedido, faltam);
    return r.desvios.length + r.esquivas.length > 0;
}

function Desviar({ dono, atacante, pedido, visivel }) {
    const { nome: nomeNaTela } = useNomeVisivel(fichasDaMesa());
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [para, setPara] = useState('');
    const opcao = opcaoDeDesvioNervoso(pedido.id, pedido.atacante, dono, { visivel });
    if (!opcao) return null;
    const motivo = motivoDoComandoAgora(dono, atacante, comandoPorId('desviar'));
    const escolhido = opcao.candidatos.includes(para) ? para : '';
    const dar = () => { const erro = comandarNervo(dono, atacante, 'desviar', { pedidoId: pedido.id, para: escolhido }); if (erro) adicionarAviso?.(erro, 'alerta'); };
    return (
        <div className="defesa-escolha-linha">
            <span>🔀 Golpe Desviado (Reação e todos os Nervos de {nomeNaTela(atacante)}){motivo && <small className="defesa-escolha-motivo"> {motivo}</small>}</span>
            <select className="input-neon defesa-escolha-quem" value={escolhido} onChange={e => setPara(e.target.value)} aria-label={`O que fazer com o golpe de ${nomeNaTela(atacante)}`}>
                <option value="">Cancelar o golpe</option>
                {opcao.candidatos.map(n => <option key={n} value={n}>Jogar em {nomeNaTela(n)}</option>)}
            </select>
            <button type="button" className="btn-neon btn-small" disabled={!!motivo} onClick={dar}>🔀 Desviar</button>
        </div>
    );
}

export default function DesvioNervoso({ pedido, faltam, visivel }) {
    const { nome: nomeNaTela } = useNomeVisivel(fichasDaMesa());
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const { atacante, desvios, esquivas } = oQueDaParaFazer(pedido, faltam);
    return (
        <>
            {desvios.map(dono => <Desviar key={dono} dono={dono} atacante={atacante} pedido={pedido} visivel={visivel} />)}
            {esquivas.map(({ dono, aliado }) => {
                const motivo = motivoNaoEsquivar(dono, pedido, aliado);
                return (
                    <div key={`${dono}|${aliado}`} className="defesa-escolha-linha">
                        <span>🧠 Mover o corpo de {nomeNaTela(aliado)} para fora do golpe (Reação){motivo && <small className="defesa-escolha-motivo"> {motivo}</small>}</span>
                        <button type="button" className="btn-neon btn-small" disabled={!!motivo} onClick={() => { const erro = esquivarPeloAliado(dono, pedido.id, aliado); if (erro) adicionarAviso?.(erro, 'alerta'); }}>🧠 Esquivar</button>
                    </div>
                );
            })}
        </>
    );
}
