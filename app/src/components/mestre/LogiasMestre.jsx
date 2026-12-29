import React, { useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import { ELEMENTOS_LOGIA, chaveDoNome, comLogia, logiaLigada, logiasLiberadas } from '../../core/modoLogia';
import { getTipoPersonagem, TIPO_JOGADOR } from '../../core/tipoPersonagem';
import { enviarParaFeed, salvarCamposPersonagem, salvarCenarioCompleto, salvarFichaSilencioso } from '../../services/firebase-sync';

const NOME = new Map(ELEMENTOS_LOGIA.map(e => [e.id, `${e.icone} ${e.nome}`]));
const GRUPOS = Object.values(ELEMENTOS_LOGIA.reduce((g, e) => { (g[e.categoria] = g[e.categoria] || { titulo: e.categoria, itens: [] }).itens.push(e); return g; }, {}));

// 🌫️ O Mestre libera (ou retira) o Modo Logia de um personagem e também liga e desliga o de qualquer um (NPCs). `nomes` = personagens da mesa.
export default function LogiasMestre({ nomes }) {
    const cenario = useStore(s => s.cenario);
    const personagens = useStore(s => s.personagens);
    const meuNome = useStore(s => s.meuNome);
    const minhaFicha = useStore(s => s.minhaFicha);
    const updateFicha = useStore(s => s.updateFicha);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [nome, setNome] = useState('');
    const [elemento, setElemento] = useState('');
    const fichaDe = (n) => (n === meuNome ? minhaFicha : (personagens || {})[n]);
    const linhas = useMemo(() => nomes.flatMap(n => logiasLiberadas(cenario, n).map(e => ({ nome: n, elemento: e }))), [nomes, cenario]);
    const falhou = () => adicionarAviso?.('Não foi possível gravar o Modo Logia no servidor.', 'alerta');

    const ligar = (n, id) => {
        if (n === meuNome) { updateFicha((f) => { f.logiaAtiva = id; }); salvarFichaSilencioso(); return; }
        Promise.resolve(salvarCamposPersonagem(n, { logiaAtiva: id })).then((ok) => { if (ok === false) falhou(); });
    };
    const liberar = (n, id, sim) => {
        const novo = JSON.parse(JSON.stringify(useStore.getState().cenario || {}));
        novo.logias = comLogia(novo.logias, n, id, sim);
        Promise.resolve(salvarCenarioCompleto(novo)).then((ok) => { if (ok === false) falhou(); });
        if (!sim && fichaDe(n) && fichaDe(n).logiaAtiva === id) ligar(n, null);
        // O de um NPC é segredo do Mestre: só o de jogador é anunciado.
        if (sim && getTipoPersonagem(fichaDe(n)) === TIPO_JOGADOR) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', texto: `🌫️ ${n} despertou o Modo Logia de ${NOME.get(id)}!`, ts: Date.now() });
    };

    return (
        <>
            <p className="cenario-dano-nota">🌫️ Modo Logia: só você libera, e não depende do Domínio. Ligado, o personagem não sofre dano de ataques Físicos sem energia (Corpo não conta), nem com Dano Verdadeiro ou Lacerante, e o corpo dele conta como o elemento.</p>
            {linhas.map(({ nome: n, elemento: e }) => {
                const ligada = logiaLigada(fichaDe(n), n, cenario) === e;
                return (
                    <div key={`${chaveDoNome(n)}:${e}`} className="cenario-dano-linha">
                        <span><strong>{n}</strong>: {NOME.get(e)}</span>
                        <label><input type="checkbox" aria-label={`Modo Logia de ${n} em ${NOME.get(e)} ligado`} checked={ligada} onChange={() => ligar(n, ligada ? null : e)} /> ligado agora</label>
                        <button type="button" className="btn-neon btn-red" aria-label={`Retirar o Modo Logia de ${n} em ${NOME.get(e)}`} onClick={() => liberar(n, e, false)}>✖</button>
                    </div>
                );
            })}
            <div className="cenario-dano-linha">
                <select className="input-neon" aria-label="Personagem do Modo Logia" value={nome} onChange={ev => setNome(ev.target.value)}>
                    <option value="">Personagem…</option>
                    {nomes.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
                <select className="input-neon" aria-label="Elemento do Modo Logia" value={elemento} onChange={ev => setElemento(ev.target.value)}>
                    <option value="">Elemento…</option>
                    {GRUPOS.map(g => <optgroup key={g.titulo} label={g.titulo}>{g.itens.map(e => <option key={e.id} value={e.id}>{e.icone} {e.nome}</option>)}</optgroup>)}
                </select>
                <button type="button" className="btn-neon" disabled={!nome || !elemento || logiasLiberadas(cenario, nome).includes(elemento)} onClick={() => { liberar(nome, elemento, true); setElemento(''); }}>🌫️ Liberar</button>
            </div>
        </>
    );
}
