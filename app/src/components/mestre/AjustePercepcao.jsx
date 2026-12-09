import React, { useCallback } from 'react';
import useStore from '../../stores/useStore';
import { salvarCenarioCompleto } from '../../services/firebase-sync';
import { AJUSTES_PERCEPCAO, estaCego, percepcaoPelosEfeitos } from '../../core/percepcaoCega';

const AUTOMATICO = ['não percebe nada', 'só vultos', 'distingue quem é'];

// 🕶️ Só aparece para um personagem Cego: o Mestre decide o que ele percebe no Mapa (cenario.percepcaoCegos).
export default function AjustePercepcao({ nome, ficha }) {
    const ajuste = useStore(s => (s.cenario && s.cenario.percepcaoCegos && s.cenario.percepcaoCegos[nome]) || '');
    const mudar = useCallback((e) => {
        const valor = e.target.value;
        const cenario = useStore.getState().cenario || {};
        const mapa = { ...(cenario.percepcaoCegos || {}) };
        if (valor) mapa[nome] = valor; else delete mapa[nome];
        const novo = { ...cenario, percepcaoCegos: mapa };
        useStore.getState().setCenario(novo);
        salvarCenarioCompleto(novo);
    }, [nome]);
    if (!estaCego(ficha)) return null;
    return (
        <label className="mestre-percepcao">
            🕶️ Percepção no Mapa
            <select className="input-neon" value={ajuste} onChange={mudar} aria-label={`Percepção de ${nome} no Mapa`}>
                {AJUSTES_PERCEPCAO.map(a => <option key={a.id} value={a.id}>{a.rotulo}</option>)}
            </select>
            {!ajuste && <small>Pelos efeitos ativos agora: {AUTOMATICO[percepcaoPelosEfeitos(ficha, nome)]}.</small>}
        </label>
    );
}
