import React, { useCallback, useState } from 'react';
import { useFichaAtiva, useCallSaveAtivo } from '../Ficha Def/FichaAlvoContext';
import { enviarParaFeed } from '../../services/firebase-sync';
import { ROTULO_ENERGIA_SUPORTE } from '../../services/suporte';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';
import { percDescansoCurto, motivoSemDescansoCurto, descansarCurto } from '../../core/descansoCurto';
import { ENERGIAS_CONVERSIVEIS, taxaDeConversao, planejarConversao, converterEnergia } from '../../core/converterEnergia';

const rotulo = (key) => ROTULO_ENERGIA_SUPORTE[key] || 'Vida';
const tela = (bruto) => Math.floor(bruto / FATOR_EXIBICAO_VITAIS).toLocaleString('pt-BR');

// ☕🔄 Descanso curto e conversão de energias (core/descansoCurto.js e core/converterEnergia.js). Só aparece para quem tem os efeitos.
export default function RecuperacaoNaFicha() {
    const { ficha, updateFicha, nome } = useFichaAtiva();
    const callSave = useCallSaveAtivo();
    const [form, setForm] = useState({ de: 'mana', para: 'chakra', pontos: '' });
    const perc = percDescansoCurto(ficha);
    const taxa = taxaDeConversao(ficha);

    const descansar = useCallback(() => {
        let ganhos = [];
        updateFicha((f) => { ganhos = descansarCurto(f); });
        if (!ganhos.length) return;
        callSave();
        const visiveis = ganhos.filter(g => g.ganho >= FATOR_EXIBICAO_VITAIS);
        if (visiveis.length) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `☕ ${nome} fez um descanso curto e recuperou ${visiveis.map(g => `${tela(g.ganho)} de ${rotulo(g.key)}`).join(', ')}.` });
    }, [updateFicha, callSave, nome]);

    const converter = useCallback(() => {
        let feito = null;
        updateFicha((f) => { feito = converterEnergia(f, form); });
        if (!feito || feito.erro) { alert((feito && feito.erro) || 'Não deu para converter.'); return; }
        callSave();
        setForm(a => ({ ...a, pontos: '' }));
        enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🔄 ${nome} converteu ${feito.saiTela.toLocaleString('pt-BR')} de ${rotulo(feito.de)} em ${feito.entraTela.toLocaleString('pt-BR')} de ${rotulo(feito.para)}.` });
    }, [updateFicha, callSave, form, nome]);

    if (!(perc > 0) && !(taxa > 0)) return null;
    const motivo = motivoSemDescansoCurto(ficha);
    const previa = taxa > 0 && String(form.pontos).trim() !== '' ? planejarConversao(ficha, form) : null;
    return (
        <section className="estados-secao anulacoes-ficha" aria-label="Recuperação e conversão">
            <h3 className="estados-secao-titulo">☕ Recuperação</h3>
            {perc > 0 && (
                <div className="estados-golpe-linha">
                    <button type="button" className="btn-neon btn-green grimorio-btn--sm" onClick={descansar} disabled={!!motivo} title={motivo || 'Recupera parte da Vida e das energias. Não devolve usos nem zera recargas.'}>☕ Descanso curto ({perc}%)</button>
                    {motivo && <span className="grimorio-form-dica">{motivo}</span>}
                </div>
            )}
            {taxa > 0 && (
                <div className="estados-golpe-linha" role="group" aria-label="Converter energia">
                    <span>🔄 Converter</span>
                    <input className="input-neon estados-golpe-num" type="number" min="1" step="1" aria-label="Quanto converter" placeholder="quanto" value={form.pontos} onChange={e => setForm({ ...form, pontos: e.target.value })} />
                    <span>de</span>
                    <select className="input-neon" aria-label="Energia que sai" value={form.de} onChange={e => setForm({ ...form, de: e.target.value })}>{ENERGIAS_CONVERSIVEIS.map(k => <option key={k} value={k}>{rotulo(k)}</option>)}</select>
                    <span>em</span>
                    <select className="input-neon" aria-label="Energia que entra" value={form.para} onChange={e => setForm({ ...form, para: e.target.value })}>{ENERGIAS_CONVERSIVEIS.map(k => <option key={k} value={k}>{rotulo(k)}</option>)}</select>
                    <button type="button" className="btn-neon grimorio-btn--sm" onClick={converter}>Converter</button>
                    <span className="grimorio-form-dica">
                        {previa ? (previa.erro || `Saem ${previa.saiTela.toLocaleString('pt-BR')} e entram ${previa.entraTela.toLocaleString('pt-BR')}.`) : `Chega ${taxa}% do que sai.`}
                    </span>
                </div>
            )}
        </section>
    );
}
