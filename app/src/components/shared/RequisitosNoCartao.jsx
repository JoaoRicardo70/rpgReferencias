import React from 'react';
import useStore from '../../stores/useStore';
import { avaliarRequisitos, descreverNasceDe, filhasDe, chavePoder, chaveTecnica, normalizarOrigem } from '../../core/requisitosHabilidade';

// 🌳 No cartão de uma Habilidade/Técnica: de onde nasce, quais nasceram dela e se os requisitos valem agora.
// `tipo`: 'poder' (ficha.poderes) ou 'tecnica' (ficha.ataquesElementais). `aoLiberar(id, liberar)` só para o Mestre.
export default function RequisitosNoCartao({ item, tipo = 'poder', ficha, isMestre = false, aoLiberar }) {
    const cenario = useStore(s => s.cenario);
    if (!item) return null;
    const origem = normalizarOrigem(item.nasceDe);
    const filhas = filhasDe(ficha, tipo === 'tecnica' ? chaveTecnica(item.id) : chavePoder(item.id));
    const av = avaliarRequisitos(ficha, item, cenario);
    if (!origem && filhas.length === 0 && av.total === 0) return null;
    return (
        <div className="req-cartao">
            {origem && <span className="req-cartao-selo" title="De onde esta Habilidade nasce">🌳 Nasce de: {descreverNasceDe(ficha, origem)}</span>}
            {filhas.length > 0 && <span className="req-cartao-selo" title="Habilidades e Técnicas que nascem desta">🌿 Derivadas: {filhas.map(f => f.item.nome || 'Sem nome').join(', ')}</span>}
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
