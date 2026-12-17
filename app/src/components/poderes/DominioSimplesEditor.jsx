import React, { useState } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { normalizarDominioSimples, RAIO_DOMINIO_SIMPLES_PADRAO, RAIO_DOMINIO_SIMPLES_MAX } from '../../core/dominioSimples';
import { ehExpansao } from '../../core/expansaoDominio';

// 🛡️ Marca um item do Grimório como Domínio Simples (core/dominioSimples.js). Os efeitos especiais são os do próprio item;
// o custo de manter fica no formulário (custo por turno).
export default function DominioSimplesEditor({ poder }) {
    const { updateFicha } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const [aberto, setAberto] = useState(false);
    const [raio, setRaio] = useState('');
    // Uso direto nunca fica ligado: não pode ser Domínio Simples.
    if (!poder || ehExpansao(poder) || poder.uso === 'direto') return null;
    const config = normalizarDominioSimples(poder.dominioSimples);

    const gravar = (valor) => {
        updateFicha((f) => {
            const p = (f.poderes || []).find(x => x && String(x.id) === String(poder.id));
            if (!p) return;
            if (valor) p.dominioSimples = valor; else delete p.dominioSimples;
        });
        callSave();
    };
    const abrir = () => { setRaio(String(config ? config.raio : RAIO_DOMINIO_SIMPLES_PADRAO)); setAberto(true); };
    const salvar = () => { gravar(normalizarDominioSimples({ raio })); setAberto(false); };

    // O botão de marcar só aparece nas Habilidades (o Domínio Simples é uma Habilidade); um item já marcado mostra em qualquer aba.
    if (!config && !aberto) {
        if (!['habilidade', 'habilidadeRaca'].includes(poder.categoria || 'habilidade')) return null;
        return (
            <div className="dominio-simples-editor">
                <button type="button" className="hab-titulo" onClick={abrir}>▶ 🛡️ Tornar um Domínio Simples</button>
            </div>
        );
    }
    return (
        <div className="dominio-simples-editor">
            <button type="button" className="hab-titulo" aria-expanded={aberto} onClick={() => (aberto ? setAberto(false) : abrir())}>
                {aberto ? '▼' : '▶'} 🛡️ Domínio Simples
            </button>
            {!aberto && config && <div className="uso-direto-selos"><span className="hab-selo">Área de {config.raio} casa(s) em volta</span>{poder.ativa && <span className="hab-selo dominio-simples-selo-ativo">Ativo</span>}</div>}
            {aberto && (
                <div className="hab-form">
                    <label>Área em volta do usuário (casas)
                        <input className="input-neon hab-form-curto" type="number" min="1" max={RAIO_DOMINIO_SIMPLES_MAX} value={raio} onChange={e => setRaio(e.target.value)} />
                    </label>
                    <p className="grimorio-form-dica hab-form-largo">Ligado: seus golpes contra quem está dentro ignoram Resistências (Imunidade vira Resistência); você pode contra-atacar com a Reação quem te atacar de dentro; e as Expansões de Domínio não te impõem efeitos negativos nem Acerto Garantido. O custo de manter fica no formulário (Reescrever).</p>
                    <div className="hab-form-largo hab-acoes">
                        <button type="button" className="btn-neon btn-green" onClick={salvar}>Salvar</button>
                        {config && <button type="button" className="btn-neon btn-red" onClick={() => { gravar(null); setAberto(false); }}>Deixar de ser Domínio Simples</button>}
                        <button type="button" className="btn-neon" onClick={() => setAberto(false)}>Cancelar</button>
                    </div>
                </div>
            )}
        </div>
    );
}
