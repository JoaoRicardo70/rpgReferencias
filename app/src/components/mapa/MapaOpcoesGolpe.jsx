import React, { useState } from 'react';
import { ENERGIAS_GOLPE, ROTULO_ENERGIA_GOLPE, OPCOES_GOLPE_PADRAO, algumaAceitaComoPoder, getMargemMaximaComoPoder, habilidadeAceitaComoPoder } from '../../core/opcoesGolpe';
import { getMargemCusto, limitarPercComoPoder } from '../../core/custoPoder';
import { energiaDaTecnica, tecnicaEhFlexivel, tecnicaEhFixa, ROTULO_ENERGIA_TECNICA } from '../../core/energiaTecnica';
import CampoPercCusto from '../shared/CampoPercCusto';

// ⚙️ Janelinha dos atalhos de ataque do Mapa (core/opcoesGolpe.js): Energia, débito e "conjurar como Poder" só para ESTE golpe.
//   tipo 'salvo'   → ataque salvo (configuração): energia pode ser a salva ou outra; débito sim/não; como Poder se for cabível.
//   tipo 'formula' → fórmula do Modo Deus: energia (ou nenhuma) e % de custo; não existe "como Poder" aqui.
// `habilidades` = poderes/magias do ataque salvo (para saber se "como Poder" cabe); `ficha` = a ficha de quem ataca.
export default function MapaOpcoesGolpe({ tipo, nome, ficha, habilidades = [], padraoFormula = null, aoConfirmar, aoCancelar }) {
    const [energia, setEnergia] = useState(tipo === 'formula' ? ((padraoFormula && padraoFormula.energiaTipo) || 'nenhum') : OPCOES_GOLPE_PADRAO.energia);
    const [debitar, setDebitar] = useState(true);
    const [comoPoder, setComoPoder] = useState(OPCOES_GOLPE_PADRAO.comoPoder);
    const [perc, setPerc] = useState('');
    const [custo, setCusto] = useState(padraoFormula && padraoFormula.energiaCusto ? String(padraoFormula.energiaCusto) : '');
    const cabeComoPoder = tipo === 'salvo' && algumaAceitaComoPoder(ficha, habilidades);
    const maxPerc = getMargemMaximaComoPoder(ficha, habilidades);

    const confirmar = () => {
        if (tipo === 'formula') {
            // Sem débito = energia 'nenhum' (mesmo significado do campo ⚡ Débito do Modo Deus).
            aoConfirmar({ energiaTipo: debitar ? energia : 'nenhum', energiaCusto: parseFloat(custo) || 0 });
            return;
        }
        aoConfirmar({ energia, debitar, comoPoder: cabeComoPoder ? comoPoder : 'padrao', percComoPoder: comoPoder === 'sim' && perc !== '' ? parseFloat(perc) : undefined });
    };

    return (
        <div className="golpe-opcoes" role="dialog" aria-label={`Opções do golpe ${nome}`}>
            <div className="golpe-opcoes-titulo">⚙️ {nome}</div>
            <label className="golpe-opcoes-campo">
                <span>Energia</span>
                <select className="input-neon" value={energia} onChange={e => setEnergia(e.target.value)} disabled={!debitar && tipo === 'formula'}>
                    {tipo === 'formula'
                        ? <option value="nenhum">Nenhuma</option>
                        : <option value="padrao">A do ataque salvo</option>}
                    {ENERGIAS_GOLPE.map(en => <option key={en} value={en}>{ROTULO_ENERGIA_GOLPE[en]}</option>)}
                </select>
            </label>
            {tipo === 'formula' && (
                <label className="golpe-opcoes-campo">
                    <span>Custo (% do máximo)</span>
                    <input className="input-neon" type="number" min="0" step="any" value={custo} onChange={e => setCusto(e.target.value)} />
                </label>
            )}
            <label className="golpe-opcoes-marca">
                <input type="checkbox" checked={debitar} onChange={e => setDebitar(e.target.checked)} />
                {' '}Debitar a energia da ficha
            </label>
            {cabeComoPoder && (
                <div className="golpe-opcoes-campo">
                    <span>Conjurar como Poder (0% de energia)</span>
                    <select className="input-neon" value={comoPoder} onChange={e => setComoPoder(e.target.value)}>
                        <option value="padrao">Como está salvo</option>
                        <option value="sim">Sim</option>
                        <option value="nao">Não</option>
                    </select>
                </div>
            )}
            {cabeComoPoder && comoPoder === 'sim' && (
                <label className="golpe-opcoes-campo">
                    <span>Custo do benefício (%{maxPerc > 0 ? `, até ${maxPerc}` : ''})</span>
                    <input className="input-neon" type="number" min="0" step="any" value={perc} placeholder="máximo" onChange={e => setPerc(e.target.value)} />
                </label>
            )}
            <div className="golpe-opcoes-botoes">
                <button type="button" className="btn-neon btn-red" onClick={confirmar}>▶ ROLAR</button>
                <button type="button" className="btn-neon" onClick={aoCancelar}>Cancelar</button>
            </div>
        </div>
    );
}

// ⚙️ Opções de uma Técnica Elemental memorizada (atalho do Mapa): Energia da combustão e "conjurar como Poder" (+ %).
// Diferente das opções por golpe acima, isto fica gravado NA técnica (os mesmos campos da aba Ataque) e vale nos próximos ataques.
export function MapaOpcoesElemental({ tecnica, ficha, aoAjustar, aoFechar }) {
    const aceitaComoPoder = habilidadeAceitaComoPoder(ficha, tecnica);
    const margem = getMargemCusto(tecnica);
    const percAtual = limitarPercComoPoder(tecnica, tecnica.percComoPoder);
    // ⇄ Flexível: escolhe a energia aqui. 🔒 Kekkei: energia fixa (core/energiaTecnica.js).
    const energiaAtual = energiaDaTecnica(ficha, tecnica);
    const flexivel = tecnicaEhFlexivel(tecnica);
    const fixa = tecnicaEhFixa(tecnica);
    const opcoesEnergia = fixa ? [energiaAtual] : (ENERGIAS_GOLPE.includes(energiaAtual) ? ENERGIAS_GOLPE : [...ENERGIAS_GOLPE, energiaAtual]);
    return (
        <div className="golpe-opcoes" role="dialog" aria-label={`Opções de ${tecnica.nome || 'técnica'}`}>
            <div className="golpe-opcoes-titulo">⚙️ {tecnica.nome || 'Técnica'}</div>
            <label className="golpe-opcoes-campo">
                <span>Energia da combustão{flexivel ? ' (⇄ flexível: escolha)' : fixa ? ' (🔒 fixa: Kekkei)' : ''}</span>
                <select className="input-neon" value={energiaAtual} disabled={fixa} onChange={e => aoAjustar(tecnica.id, { energiaCombustao: e.target.value })}>
                    {opcoesEnergia.map(en => <option key={en} value={en}>{ROTULO_ENERGIA_GOLPE[en] || ROTULO_ENERGIA_TECNICA[en] || en}</option>)}
                </select>
            </label>
            {aceitaComoPoder && (
                <label className="golpe-opcoes-marca">
                    <input type="checkbox" checked={!!tecnica.comoPoder} onChange={e => aoAjustar(tecnica.id, { comoPoder: e.target.checked })} />
                    {' '}Conjurar como Poder (0% de energia)
                </label>
            )}
            {aceitaComoPoder && tecnica.comoPoder && (
                <label className="golpe-opcoes-campo">
                    <span>Custo do benefício ({margem.min}% a {margem.max}%)</span>
                    <input className="input-neon" type="number" min={margem.min} max={margem.max} step="any" value={percAtual} onChange={e => aoAjustar(tecnica.id, { percComoPoder: e.target.value })} />
                </label>
            )}
            {margem.max > margem.min && !!ficha?.[energiaAtual] && !(aceitaComoPoder && tecnica.comoPoder) && (
                <label className="golpe-opcoes-campo">
                    <span>Energia gasta ({margem.min}% a {margem.max}%)</span>
                    <CampoPercCusto hab={tecnica} valor={tecnica.percCusto} aoMudar={v => aoAjustar(tecnica.id, { percCusto: v ?? margem.min })} rotulo="Energia gasta (%)" />
                </label>
            )}
            <div className="golpe-opcoes-botoes">
                <button type="button" className="btn-neon" onClick={aoFechar}>Fechar</button>
            </div>
        </div>
    );
}
