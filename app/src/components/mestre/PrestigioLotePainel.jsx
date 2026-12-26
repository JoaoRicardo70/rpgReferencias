import React, { useCallback, useMemo, useState } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { ehNpc, iconeTipoPersonagem } from '../../core/tipoPersonagem';
import { ehNomeFantasma } from '../../core/ilusoes';
import { getPontosPrestigioDisponiveis, lerQuantidadePrestigio } from '../../core/prestigioDistribuicao';
import { concederPrestigioEmLote } from '../../services/prestigioMestre';
import { enviarParaFeed } from '../../services/firebase-sync';
import PrestigioHistorico, { MotivoPrestigioCampos } from './PrestigioHistorico';

const fmt = (v) => (Number(v) || 0).toLocaleString('pt-BR');

// 🎖️ Pontos de Prestígio em lote (Mestre e Co-Mestre): define a quantidade, marca quem recebe e dá (ou tira) de uma vez.
// O jogador continua distribuindo os pontos na própria ficha (Mecânicas de Ascensão).
export default function PrestigioLotePainel() {
    const isMestre = useStore(s => s.isMestre);
    const personagens = useStore(s => s.personagens);
    const meuNome = useStore(s => s.meuNome);
    const minhaFicha = useStore(s => s.minhaFicha);
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [quantidade, setQuantidade] = useState('');
    const [marcados, setMarcados] = useState(() => new Set());
    const [mostrarNpcs, setMostrarNpcs] = useState(false);
    const [anunciar, setAnunciar] = useState(false);
    const [motivo, setMotivo] = useState('');
    const [detalhe, setDetalhe] = useState('');
    const [enviando, setEnviando] = useState(false);
    const [aberto, setAberto] = useState(false);

    const todas = useMemo(() => ({ ...(personagens || {}), ...(meuNome && minhaFicha ? { [sanitizarNome(meuNome)]: minhaFicha } : {}) }), [personagens, meuNome, minhaFicha]);
    const linhas = useMemo(() => Object.keys(todas)
        .filter(n => todas[n] && !ehNomeFantasma(n) && (mostrarNpcs || !ehNpc(todas[n])))
        .sort((a, b) => (Number(ehNpc(todas[a])) - Number(ehNpc(todas[b]))) || a.localeCompare(b))
        .map(n => ({ nome: n, ficha: todas[n], pontos: getPontosPrestigioDisponiveis(todas[n]) })), [todas, mostrarNpcs]);

    // Só conta quem ainda está na lista visível (um NPC marcado some ao esconder os NPCs).
    const escolhidos = useMemo(() => linhas.filter(l => marcados.has(l.nome)).map(l => l.nome), [linhas, marcados]);
    const qtd = lerQuantidadePrestigio(quantidade);

    const alternar = useCallback((nome) => {
        setMarcados(atual => { const novo = new Set(atual); if (novo.has(nome)) novo.delete(nome); else novo.add(nome); return novo; });
    }, []);
    const marcarTodos = useCallback(() => setMarcados(new Set(linhas.map(l => l.nome))), [linhas]);
    const limpar = useCallback(() => setMarcados(new Set()), []);

    const aplicar = useCallback(async (sinal) => {
        if (enviando || !qtd || escolhidos.length === 0) return;
        const verbo = sinal > 0 ? 'Dar' : 'Tirar';
        const prep = sinal > 0 ? 'para' : 'de';
        if (!window.confirm(`${verbo} ${fmt(qtd)} Ponto(s) de Prestígio ${prep} ${escolhidos.length} personagem(ns)?\n\n${escolhidos.join(', ')}`)) return;
        setEnviando(true);
        try {
            const { feitos, falhas } = await concederPrestigioEmLote(escolhidos, sinal * qtd, { motivo, detalhe });
            if (feitos.length > 0) {
                adicionarAviso?.(`🎖️ ${sinal > 0 ? '+' : '−'}${fmt(qtd)} Prestígio: ${feitos.join(', ')}.`, 'info');
                if (anunciar && sinal > 0) enviarParaFeed({ tipo: 'sistema', nome: 'SISTEMA', ts: Date.now(), texto: `🎖️ ${feitos.join(', ')} recebeu(ram) ${fmt(qtd)} Ponto(s) de Prestígio para distribuir.` });
                setMarcados(new Set());
                setDetalhe('');
            }
            if (falhas.length > 0) adicionarAviso?.(`Não foi possível gravar o Prestígio de: ${falhas.join(', ')}.`, 'alerta');
        } catch (e) {
            adicionarAviso?.('Não foi possível gravar os Pontos de Prestígio.', 'alerta');
        } finally {
            setEnviando(false);
        }
    }, [enviando, qtd, escolhidos, anunciar, motivo, detalhe, adicionarAviso]);

    if (!isMestre) return null;

    return (
        <details className="glass-panel ativo prestigio-lote" onToggle={e => { if (e.target === e.currentTarget) setAberto(e.currentTarget.open); }}>
            <summary>🎖️ Pontos de Prestígio em lote</summary>
            <p className="prestigio-lote-nota">Escolha a quantidade e marque quem recebe. Os pontos somam aos que cada personagem já tem para distribuir; o jogador distribui na própria ficha.</p>
            <div className="prestigio-lote-topo">
                <label className="prestigio-lote-campo">Quantidade
                    <input className="input-neon" type="number" min="1" max="100000" step="1" inputMode="numeric" aria-label="Quantidade de Pontos de Prestígio"
                        value={quantidade} onChange={e => setQuantidade(e.target.value)} placeholder="ex.: 5" />
                </label>
                <button type="button" className="btn-neon btn-gold" disabled={enviando || !qtd || escolhidos.length === 0} onClick={() => aplicar(1)}>
                    🎖️ Dar{qtd ? ` +${fmt(qtd)}` : ''}{escolhidos.length ? ` (${escolhidos.length})` : ''}
                </button>
                <button type="button" className="btn-neon btn-red" disabled={enviando || !qtd || escolhidos.length === 0} onClick={() => aplicar(-1)}>Tirar</button>
            </div>
            <MotivoPrestigioCampos motivo={motivo} detalhe={detalhe} onMotivo={setMotivo} onDetalhe={setDetalhe} />
            <div className="prestigio-lote-opcoes">
                <button type="button" className="btn-neon prestigio-lote-mini" onClick={marcarTodos}>Marcar todos</button>
                <button type="button" className="btn-neon prestigio-lote-mini" onClick={limpar}>Desmarcar</button>
                <label className="prestigio-lote-marca"><input type="checkbox" checked={mostrarNpcs} onChange={e => setMostrarNpcs(e.target.checked)} /> Mostrar NPCs</label>
                <label className="prestigio-lote-marca"><input type="checkbox" checked={anunciar} onChange={e => setAnunciar(e.target.checked)} /> Anunciar no Feed</label>
            </div>
            <div className="prestigio-lote-lista">
                {linhas.length === 0 && <div className="prestigio-lote-nota">Nenhum personagem na mesa.</div>}
                {linhas.map(l => (
                    <label key={l.nome} className={`prestigio-lote-linha${marcados.has(l.nome) ? ' marcada' : ''}`}>
                        <input type="checkbox" aria-label={`Dar Prestígio para ${l.nome}`} checked={marcados.has(l.nome)} onChange={() => alternar(l.nome)} />
                        <span className="prestigio-lote-nome">{iconeTipoPersonagem(l.ficha)} {l.nome}</span>
                        <span className="prestigio-lote-pontos" title="Pontos que ainda pode distribuir">{fmt(l.pontos)} disponível(is)</span>
                    </label>
                ))}
            </div>
            {aberto && <PrestigioHistorico />}
        </details>
    );
}
