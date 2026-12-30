import React, { useCallback, useEffect, useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import LogiasMestre from './LogiasMestre';
import { ELEMENTOS_DO_GOLPE } from '../../core/elementos';
import { FONTE_MESTRE, LIMITE_MARCAS, MAX_TURNOS_DA_ENERGIA, PADRAO_VANTAGENS, concentracoesDe, lerConfigVantagens, relacaoElemental, rotuloElemento } from '../../core/vantagemElemental';
import { FONTE_CENA, elementosDaCena, emVoltaNaMesa } from '../../core/elementosEmVolta';
import { ehNomeFantasma } from '../../core/ilusoes';
import { salvarCenarioCompleto } from '../../services/firebase-sync';

// Só os que mudam algum golpe: Vida, Morte, Vazio, Energia e os Kekkei não servem de marca.
const COM_INTERACAO = ELEMENTOS_DO_GOLPE.filter(e => ELEMENTOS_DO_GOLPE.some(o => relacaoElemental(o.id, e.id)));
const GRUPOS = Object.values(COM_INTERACAO.reduce((g, e) => { (g[e.categoria] = g[e.categoria] || { titulo: e.categoria, itens: [] }).itens.push(e); return g; }, {}));

const NUMEROS = ['emSi', 'emVolta', 'energia', 'energiaEfeito', 'energiaTurnos'];

function CampoPercentual({ rotulo, valor, aoGravar }) {
    const [texto, setTexto] = useState(String(valor));
    useEffect(() => { setTexto(String(valor)); }, [valor]);
    const gravar = () => {
        const n = parseFloat(String(texto).replace(',', '.'));
        const limpo = Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : valor;
        setTexto(String(limpo));
        if (limpo !== valor) aoGravar(limpo);
    };
    return (
        <label>{rotulo} <input type="number" className="input-neon cenario-dano-bonus" min="0" max="100" value={texto} onChange={e => setTexto(e.target.value)} onBlur={gravar} onKeyDown={e => { if (e.key === 'Enter') gravar(); }} /> %</label>
    );
}

// 🌊 Vantagens entre elementos (core/vantagemElemental.js), só o Mestre: porcentagens, ligar/desligar e pôr um elemento em alguém.
export default function VantagensElementaisPainel() {
    const isMestre = useStore(s => s.isMestre);
    const cenario = useStore(s => s.cenario);
    const personagens = useStore(s => s.personagens);
    const meuNome = useStore(s => s.meuNome);
    const minhaFicha = useStore(s => s.minhaFicha);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [nome, setNome] = useState('');
    const [elemento, setElemento] = useState('');
    const [onde, setOnde] = useState('si');
    const cfg = useMemo(() => lerConfigVantagens(cenario), [cenario]);
    const nomes = useMemo(() => [...new Set([meuNome, ...Object.keys(personagens || {})].filter(n => n && !ehNomeFantasma(n)))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [personagens, meuNome]);

    const gravar = useCallback((mudar) => {
        const novo = JSON.parse(JSON.stringify(useStore.getState().cenario || {}));
        const atual = lerConfigVantagens(novo);
        novo.vantagensElementais = { ...atual, ...mudar(atual) };
        Promise.resolve(salvarCenarioCompleto(novo)).then((ok) => { if (ok === false) adicionarAviso?.('Não foi possível gravar as vantagens elementais no servidor.', 'alerta'); });
    }, [adicionarAviso]);

    const marcar = () => {
        if (!nome || !elemento) return;
        gravar(a => ({ marcas: [...a.marcas.filter(m => !(m.nome === nome && m.elemento === elemento)), { id: `ve_${Date.now().toString(36)}`, nome, elemento, onde }].slice(-LIMITE_MARCAS) }));
        setElemento('');
    };

    const cenaId = (cenario && cenario.ativa) || 'default';
    const daCena = elementosDaCena(cenario, cenaId);
    const gravarCena = (mudar) => {
        const novo = JSON.parse(JSON.stringify(useStore.getState().cenario || {}));
        const id = novo.ativa || 'default';
        if (!novo.lista) novo.lista = {};
        if (!novo.lista[id]) novo.lista[id] = { nome: 'Cenário Inicial' };
        novo.lista[id].elementos = mudar(elementosDaCena(novo, id));
        Promise.resolve(salvarCenarioCompleto(novo)).then((ok) => { if (ok === false) adicionarAviso?.('Não foi possível gravar o elemento da Cena no servidor.', 'alerta'); });
    };

    // O que o app já detecta sozinho (Formas e Poderes ligados, arma imbuída, efeitos; Zonas, auras e Expansões em volta).
    const detectados = useMemo(() => (isMestre ? nomes : []).map((n) => {
        const ficha = n === meuNome ? minhaFicha : (personagens || {})[n];
        return { nome: n, itens: concentracoesDe(ficha, n, cenario, emVoltaNaMesa(ficha, cenario)).filter(i => i.fonte !== FONTE_MESTRE && i.fonte !== FONTE_CENA) };
    }).filter(d => d.itens.length > 0), [isMestre, nomes, personagens, meuNome, minhaFicha, cenario]);

    if (!isMestre) return null;
    return (
        <details className="glass-panel ativo cenario-dano">
            <summary>🌊 Vantagens Elementais e Modo Logia {cfg.ligado ? (cfg.marcas.length > 0 ? `(${cfg.marcas.length} marca(s))` : '') : '(desligadas)'}</summary>
            <p className="cenario-dano-nota">Um golpe forte contra o elemento que está no alvo causa mais dano; um fraco, menos. O Domínio de quem está em fraqueza diminui isso: cada nível a mais tira 1/4. Dano Verdadeiro ignora. A energia muda também os efeitos que o golpe deixa: a que vence os deixa mais fortes e longos, a que perde os deixa mais fracos.</p>
            <div className="cenario-dano-linha">
                <label><input type="checkbox" checked={cfg.ligado} onChange={e => { const ligado = e.target.checked; gravar(() => ({ ligado })); }} /> Ligadas</label>
                <CampoPercentual rotulo="Elemento no alvo" valor={cfg.emSi} aoGravar={v => gravar(() => ({ emSi: v }))} />
                <CampoPercentual rotulo="Só em volta dele" valor={cfg.emVolta} aoGravar={v => gravar(() => ({ emVolta: v }))} />
                <CampoPercentual rotulo="Energia (Aura > Mana > Chakra > Aura)" valor={cfg.energia} aoGravar={v => gravar(() => ({ energia: v }))} />
                <CampoPercentual rotulo="Força dos efeitos pela energia" valor={cfg.energiaEfeito} aoGravar={v => gravar(() => ({ energiaEfeito: v }))} />
                <label>Turnos a mais pela energia{' '}
                    <select className="input-neon" value={cfg.energiaTurnos} onChange={e => { const energiaTurnos = Number(e.target.value); gravar(() => ({ energiaTurnos })); }}>
                        {Array.from({ length: MAX_TURNOS_DA_ENERGIA + 1 }, (_, i) => <option key={i} value={i}>{i}</option>)}
                    </select>
                </label>
                {NUMEROS.some(k => cfg[k] !== PADRAO_VANTAGENS[k]) && <button type="button" className="btn-neon" onClick={() => gravar(() => Object.fromEntries(NUMEROS.map(k => [k, PADRAO_VANTAGENS[k]])))}>Voltar ao padrão</button>}
            </div>
            {detectados.length > 0 && (
                <ul className="vantagens-detectados" aria-label="Detectados nas fichas">
                    {detectados.map(d => <li key={d.nome}><strong>{d.nome}</strong>: {d.itens.map(i => `${rotuloElemento(i.elemento)} (${i.onde === 'volta' ? 'em volta, ' : ''}${i.fonte})`).join(', ')}</li>)}
                </ul>
            )}
            <p className="cenario-dano-nota">Elementos da Cena ativa{cenario?.lista?.[cenaId]?.nome ? ` (${cenario.lista[cenaId].nome})` : ''}: ficam em volta de todos que estão nela (chuva: Água; floresta: Natureza). Se um modificador de "Cenário e Tipos de Dano" já faz isso, use só um dos dois.</p>
            <div className="cenario-dano-linha">
                {daCena.map(e => <button key={e} type="button" className="btn-neon" aria-label={`Tirar ${rotuloElemento(e)} da Cena`} onClick={() => gravarCena(l => l.filter(x => x !== e))}>{rotuloElemento(e)} ✖</button>)}
                <select className="input-neon" aria-label="Pôr um elemento na Cena" value="" onChange={(ev) => { const id = ev.target.value; if (id) gravarCena(l => (l.includes(id) ? l : [...l, id])); }}>
                    <option value="">+ Elemento da Cena…</option>
                    {GRUPOS.map(g => <optgroup key={g.titulo} label={g.titulo}>{g.itens.filter(e => !daCena.includes(e.id)).map(e => <option key={e.id} value={e.id}>{e.icone} {e.nome}</option>)}</optgroup>)}
                </select>
            </div>
            <p className="cenario-dano-nota">Pôr um elemento em alguém (vale até você tirar):</p>
            {cfg.marcas.map(m => (
                <div key={m.id} className="cenario-dano-linha">
                    <span><strong>{m.nome}</strong>: {rotuloElemento(m.elemento)} ({m.onde === 'volta' ? 'em volta' : 'em si'})</span>
                    <button type="button" className="btn-neon btn-red" aria-label={`Tirar ${rotuloElemento(m.elemento)} de ${m.nome}`} onClick={() => gravar(a => ({ marcas: a.marcas.filter(x => x.id !== m.id) }))}>✖</button>
                </div>
            ))}
            <div className="cenario-dano-linha">
                <select className="input-neon" aria-label="Personagem da marca" value={nome} onChange={e => setNome(e.target.value)}>
                    <option value="">Personagem…</option>
                    {nomes.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
                <select className="input-neon" aria-label="Elemento da marca" value={elemento} onChange={e => setElemento(e.target.value)}>
                    <option value="">Elemento…</option>
                    {GRUPOS.map(g => <optgroup key={g.titulo} label={g.titulo}>{g.itens.map(e => <option key={e.id} value={e.id}>{e.icone} {e.nome}</option>)}</optgroup>)}
                </select>
                <select className="input-neon" aria-label="Onde está o elemento" value={onde} onChange={e => setOnde(e.target.value)}>
                    <option value="si">em si</option>
                    <option value="volta">em volta</option>
                </select>
                <button type="button" className="btn-neon" disabled={!nome || !elemento} onClick={marcar}>+ Marcar</button>
            </div>
            <LogiasMestre nomes={nomes} />
        </details>
    );
}
