import React, { useMemo, useState } from 'react';
import { BIOMAS, DETALHES, sementeAleatoria } from '../../core/cenariosGerados';
import { urlDoCenarioGerado } from './cenarioCanvas';

// 🏞️ Escolha de um cenário pronto para a Nova Cena (core/cenariosGerados.js): bioma + detalhe + semente, com prévia.
// Não envia nada: a cena guarda só { bioma, semente, detalhe }. A opção de anexar uma imagem própria continua ao lado.
export default function CenarioPronto({ aoCriar }) {
    const [aberto, setAberto] = useState(false);
    const [bioma, setBioma] = useState('floresta');
    const [detalhe, setDetalhe] = useState('simples');
    const [semente, setSemente] = useState(() => sementeAleatoria());
    // A prévia só é desenhada com o seletor aberto (desenhar custa uma fração de segundo).
    const previa = useMemo(() => (aberto ? urlDoCenarioGerado({ bioma, semente, detalhe }) : ''), [aberto, bioma, semente, detalhe]);

    if (!aberto) {
        return <button type="button" className="btn-neon btn-gold cenario-pronto-abrir" onClick={() => setAberto(true)}>🏞️ Cenário Pronto</button>;
    }
    return (
        <div className="cenario-pronto" role="group" aria-label="Cenário pronto">
            <div className="cenario-pronto-controles">
                <label className="cenario-pronto-campo">
                    <span>Bioma</span>
                    <select className="input-neon" value={bioma} onChange={e => setBioma(e.target.value)}>
                        {BIOMAS.map(b => <option key={b.id} value={b.id}>{b.emoji} {b.nome}</option>)}
                    </select>
                </label>
                <label className="cenario-pronto-campo">
                    <span>Detalhe</span>
                    <select className="input-neon" value={detalhe} onChange={e => setDetalhe(e.target.value)}>
                        {DETALHES.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
                    </select>
                </label>
                <button type="button" className="btn-neon cenario-pronto-btn" onClick={() => setSemente(sementeAleatoria())} title="Gera outra versão deste bioma">🎲 Outra versão</button>
                <button type="button" className="btn-neon btn-green cenario-pronto-btn" onClick={() => { if (aoCriar({ bioma, semente, detalhe }) !== false) setAberto(false); }}>✅ Criar cena</button>
                <button type="button" className="btn-neon cenario-pronto-btn" onClick={() => setAberto(false)}>Fechar</button>
            </div>
            {previa ? <img className="cenario-pronto-previa" src={previa} alt={`Prévia do cenário ${bioma}`} /> : <div className="cenario-pronto-previa cenario-pronto-previa--vazia">Prévia indisponível neste navegador.</div>}
        </div>
    );
}
