import React, { useCallback, useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import { ehNpc } from '../../core/tipoPersonagem';
import { calcularMaximoAcoes } from '../../core/acoes';
import { vidaCombateValendo, participaDaVidaCombate } from '../../core/vidaCombate';
import { contarAtaques, simularDanoMedio, sugerirVida, vidaMaximaExibida, LIMITE_ROUNDS } from '../../core/sugerirHp';
import { salvarCamposPersonagem } from '../../services/firebase-sync';

const fmt = (v) => Math.round(Number(v) || 0).toLocaleString('pt-BR');
const pct = (v) => `${Math.round((Number(v) || 0) * 100)}%`;

function Campo({ rotulo, children }) {
    return <label className="sugerir-hp-campo">{rotulo}{children}</label>;
}

// ❤️ "Sugerir HP" (só o Mestre): escolhe o NPC, o atacante e a duração desejada; a Vida só muda se ele aplicar.
export default function SugerirHpPainel() {
    const isMestre = useStore(s => s.isMestre);
    const personagens = useStore(s => s.personagens);
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);
    const cenario = useStore(s => s.cenario);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [nomeNpc, setNomeNpc] = useState('');
    const [nomeAtacante, setNomeAtacante] = useState('');
    const [form, setForm] = useState({ salvoId: '', rounds: '4.5', acoesInicio: '1', acoesFim: '1', atacaComBonus: true, contraAtaca: false, vezesAtacado: '1', vantagens: '0', taxaAcerto: '75', usarReducoes: true });
    const [resultado, setResultado] = useState(null);

    const nomes = useMemo(() => Object.keys(personagens || {}).sort((a, b) => a.localeCompare(b)), [personagens]);
    const npcs = useMemo(() => nomes.filter(n => ehNpc(personagens[n])), [nomes, personagens]);
    const atacante = nomeAtacante ? (personagens || {})[nomeAtacante] : null;
    const npc = nomeNpc ? (personagens || {})[nomeNpc] : null;

    const mudar = useCallback((campo, valor) => { setForm(f => ({ ...f, [campo]: valor })); setResultado(null); }, []);

    const escolherAtacante = useCallback((nome) => {
        setNomeAtacante(nome); setResultado(null);
        const ficha = (personagens || {})[nome];
        if (!ficha) return;
        const acoes = calcularMaximoAcoes(ficha).padrao || 1;
        setForm(f => ({ ...f, salvoId: '', acoesInicio: String(acoes), acoesFim: String(acoes), vantagens: String((Number(ficha.ataqueConfig && ficha.ataqueConfig.vantagens) || 0) - (Number(ficha.ataqueConfig && ficha.ataqueConfig.desvantagens) || 0)) }));
    }, [personagens]);

    const escolherNpc = useCallback((nome) => {
        setNomeNpc(nome); setResultado(null);
        setNomeAtacante(a => (a === nome ? '' : a));
        const ficha = (personagens || {})[nome];
        if (ficha) setForm(f => ({ ...f, vezesAtacado: String(calcularMaximoAcoes(ficha).padrao || 1) }));
    }, [personagens]);

    const calcular = useCallback(() => {
        let dano;
        try {
            dano = simularDanoMedio({ atacante, salvoId: form.salvoId || null, nomeNpc, npc, vantagens: Number(form.vantagens), usarReducoes: form.usarReducoes, divisorPoderMesa, cenarioRacas: cenario });
        } catch (e) { dano = { erro: 'Não consegui simular o ataque desta ficha.' }; }
        if (dano.erro) { setResultado({ erro: dano.erro }); return; }
        const ataques = contarAtaques({ rounds: form.rounds, acoesInicio: form.acoesInicio, acoesFim: form.acoesFim, atacaComBonus: form.atacaComBonus, contraAtaca: form.contraAtaca, vezesAtacadoPorRound: form.vezesAtacado });
        let vida;
        try { vida = sugerirVida({ dano, npc, ataques, taxaAcertoPct: form.taxaAcerto }); } catch (e) { vida = { erro: 'Não consegui calcular a Vida desta ficha.' }; }
        if (vida.erro) { setResultado({ erro: `${vida.erro}${vida.hpSemAjuste ? ` (com o Poder atual seriam ${fmt(vida.hpSemAjuste)}).` : ''}` }); return; }
        setResultado({ assinatura: JSON.stringify([npc, atacante]), dano, vida, ataques, hp: vida.hp, npc: nomeNpc, rounds: Math.min(LIMITE_ROUNDS, Number(form.rounds) || 0) });
    }, [atacante, npc, nomeNpc, form, divisorPoderMesa, cenario]);

    const aplicar = useCallback(() => {
        if (!resultado || !resultado.hp || !resultado.vida || !npc || resultado.npc !== nomeNpc) return;
        // A conta vale para as fichas como estavam no cálculo: se alguma mudou, calcule de novo.
        if (resultado.assinatura !== JSON.stringify([npc, atacante])) { setResultado(null); adicionarAviso('Uma das fichas mudou depois do cálculo. Clique em Calcular de novo.', 'alerta'); return; }
        const { base, maxBruto } = resultado.vida;
        if (!window.confirm(`Mudar a Vida máxima de ${nomeNpc} de ${fmt(vidaMaximaExibida(npc))} para ${fmt(resultado.hp)} e encher a Vida?\n\nO Poder Calculado dele também muda (a Vida entra no Poder).`)) return;
        salvarCamposPersonagem(nomeNpc, { 'vida/base': base, 'vida/atual': Math.round(maxBruto) }).then((ok) => {
            adicionarAviso(ok ? `Vida de ${nomeNpc} atualizada para ${fmt(resultado.hp)}.` : `Não foi possível gravar a Vida de ${nomeNpc}.`, ok ? 'info' : 'alerta');
        });
    }, [resultado, npc, atacante, nomeNpc, adicionarAviso]);

    if (!isMestre) return null;
    const salvos = Object.values((atacante && atacante.ataqueConfig && atacante.ataqueConfig.ataquesSalvos) || {}).filter(Boolean);
    const numero = (campo, rotulo, extra = {}) => (
        <Campo rotulo={rotulo}><input className="input-neon" type="number" min="0" value={form[campo]} onChange={e => mudar(campo, e.target.value)} {...extra} /></Campo>
    );
    const marca = (campo, rotulo) => (
        <label className="sugerir-hp-marca"><input type="checkbox" checked={form[campo]} onChange={e => mudar(campo, e.target.checked)} /> {rotulo}</label>
    );

    return (
        <details className="glass-panel ativo sugerir-hp">
            <summary>❤️ Sugerir HP de um NPC / Boss</summary>
            <p className="sugerir-hp-nota">Usa as fichas como estão agora: ligue antes as Formas e Poderes que costumam estar ativos nos dois lados.</p>
            {npc && vidaCombateValendo(cenario) && participaDaVidaCombate(npc) && <p className="sugerir-hp-nota" role="alert">⚠️ Este NPC está usando a Vida de Combate: a duração dele é ajustada no painel da Vida de Combate, e esta sugestão não considera a régua.</p>}
            <div className="sugerir-hp-grade">
                <Campo rotulo="NPC / Boss">
                    <select className="input-neon" value={nomeNpc} onChange={e => escolherNpc(e.target.value)}>
                        <option value="">Escolha...</option>
                        {npcs.map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                </Campo>
                <Campo rotulo="Atacante principal">
                    <select className="input-neon" value={nomeAtacante} onChange={e => escolherAtacante(e.target.value)}>
                        <option value="">Escolha...</option>
                        {nomes.filter(n => n !== nomeNpc).map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                </Campo>
                <Campo rotulo="Ataque simulado">
                    <select className="input-neon" value={form.salvoId} onChange={e => mudar('salvoId', e.target.value)}>
                        <option value="">Montagem atual da ficha</option>
                        {salvos.map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
                    </select>
                </Campo>
                {numero('rounds', 'Rounds que a luta deve durar', { step: '0.5', max: String(LIMITE_ROUNDS) })}
                {numero('acoesInicio', 'Ações do atacante no início')}
                {numero('acoesFim', 'Ações do atacante no fim')}
                {numero('vantagens', 'Vantagens no Acerto (some as de classe e efeitos)', { min: undefined })}
                {numero('taxaAcerto', 'Ataques que acertam (%)', { max: '100' })}
                {marca('atacaComBonus', 'Ataca também com as Ações Bônus')}
                {marca('contraAtaca', 'Contra-ataca gastando Reações (Instinto)')}
                {form.contraAtaca && numero('vezesAtacado', 'Vezes que é atacado por round')}
                {marca('usarReducoes', 'Contar as Reduções da ficha do NPC')}
            </div>
            <button type="button" className="btn-neon" onClick={calcular} disabled={!npc || !atacante}>Calcular</button>
            {resultado && resultado.erro && <p className="sugerir-hp-nota" role="alert">{resultado.erro}</p>}
            {resultado && !resultado.erro && (
                <div className="sugerir-hp-resultado">
                    <div>HP sugerido para <strong>{resultado.npc}</strong> aguentar {resultado.rounds} rounds:</div>
                    <div className="sugerir-hp-valor">{fmt(resultado.hp)}</div>
                    <div className="sugerir-hp-nota">Vida máxima hoje: {fmt(vidaMaximaExibida(npc))}</div>
                    <div className="sugerir-hp-nota">
                        Dano médio por acerto, já com a Vida nova: <strong>{fmt(resultado.vida.danoNovo ? resultado.vida.danoNovo.esperado : 0)}</strong> (sem Crítico {fmt(resultado.vida.danoNovo && resultado.vida.danoNovo.semCritico)} em {pct(resultado.dano.chances.nenhum)} · Crítico {fmt(resultado.vida.danoNovo && resultado.vida.danoNovo.critico)} em {pct(resultado.dano.chances.normal)} · Fatal {fmt(resultado.vida.danoNovo && resultado.vida.danoNovo.fatal)} em {pct(resultado.dano.chances.fatal)}).
                    </div>
                    {resultado.hp > 0 && <div className="sugerir-hp-nota">⚖️ Poder do NPC: {fmt(resultado.dano.poderNpc)} → <strong>{fmt(resultado.vida.poderDepois)}</strong> (a Vida entra no Poder, e o dano com o Poder de hoje seria {fmt(resultado.dano.esperado)}).</div>}
                    {resultado.vida.precisa > 0 && resultado.hp > resultado.vida.precisa * 1.05 && <div className="sugerir-hp-nota">A conta pedia {fmt(resultado.vida.precisa)}, mas a Vida desta ficha sobe em degraus: {fmt(resultado.hp)} é o valor possível mais próximo.</div>}
                    {resultado.hp === 0 && <div className="sugerir-hp-nota">Nada a sugerir: nenhum ataque acerta, ou o atacante não causa dano neste NPC com as fichas como estão.</div>}
                    <div className="sugerir-hp-nota">Ataques na luta: {Math.round(resultado.ataques * 10) / 10} · acertando {form.taxaAcerto}%.</div>
                    {resultado.dano.faltando > 0 && <div className="sugerir-hp-nota">⚠️ {resultado.dano.faltando} habilidade(s)/magia(s) do ataque salvo não estão ativas e ficaram de fora.</div>}
                    {resultado.hp > 0 && <button type="button" className="btn-neon" onClick={aplicar}>Aplicar como Vida máxima</button>}
                </div>
            )}
        </details>
    );
}
