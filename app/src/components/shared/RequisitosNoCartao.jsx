import React, { useCallback } from 'react';
import useStore from '../../stores/useStore';
import { avaliarRequisitos, descreverNasceDe, filhasDe, chavePoder, chaveTecnica, normalizarOrigem, itemDaOrigem } from '../../core/requisitosHabilidade';
import { DURACAO_DESTAQUE } from '../../core/destaqueSexta';
import { useFichaAlvoContexto } from '../Ficha Def/FichaAlvoContext';

// 🌿 Vai até um Poder/Técnica da MINHA ficha: abre a página, a categoria e a pasta dele e o item pisca (o mesmo destaque
// das criações da Sexta-Feira, core/destaqueSexta.js). Na ficha de outro personagem não há para onde ir.
function irAteOItem(tipo, id) {
    const loja = useStore.getState();
    if (typeof loja.setDestaqueSexta !== 'function') return;
    const marca = { campo: tipo === 'tecnica' ? 'ataquesElementais' : 'poderes', id, em: Date.now() };
    loja.setDestaqueSexta(marca);
    setTimeout(() => {
        const d = useStore.getState().destaqueSexta;
        if (d && d.em === marca.em && String(d.id) === String(marca.id)) useStore.getState().setDestaqueSexta(null);
    }, DURACAO_DESTAQUE);
}

// 🌳 No cartão de uma Habilidade/Técnica: de onde nasce, quais nasceram dela e se os requisitos valem agora.
// `tipo`: 'poder' (ficha.poderes) ou 'tecnica' (ficha.ataquesElementais). `aoLiberar(id, liberar)` só para o Mestre.
export default function RequisitosNoCartao({ item, tipo = 'poder', ficha, isMestre = false, aoLiberar }) {
    const cenario = useStore(s => s.cenario);
    // Só o contexto (sem assinar a ficha inteira em cada cartão): fora de um alvo, é a minha ficha.
    const alvo = useFichaAlvoContexto();
    const souEuMesmo = !alvo || alvo.souEuMesmo;
    const ir = useCallback((tipoItem, id) => irAteOItem(tipoItem, id), []);
    if (!item) return null;
    const origem = normalizarOrigem(item.nasceDe);
    const filhas = filhasDe(ficha, tipo === 'tecnica' ? chaveTecnica(item.id) : chavePoder(item.id));
    const av = avaliarRequisitos(ficha, item, cenario);
    if (!origem && filhas.length === 0 && av.total === 0) return null;
    return (
        <div className="req-cartao">
            {origem && (() => {
                const mae = souEuMesmo ? itemDaOrigem(ficha, origem) : null;
                return (
                    <span className="req-cartao-selo" title="De onde esta Habilidade nasce">
                        🌳 Nasce de: {mae
                            ? <button type="button" className="req-cartao-link" onClick={() => ir(mae.tipo, mae.item.id)} title="Ir até ela">{descreverNasceDe(ficha, origem)}</button>
                            : descreverNasceDe(ficha, origem)}
                    </span>
                );
            })()}
            {filhas.length > 0 && (
                <span className="req-cartao-selo" title={souEuMesmo ? 'Habilidades e Técnicas que nascem desta: clique para ir até uma' : 'Habilidades e Técnicas que nascem desta'}>
                    🌿 Derivadas: {filhas.map((f, i) => (
                        <React.Fragment key={`${f.tipo}-${f.item.id}`}>
                            {i > 0 && ', '}
                            {souEuMesmo
                                ? <button type="button" className="req-cartao-link" onClick={() => ir(f.tipo, f.item.id)} title={`Ir até ${f.item.nome || 'ela'} (${f.tipo === 'tecnica' ? 'Elementos' : 'Habilidades'})`}>{f.item.nome || 'Sem nome'}</button>
                                : (f.item.nome || 'Sem nome')}
                        </React.Fragment>
                    ))}
                </span>
            )}
            {av.total > 0 && (
                av.liberado
                    ? <span className="req-cartao-selo req-cartao-selo--liberado" title={`Falta: ${av.faltando.join(' · ')}`}>🔓 Liberada pelo Mestre</span>
                    : av.faltando.length > 0
                        ? <span className="req-cartao-selo req-cartao-selo--falta">⛔ Falta: {av.faltando.join(' · ')}</span>
                        : <span className="req-cartao-selo req-cartao-selo--ok">✅ Requisitos cumpridos</span>
            )}
            {isMestre && av.total > 0 && typeof aoLiberar === 'function' && (
                <button type="button" className="btn-neon grimorio-btn grimorio-btn--sm" onClick={() => aoLiberar(item.id, !item.requisitosLiberados)} title="Só o Mestre: deixa usar mesmo sem os requisitos">
                    {item.requisitosLiberados ? '🔒 Voltar a exigir' : '🔓 Liberar sem requisitos'}
                </button>
            )}
        </div>
    );
}
