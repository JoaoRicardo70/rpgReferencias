import React, { useCallback, useEffect, useState } from 'react';
import useStore from '../../stores/useStore';
import { TIPOS_DANO, PREFIXO_TIPO_DANO } from '../../core/tiposDano';
import { ELEMENTOS_OPCOES } from '../poderes/PoderesSubComponents';
import { salvarCenarioCompleto } from '../../services/firebase-sync';

const LIMITE_MODIFICADORES = 12;

// Texto/número que só grava ao sair do campo (ou Enter).
function CampoAoSair({ valor, aoGravar, normalizar = (v) => v, ...extra }) {
    const [texto, setTexto] = useState(String(valor ?? ''));
    useEffect(() => { setTexto(String(valor ?? '')); }, [valor]);
    const gravar = () => {
        if (texto === String(valor ?? '')) return;
        const limpo = normalizar(texto);
        setTexto(String(limpo)); // o campo mostra o que foi realmente gravado
        aoGravar(limpo);
    };
    return <input className="input-neon" value={texto} onChange={e => setTexto(e.target.value)} onBlur={gravar} onKeyDown={e => { if (e.key === 'Enter') gravar(); }} {...extra} />;
}

// 🌦️ Cenário e Tipos de Dano (só o Mestre): o que a Cena ATIVA fortalece ou enfraquece (ex.: chuva: Elétrico +25%, Fogo −25%).
export default function CenarioDanoPainel() {
    const isMestre = useStore(s => s.isMestre);
    const cenario = useStore(s => s.cenario);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const cenaId = (cenario && cenario.ativa) || 'default';
    const cena = (cenario && cenario.lista && cenario.lista[cenaId]) || null;
    const lista = cena && Array.isArray(cena.modificadoresDano) ? cena.modificadoresDano.filter(Boolean) : [];

    const gravar = useCallback((fn) => {
        const novo = JSON.parse(JSON.stringify(useStore.getState().cenario || {}));
        const id = novo.ativa || 'default';
        if (!novo.lista) novo.lista = {};
        if (!novo.lista[id]) novo.lista[id] = { nome: 'Cenário Inicial' };
        const proxima = fn(Array.isArray(novo.lista[id].modificadoresDano) ? novo.lista[id].modificadoresDano.filter(Boolean) : []);
        novo.lista[id].modificadoresDano = proxima;
        Promise.resolve(salvarCenarioCompleto(novo)).then((ok) => { if (ok === false) adicionarAviso?.('Não foi possível gravar o cenário no servidor.', 'alerta'); });
    }, [adicionarAviso]);

    const adicionar = () => gravar(l => (l.length >= LIMITE_MODIFICADORES ? l : [...l, { id: `md_${Date.now().toString(36)}`, nome: '', alvo: 'todos', bonus: 25, ligado: true }]));
    const alterar = (id, campo, valor) => gravar(l => l.map(m => (m.id === id ? { ...m, [campo]: valor } : m)));
    const remover = (id) => gravar(l => l.filter(m => m.id !== id));

    if (!isMestre) return null;
    const ligados = lista.filter(m => m.ligado !== false).length;

    return (
        <details className="glass-panel ativo cenario-dano">
            <summary>🌦️ Cenário e Tipos de Dano {ligados > 0 ? `(${ligados} valendo)` : ''}</summary>
            <p className="cenario-dano-nota">Vale na cena ativa{cena && cena.nome ? ` (${cena.nome})` : ''}, para os golpes e o Dano Rápido (zonas de dano não). Positivo causa mais dano; negativo causa menos. Dano Verdadeiro ignora.</p>
            {lista.map((m, i) => (
                <div key={m.id} className="cenario-dano-linha">
                    <label><input type="checkbox" aria-label={`Ligar o modificador ${i + 1}`} checked={m.ligado !== false} onChange={e => alterar(m.id, 'ligado', e.target.checked)} /></label>
                    <CampoAoSair type="text" aria-label={`Nome do modificador ${i + 1}`} placeholder="Nome (ex.: Chuva)" maxLength={40} valor={m.nome} normalizar={v => v.slice(0, 40)} aoGravar={v => alterar(m.id, 'nome', v)} />
                    <select className="input-neon" aria-label={`Contra o que vale o modificador ${i + 1}`} value={m.alvo || 'todos'} onChange={e => alterar(m.id, 'alvo', e.target.value)}>
                        <option value="todos">Todo dano</option>
                        <option value="fisico">Físico (sem elemento)</option>
                        <optgroup label="Tipo de Dano">
                            {TIPOS_DANO.map(t => <option key={t.id} value={`${PREFIXO_TIPO_DANO}${t.id}`}>{t.icone} {t.nome}</option>)}
                        </optgroup>
                        {ELEMENTOS_OPCOES.map(g => (
                            <optgroup key={g.label} label={g.label}>
                                {g.opcoes.map(el => <option key={el} value={el}>{el}</option>)}
                            </optgroup>
                        ))}
                    </select>
                    <CampoAoSair type="number" className="input-neon cenario-dano-bonus" aria-label={`Percentual do modificador ${i + 1}`} min="-100" max="1000" valor={m.bonus} normalizar={v => Math.min(1000, Math.max(-100, parseFloat(v) || 0))} aoGravar={v => alterar(m.id, 'bonus', v)} />
                    <span>%</span>
                    <button type="button" className="btn-neon btn-red" aria-label={`Remover o modificador ${i + 1}`} onClick={() => remover(m.id)}>✖</button>
                </div>
            ))}
            {lista.length < LIMITE_MODIFICADORES && <button type="button" className="btn-neon" onClick={adicionar}>+ Modificador de cenário</button>}
        </details>
    );
}
