import React, { useCallback, useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import { ehNpc } from '../../core/tipoPersonagem';
import { calcularMaximoAcoes } from '../../core/acoes';
import { vidaCombateValendo, participaDaVidaCombate } from '../../core/vidaCombate';
import { contarAtaques, simularDanoMedio, sugerirVida, combinarAtacantes, vidaMaximaExibida, LIMITE_ROUNDS } from '../../core/sugerirHp';
import { salvarCamposPersonagem } from '../../services/firebase-sync';

const fmt = (v) => Math.round(Number(v) || 0).toLocaleString('pt-BR');
const pct = (v) => `${Math.round((Number(v) || 0) * 100)}%`;
const LIMITE_GRUPO = 12;
const vantagensDaFicha = (ficha) => String((Number(ficha && ficha.ataqueConfig && ficha.ataqueConfig.vantagens) || 0) - (Number(ficha && ficha.ataqueConfig && ficha.ataqueConfig.desvantagens) || 0));
const ataquesSalvosDe = (ficha) => Object.values((ficha && ficha.ataqueConfig && ficha.ataqueConfig.ataquesSalvos) || {}).filter(Boolean);

// Um atacante do grupo, com os padrões da ficha. `vezesAtacado` vazio = automático (as Ações do NPC divididas pelo grupo).
function novoDoGrupo(nome, ficha) {
    const acoes = String((ficha && calcularMaximoAcoes(ficha).padrao) || 1);
    return { nome, salvoId: '', acoesInicio: acoes, acoesFim: acoes, atacaComBonus: true, contraAtaca: false, vezesAtacado: '', vantagens: vantagensDaFicha(ficha), taxaAcerto: '75' };
}
const vezesAtacadoNoGrupo = (npc, quantos) => Math.max(1, Math.ceil(((npc && calcularMaximoAcoes(npc).padrao) || 1) / Math.max(1, quantos)));

function Campo({ rotulo, children }) {
    return <label className="sugerir-hp-campo">{rotulo}{children}</label>;
}

// Um cartão por atacante na luta em grupo.
function AtacanteDoGrupo({ item, ficha, vezesAuto, mudar, remover }) {
    const campo = (chave, rotulo, extra = {}) => (
        <Campo rotulo={rotulo}><input className="input-neon" type="number" min="0" aria-label={`${rotulo} (${item.nome})`} value={item[chave]} onChange={e => mudar(chave, e.target.value)} {...extra} /></Campo>
    );
    const marca = (chave, rotulo) => (
        <label className="sugerir-hp-marca"><input type="checkbox" aria-label={`${rotulo} (${item.nome})`} checked={item[chave]} onChange={e => mudar(chave, e.target.checked)} /> {rotulo}</label>
    );
    return (
        <div className="sugerir-hp-atacante">
            <div className="sugerir-hp-atacante-topo"><strong>{item.nome}</strong><button type="button" className="btn-neon btn-red" aria-label={`Tirar ${item.nome} do grupo`} onClick={remover}>✖</button></div>
            <div className="sugerir-hp-grade">
                <Campo rotulo="Ataque simulado">
                    <select className="input-neon" aria-label={`Ataque simulado (${item.nome})`} value={item.salvoId} onChange={e => mudar('salvoId', e.target.value)}>
                        <option value="">Montagem atual da ficha</option>
                        {ataquesSalvosDe(ficha).map(a => <option key={a.id} value={a.id}>{a.nome}</option>)}
                    </select>
                </Campo>
                {campo('acoesInicio', 'Ações no início')}
                {campo('acoesFim', 'Ações no fim')}
                {campo('vantagens', 'Vantagens no Acerto', { min: undefined })}
                {campo('taxaAcerto', 'Acerta (%)', { max: '100' })}
                {marca('atacaComBonus', 'Usa Ações Bônus')}
                {marca('contraAtaca', 'Contra-ataca (Reações)')}
                {item.contraAtaca && campo('vezesAtacado', 'Vezes atacado por round', { placeholder: `automático: ${vezesAuto}` })}
            </div>
        </div>
    );
}

// ❤️ "Sugerir HP" (só o Mestre): escolhe o NPC, o(s) atacante(s) e a duração desejada; a Vida só muda se ele aplicar.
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
    const [modo, setModo] = useState('solo');
    const [grupo, setGrupo] = useState([]);
    const emGrupo = modo === 'grupo';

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
        setForm(f => ({ ...f, salvoId: '', acoesInicio: String(acoes), acoesFim: String(acoes), vantagens: vantagensDaFicha(ficha) }));
    }, [personagens]);

    const escolherNpc = useCallback((nome) => {
        setNomeNpc(nome); setResultado(null);
        setNomeAtacante(a => (a === nome ? '' : a));
        setGrupo(g => g.filter(x => x.nome !== nome));
        const ficha = (personagens || {})[nome];
        if (ficha) setForm(f => ({ ...f, vezesAtacado: String(calcularMaximoAcoes(ficha).padrao || 1) }));
    }, [personagens]);

    const trocarModo = useCallback((novo) => {
        setModo(novo); setResultado(null);
        // O atacante já escolhido no solo entra no grupo.
        if (novo === 'grupo' && grupo.length === 0 && nomeAtacante) {
            const { salvoId, acoesInicio, acoesFim, atacaComBonus, contraAtaca, vantagens, taxaAcerto } = form;
            setGrupo([{ ...novoDoGrupo(nomeAtacante, (personagens || {})[nomeAtacante]), salvoId, acoesInicio, acoesFim, atacaComBonus, contraAtaca, vantagens, taxaAcerto }]);
        }
    }, [grupo.length, nomeAtacante, personagens, form]);
    const adicionarAoGrupo = useCallback((nome) => {
        if (!nome) return;
        setResultado(null);
        setGrupo(g => (g.length >= LIMITE_GRUPO || g.some(x => x.nome === nome) ? g : [...g, novoDoGrupo(nome, (personagens || {})[nome])]));
    }, [personagens]);
    const mudarNoGrupo = useCallback((nome, campo, valor) => { setGrupo(g => g.map(x => (x.nome === nome ? { ...x, [campo]: valor } : x))); setResultado(null); }, []);
    const tirarDoGrupo = useCallback((nome) => { setGrupo(g => g.filter(x => x.nome !== nome)); setResultado(null); }, []);

    // O que entrou na conta (fichas, divisor de Poder e catálogo de Raças), para recusar um "Aplicar" com algo mudado.
    const assinaturaAtual = useCallback(() => JSON.stringify([divisorPoderMesa, cenario && cenario.racas, npc, ...(emGrupo ? grupo.map(x => (personagens || {})[x.nome]) : [atacante])]), [divisorPoderMesa, cenario, npc, emGrupo, grupo, personagens, atacante]);

    const calcularGrupo = useCallback(() => {
        const lista = [];
        for (const x of grupo) {
            let dano;
            try {
                dano = simularDanoMedio({ atacante: (personagens || {})[x.nome], salvoId: x.salvoId || null, nomeNpc, npc, vantagens: Number(x.vantagens), usarReducoes: form.usarReducoes, divisorPoderMesa, cenarioRacas: cenario });
            } catch (e) { dano = { erro: 'Não consegui simular o ataque desta ficha.' }; }
            if (dano.erro) { setResultado({ erro: `${x.nome}: ${dano.erro}` }); return; }
            const ataques = contarAtaques({ rounds: form.rounds, acoesInicio: x.acoesInicio, acoesFim: x.acoesFim, atacaComBonus: x.atacaComBonus, contraAtaca: x.contraAtaca, vezesAtacadoPorRound: x.vezesAtacado === '' ? vezesAtacadoNoGrupo(npc, grupo.length) : x.vezesAtacado });
            lista.push({ nome: x.nome, dano, ataques, taxaAcertoPct: x.taxaAcerto });
        }
        let total; let vida;
        try { total = combinarAtacantes(lista, npc); vida = sugerirVida({ dano: total, npc, ataques: 1, taxaAcertoPct: 100 }); } catch (e) { vida = { erro: 'Não consegui calcular a Vida desta ficha.' }; }
        if (vida.erro) { setResultado({ erro: `${vida.erro}${vida.hpSemAjuste ? ` (com o Poder atual seriam ${fmt(vida.hpSemAjuste)}).` : ''}` }); return; }
        const partes = (vida.danoNovo || total).partes;
        setResultado({ grupo: true, assinatura: assinaturaAtual(), dano: total, vida, partes, partesHoje: total.partes, hp: vida.hp, npc: nomeNpc, rounds: Math.min(LIMITE_ROUNDS, Number(form.rounds) || 0), faltando: lista.filter(a => a.dano.faltando > 0).map(a => a.nome) });
    }, [grupo, personagens, nomeNpc, npc, form, divisorPoderMesa, cenario, assinaturaAtual]);

    const calcular = useCallback(() => {
        if (emGrupo) { calcularGrupo(); return; }
        let dano;
        try {
            dano = simularDanoMedio({ atacante, salvoId: form.salvoId || null, nomeNpc, npc, vantagens: Number(form.vantagens), usarReducoes: form.usarReducoes, divisorPoderMesa, cenarioRacas: cenario });
        } catch (e) { dano = { erro: 'Não consegui simular o ataque desta ficha.' }; }
        if (dano.erro) { setResultado({ erro: dano.erro }); return; }
        const ataques = contarAtaques({ rounds: form.rounds, acoesInicio: form.acoesInicio, acoesFim: form.acoesFim, atacaComBonus: form.atacaComBonus, contraAtaca: form.contraAtaca, vezesAtacadoPorRound: form.vezesAtacado });
        let vida;
        try { vida = sugerirVida({ dano, npc, ataques, taxaAcertoPct: form.taxaAcerto }); } catch (e) { vida = { erro: 'Não consegui calcular a Vida desta ficha.' }; }
        if (vida.erro) { setResultado({ erro: `${vida.erro}${vida.hpSemAjuste ? ` (com o Poder atual seriam ${fmt(vida.hpSemAjuste)}).` : ''}` }); return; }
        setResultado({ assinatura: assinaturaAtual(), dano, vida, ataques, hp: vida.hp, npc: nomeNpc, rounds: Math.min(LIMITE_ROUNDS, Number(form.rounds) || 0) });
    }, [emGrupo, calcularGrupo, assinaturaAtual, atacante, npc, nomeNpc, form, divisorPoderMesa, cenario]);

    const aplicar = useCallback(() => {
        if (!resultado || !resultado.hp || !resultado.vida || !npc || resultado.npc !== nomeNpc) return;
        // A conta vale para as fichas como estavam no cálculo: se alguma mudou, calcule de novo.
        if (resultado.assinatura !== assinaturaAtual()) { setResultado(null); adicionarAviso('Uma das fichas ou o Poder da mesa mudou depois do cálculo. Clique em Calcular de novo.', 'alerta'); return; }
        const { base, maxBruto } = resultado.vida;
        if (!window.confirm(`Mudar a Vida máxima de ${nomeNpc} de ${fmt(vidaMaximaExibida(npc))} para ${fmt(resultado.hp)} e encher a Vida?\n\nO Poder Calculado dele também muda (a Vida entra no Poder).`)) return;
        salvarCamposPersonagem(nomeNpc, { 'vida/base': base, 'vida/atual': Math.round(maxBruto) }).then((ok) => {
            adicionarAviso(ok ? `Vida de ${nomeNpc} atualizada para ${fmt(resultado.hp)}.` : `Não foi possível gravar a Vida de ${nomeNpc}.`, ok ? 'info' : 'alerta');
        });
    }, [resultado, npc, assinaturaAtual, nomeNpc, adicionarAviso]);

    if (!isMestre) return null;
    const salvos = ataquesSalvosDe(atacante);
    // ⚖️ A Vida entra no Poder: quando o Poder novo derruba muito o dano, a sugestão fica perto da "trava" em que ninguém mais fere o NPC.
    const danoHoje = resultado && !resultado.erro ? resultado.dano.esperado : 0;
    const danoDepois = resultado && !resultado.erro && resultado.vida.danoNovo ? resultado.vida.danoNovo.esperado : 0;
    const quedaPorPoder = resultado && !resultado.erro && resultado.hp > 0 && danoHoje > 0 && danoDepois < danoHoje * 0.7 ? 1 - danoDepois / danoHoje : 0;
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
                <Campo rotulo="Tipo de luta">
                    <select className="input-neon" value={modo} onChange={e => trocarModo(e.target.value)}>
                        <option value="solo">Solo (um contra o NPC)</option>
                        <option value="grupo">Grupo (vários contra o NPC)</option>
                    </select>
                </Campo>
                {numero('rounds', 'Rounds que a luta deve durar', { step: '0.5', max: String(LIMITE_ROUNDS) })}
                {!emGrupo && (<>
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
                {numero('acoesInicio', 'Ações do atacante no início')}
                {numero('acoesFim', 'Ações do atacante no fim')}
                {numero('vantagens', 'Vantagens no Acerto (some as de classe e efeitos)', { min: undefined })}
                {numero('taxaAcerto', 'Ataques que acertam (%)', { max: '100' })}
                {marca('atacaComBonus', 'Ataca também com as Ações Bônus')}
                {marca('contraAtaca', 'Contra-ataca gastando Reações (Instinto)')}
                {form.contraAtaca && numero('vezesAtacado', 'Vezes que é atacado por round')}
                </>)}
                {marca('usarReducoes', 'Contar as Reduções da ficha do NPC')}
            </div>
            {emGrupo && (
                <div className="sugerir-hp-grupo">
                    {grupo.map(x => <AtacanteDoGrupo key={x.nome} item={x} ficha={(personagens || {})[x.nome]} vezesAuto={vezesAtacadoNoGrupo(npc, grupo.length)} mudar={(campo, valor) => mudarNoGrupo(x.nome, campo, valor)} remover={() => tirarDoGrupo(x.nome)} />)}
                    <Campo rotulo="Adicionar ao grupo">
                        <select className="input-neon" value="" disabled={grupo.length >= LIMITE_GRUPO} onChange={e => adicionarAoGrupo(e.target.value)}>
                            <option value="">Escolha...</option>
                            {nomes.filter(n => n !== nomeNpc && !grupo.some(x => x.nome === n)).map(n => <option key={n} value={n}>{n}</option>)}
                        </select>
                    </Campo>
                </div>
            )}
            <button type="button" className="btn-neon" onClick={calcular} disabled={!npc || (emGrupo ? grupo.length === 0 : !atacante)}>Calcular</button>
            {resultado && resultado.erro && <p className="sugerir-hp-nota" role="alert">{resultado.erro}</p>}
            {resultado && !resultado.erro && (
                <div className="sugerir-hp-resultado">
                    <div>HP sugerido para <strong>{resultado.npc}</strong> aguentar {resultado.rounds} rounds{resultado.grupo ? ` contra ${resultado.partes.length} atacante(s)` : ''}:</div>
                    <div className="sugerir-hp-valor">{fmt(resultado.hp)}</div>
                    <div className="sugerir-hp-nota">Vida máxima hoje: {fmt(vidaMaximaExibida(npc))}</div>
                    {resultado.grupo ? (
                        <ul className="sugerir-hp-partes" aria-label="Quanto cada atacante contribui">
                            {resultado.partes.map((x, i) => (
                                <li key={x.nome} className="sugerir-hp-nota"><strong>{x.nome}</strong>: {fmt(x.total)} na luta ({pct(resultado.hp > 0 ? x.total / Math.max(1, resultado.partes.reduce((t, y) => t + y.total, 0)) : 0)}) · {fmt(x.esperado)} por acerto · {Math.round(x.ataques * 10) / 10} ataques{x.esperado <= 0 ? (resultado.partesHoje[i].esperado > 0 ? ' · ⚠️ deixa de causar dano com a Vida nova' : ' · ⚠️ não causa dano neste NPC') : (x.total <= 0 ? ' · sem ataques ou acertos nesta luta' : '')}</li>
                            ))}
                        </ul>
                    ) : (
                        <div className="sugerir-hp-nota">
                            Dano médio por acerto, já com a Vida nova: <strong>{fmt(resultado.vida.danoNovo ? resultado.vida.danoNovo.esperado : 0)}</strong> (sem Crítico {fmt(resultado.vida.danoNovo && resultado.vida.danoNovo.semCritico)} em {pct(resultado.dano.chances.nenhum)} · Crítico {fmt(resultado.vida.danoNovo && resultado.vida.danoNovo.critico)} em {pct(resultado.dano.chances.normal)} · Fatal {fmt(resultado.vida.danoNovo && resultado.vida.danoNovo.fatal)} em {pct(resultado.dano.chances.fatal)}).
                        </div>
                    )}
                    {resultado.hp > 0 && <div className="sugerir-hp-nota">⚖️ Poder do NPC: {fmt(resultado.dano.poderNpc)} → <strong>{fmt(resultado.vida.poderDepois)}</strong> (a Vida entra no Poder, e {resultado.grupo ? 'o total da luta' : 'o dano'} com o Poder de hoje seria {fmt(resultado.dano.esperado)}).</div>}
                    {quedaPorPoder > 0 && (
                        <div className="sugerir-hp-nota" role="status">⚠️ Com essa Vida o Poder do NPC sobe tanto que o dano causado nele cai {pct(quedaPorPoder)}. A luta dura mais pela diferença de Poder do que pela Vida, e um pouco a mais pode impedir qualquer dano. Para alongar sem mexer no Poder, use a Vida de Combate neste NPC.</div>
                    )}
                    {resultado.vida.precisa > 0 && resultado.hp > resultado.vida.precisa * 1.05 && <div className="sugerir-hp-nota">A conta pedia {fmt(resultado.vida.precisa)}, mas a Vida desta ficha sobe em degraus: {fmt(resultado.hp)} é o valor possível mais próximo.</div>}
                    {resultado.hp === 0 && <div className="sugerir-hp-nota">Nada a sugerir: nenhum ataque acerta, ou ninguém causa dano neste NPC com as fichas como estão.</div>}
                    {!resultado.grupo && <div className="sugerir-hp-nota">Ataques na luta: {Math.round(resultado.ataques * 10) / 10} · acertando {form.taxaAcerto}%.</div>}
                    {resultado.grupo && resultado.faltando.length > 0 && <div className="sugerir-hp-nota">⚠️ Há habilidades do ataque salvo que não estão ativas (ficaram de fora) em: {resultado.faltando.join(', ')}.</div>}
                    {resultado.dano.faltando > 0 && <div className="sugerir-hp-nota">⚠️ {resultado.dano.faltando} habilidade(s)/magia(s) do ataque salvo não estão ativas e ficaram de fora.</div>}
                    {resultado.hp > 0 && <button type="button" className="btn-neon" onClick={aplicar}>Aplicar como Vida máxima</button>}
                </div>
            )}
        </details>
    );
}
