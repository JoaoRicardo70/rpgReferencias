import React from 'react';
import useStore from '../../stores/useStore';
import SeletorFormaArma from '../shared/SeletorFormaArma';
import { LIMITE_FORMAS_ARMA } from '../../core/formasDaArma';
import { parseDadoDano } from '../../core/armaEspiritualDano';
import { tiposArmaDaMesa } from '../../core/requisitosHabilidade';
import { acertarDependentes, desligarOQuePerdeuRequisito } from '../../core/custoPorTurno';

const listaDe = (v) => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : [])).filter(f => f && typeof f === 'object');

// 📜 Contrato e 🔁 formas de combate da relíquia (core/contratoArma.js, core/formasDaArma.js), dentro do Relicário.
// `chave`: 'armaEspiritual' (padrão) ou 'fantasmaNobre'.
// O Mestre cria e edita; o dono só troca a forma em uso (se a arma não estiver travada).
export default function ArmaFormas({ ficha, updateFicha, salvar, podeEditar, podeTrocar, renderAtributos, chave = 'armaEspiritual' }) {
    const cenario = useStore(s => s.cenario);
    const arma = (ficha && ficha[chave]) || {};
    const formas = listaDe(arma.formasArma);

    const mudarArma = (fn) => updateFicha((f) => { if (!f[chave]) f[chave] = {}; fn(f[chave], f); });
    const mudarForma = (id, campo, valor) => mudarArma((a, f) => {
        a.formasArma = listaDe(a.formasArma);
        const alvo = a.formasArma.find(x => x.id === id);
        if (alvo) alvo[campo] = valor;
        if (campo === 'armaTipo' && a.formaArmaId === id) desligarOQuePerdeuRequisito(f);
    });
    const criar = () => {
        mudarArma((a) => { a.formasArma = [...listaDe(a.formasArma), { id: `fa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, nome: '', dano: '', armaTipo: '', atributos: [] }]; });
        salvar();
    };
    const apagar = (forma) => {
        if (!window.confirm(`Apagar a forma "${forma.nome || 'sem nome'}"?`)) return;
        mudarArma((a, f) => {
            a.formasArma = listaDe(a.formasArma).filter(x => x.id !== forma.id);
            if (a.formaArmaId === forma.id) { delete a.formaArmaId; desligarOQuePerdeuRequisito(f); }
        });
        salvar();
    };
    const alternarContrato = (marcado) => {
        let guardadas = [];
        mudarArma((a, f) => { if (marcado) { a.contrato = true; guardadas = acertarDependentes(f).guardadas; } else delete a.contrato; });
        salvar();
        if (guardadas.length > 0) alert(`O contrato começou a valer: ${guardadas.join(', ')} saiu da mão.`);
    };

    if (!podeEditar && formas.length === 0 && arma.contrato !== true) return null;
    return (
        <div className="arma-formas">
            {podeEditar ? (
                <label className="arma-formas-contrato">
                    <input type="checkbox" checked={arma.contrato === true} onChange={e => alternarContrato(e.target.checked)} />
                    📜 Contrato: com ela em uso, não dá para empunhar outra arma (o efeito "ignora_contrato" suspende)
                </label>
            ) : arma.contrato === true && <div className="arma-formas-contrato">📜 Contrato: com ela em uso, você não pode empunhar outra arma.</div>}

            <SeletorFormaArma ficha={ficha} bloqueado={!podeTrocar} chave={chave} />

            {podeEditar && formas.map(f => (
                <div key={f.id} className="hab-form arma-forma">
                    <label>Nome <input className="input-neon" type="text" maxLength={40} value={f.nome || ''} placeholder="Ex: Io-iôs" onChange={e => mudarForma(f.id, 'nome', e.target.value)} onBlur={salvar} /></label>
                    <label>Dano <input className="input-neon hab-form-curto" type="text" maxLength={60} value={f.dano || ''} placeholder="250d4" onChange={e => mudarForma(f.id, 'dano', e.target.value)} onBlur={salvar} /></label>
                    <label>Tipo de arma
                        <select className="input-neon" value={f.armaTipo || ''} onChange={e => { mudarForma(f.id, 'armaTipo', e.target.value); salvar(); }}>
                            <option value="">o da arma</option>
                            {tiposArmaDaMesa(cenario, f.armaTipo).map(t => <option key={t.id} value={t.id}>{t.rotulo}</option>)}
                        </select>
                    </label>
                    <button type="button" className="btn-neon btn-red" onClick={() => apagar(f)} aria-label={`Apagar a forma ${f.nome || 'sem nome'}`}>✖</button>
                    {String(f.dano || '').trim() && !parseDadoDano(f.dano) && <p className="grimorio-form-dica hab-form-largo">Esse dano não é um dado válido (ex.: 250d4): vale o dano da arma.</p>}
                    <div className="hab-form-largo">{renderAtributos({ lista: f.atributos, dica: 'vazio = usa os atributos da arma', aoGravar: (nova) => { mudarForma(f.id, 'atributos', nova); salvar(); } })}</div>
                </div>
            ))}
            {podeEditar && formas.length < LIMITE_FORMAS_ARMA && <button type="button" className="btn-neon" onClick={criar}>+ Forma de combate</button>}
        </div>
    );
}
