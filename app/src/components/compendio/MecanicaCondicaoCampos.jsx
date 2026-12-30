import React, { useCallback } from 'react';
import { ENERGIAS_DO_GOLPE_FRACO, LIMITE_CUSTO_MAIS, CONTA_COMO, PERCENTUAIS_DA_CONDICAO, normalizarMecanica } from '../../core/estadosDaMesa';
import { lerDadoDeDano } from '../../core/danoDados';
import { nomeDoEstado } from '../../core/condicoes';

const ROTULO_PERCENTUAL = { evasiva: 'Evasiva', resistencia: 'Resistência', mov: 'Deslocamento', cura: 'Cura recebida' };

function CampoDado({ rotulo, dica, valor, onMudar }) {
    return (
        <label className="estados-golpe-check" title={dica}>{rotulo}
            <input className="input-neon estados-golpe-num" type="text" placeholder="2d6" aria-label={rotulo} aria-invalid={!!valor && !lerDadoDeDano(valor)} value={valor || ''} onChange={e => onMudar(e.target.value)} />
        </label>
    );
}

function CampoNumero({ rotulo, max, valor, onMudar }) {
    return (
        <label className="estados-golpe-check">{rotulo}
            <input className="input-neon estados-golpe-num" type="number" min="0" max={max} aria-label={rotulo} value={valor ?? ''} onChange={e => onMudar(e.target.value)} />
        </label>
    );
}

// 🧪 Mecânica de uma condição criada pelo Mestre (core/estadosDaMesa.js). Tudo é opcional: vazio = só um marcador.
export default function MecanicaCondicaoCampos({ mecanica, onChange }) {
    const m = mecanica || {};
    const mudar = useCallback((campo, valor) => onChange({ ...(mecanica || {}), [campo]: valor }), [mecanica, onChange]);
    const temEfeito = Object.keys(normalizarMecanica(m)).length > 0;
    return (
        <fieldset className="condicao-mecanica">
            <legend>⚙️ O que ela faz (opcional)</legend>
            <p className="descricoes-ataque-dica">A condição acumula até 6 cargas e pode ser causada por golpes, Técnicas e gatilhos. Dados e porcentagens valem por carga.</p>
            <div className="estados-golpe-linha">
                <CampoDado rotulo="💥 Dano extra ao ser atingido" dica="Somado a todo golpe que acertar o portador, de quem for" valor={m.danoAtingido} onMudar={v => mudar('danoAtingido', v)} />
                <CampoDado rotulo="🩸 Dano no começo do turno" dica="Dano direto, como Sangrando" valor={m.danoTurno} onMudar={v => mudar('danoTurno', v)} />
            </div>
            <div className="estados-golpe-linha">
                <CampoNumero rotulo="Desvantagens em ataques" max={3} valor={m.desvAtaque} onMudar={v => mudar('desvAtaque', v)} />
                <CampoNumero rotulo="Desvantagens em testes" max={3} valor={m.desvTestes} onMudar={v => mudar('desvTestes', v)} />
                <CampoNumero rotulo="Vantagens de quem ataca" max={2} valor={m.vantContra} onMudar={v => mudar('vantContra', v)} />
            </div>
            <div className="estados-golpe-linha">
                {PERCENTUAIS_DA_CONDICAO.map(k => <CampoNumero key={k} rotulo={`${ROTULO_PERCENTUAL[k]} -%`} max={100} valor={m[k]} onMudar={v => mudar(k, v)} />)}
            </div>
            <div className="estados-golpe-linha">
                <CampoNumero rotulo="Poder dos golpes do portador -%" max={100} valor={m.golpeFraco} onMudar={v => mudar('golpeFraco', v)} />
                <label className="estados-golpe-check">só nos golpes com
                    <select className="input-neon" aria-label="Energia dos golpes enfraquecidos" value={m.golpeFracoEnergia || ''} onChange={e => mudar('golpeFracoEnergia', e.target.value)}>
                        <option value="">qualquer energia</option>
                        {ENERGIAS_DO_GOLPE_FRACO.map(k => <option key={k} value={k}>{k}</option>)}
                    </select>
                </label>
            </div>
            <div className="estados-golpe-linha">
                <CampoNumero rotulo="Gastar energia custa +%" max={LIMITE_CUSTO_MAIS} valor={m.custoMais} onMudar={v => mudar('custoMais', v)} />
                <label className="estados-golpe-check">ao gastar
                    <select className="input-neon" aria-label="Energia que fica mais cara" value={m.custoMaisEnergia || ''} onChange={e => mudar('custoMaisEnergia', e.target.value)}>
                        <option value="">qualquer energia</option>
                        {ENERGIAS_DO_GOLPE_FRACO.map(k => <option key={k} value={k}>{k}</option>)}
                    </select>
                </label>
            </div>
            <p className="descricoes-ataque-dica">🔋 Escolha a energia que a condição prejudica: causada com a que vence essa energia (Aura &gt; Mana &gt; Chakra &gt; Aura), ela entra mais forte.</p>
            <div className="estados-golpe-linha">
                <label className="estados-golpe-check">Conta como
                    <select className="input-neon" aria-label="Conta como" value={m.contaComo || ''} onChange={e => mudar('contaComo', e.target.value)}>
                        <option value="">nenhum outro estado</option>
                        {CONTA_COMO.map(id => <option key={id} value={id}>{nomeDoEstado(id)}</option>)}
                    </select>
                </label>
                <label className="estados-golpe-check"><input type="checkbox" checked={!!m.perdeTurno} onChange={e => mudar('perdeTurno', e.target.checked)} /> perde o turno</label>
                <label className="estados-golpe-check"><input type="checkbox" checked={!!m.perdeCargaComDano} onChange={e => mudar('perdeCargaComDano', e.target.checked)} /> perde 1 carga ao sofrer dano</label>
            </div>
            {!temEfeito && <p className="descricoes-ataque-dica">Sem nada preenchido, ela é só um marcador: serve de condição para outros efeitos.</p>}
        </fieldset>
    );
}
