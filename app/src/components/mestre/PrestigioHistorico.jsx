import React, { useCallback, useEffect, useMemo, useState } from 'react';
import useStore from '../../stores/useStore';
import {
    MOTIVOS_PRESTIGIO, LIMITE_DETALHE_PRESTIGIO, PAGINA_HISTORICO_PRESTIGIO, SEM_MOTIVO, rotuloMotivoPrestigio,
    lerHistoricoPrestigio, filtrarHistoricoPrestigio, somarHistoricoPrestigio,
} from '../../core/prestigioHistorico';
import { acompanharHistoricoPrestigio, mudarMotivoPrestigio } from '../../services/prestigioHistorico';

const fmt = (v) => (Number(v) || 0).toLocaleString('pt-BR');
const quando = (ts) => (ts ? new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'sem data');

// Motivo + detalhe livre. Usado ao dar os pontos e ao corrigir um registro do histórico.
export function MotivoPrestigioCampos({ motivo, detalhe, onMotivo, onDetalhe }) {
    return (
        <div className="prestigio-motivo">
            <label className="prestigio-lote-campo">Motivo
                <select className="input-neon" value={motivo} onChange={e => onMotivo(e.target.value)}>
                    <option value="">Sem motivo</option>
                    {MOTIVOS_PRESTIGIO.map(m => <option key={m.id} value={m.id}>{m.rotulo}</option>)}
                </select>
            </label>
            <label className="prestigio-lote-campo prestigio-motivo-detalhe">Detalhe (opcional)
                <input className="input-neon" type="text" maxLength={LIMITE_DETALHE_PRESTIGIO} value={detalhe}
                    onChange={e => onDetalhe(e.target.value)} placeholder="ex.: treino de um mês com a Forma ligada" />
            </label>
        </div>
    );
}

function LinhaHistorico({ r }) {
    const adicionarAviso = useStore(s => s.adicionarAviso);
    const [rascunho, setRascunho] = useState(null);
    // Não espera a resposta: a lista já mostra o motivo novo, e sem conexão ele é enviado quando ela voltar.
    const salvar = useCallback(() => {
        mudarMotivoPrestigio(r.id, rascunho).then(ok => { if (!ok) adicionarAviso?.('Não foi possível salvar o motivo.', 'alerta'); });
        setRascunho(null);
    }, [r.id, rascunho, adicionarAviso]);

    return (
        <li className={`prestigio-hist-linha${r.delta < 0 ? ' prestigio-hist-linha--menos' : ''}`}>
            <div className="prestigio-hist-topo">
                <b className="prestigio-hist-delta">{r.delta > 0 ? '+' : '−'}{fmt(Math.abs(r.delta))}</b>
                <span className="prestigio-lote-nome">{r.personagem}</span>
                <span className="prestigio-hist-meta">por {r.por} · {quando(r.ts)}</span>
            </div>
            {rascunho ? (
                <>
                    <MotivoPrestigioCampos motivo={rascunho.motivo} detalhe={rascunho.detalhe}
                        onMotivo={motivo => setRascunho(d => ({ ...d, motivo }))} onDetalhe={detalhe => setRascunho(d => ({ ...d, detalhe }))} />
                    <div className="prestigio-lote-opcoes">
                        <button type="button" className="btn-neon btn-gold prestigio-lote-mini" onClick={salvar}>Salvar motivo</button>
                        <button type="button" className="btn-neon prestigio-lote-mini" onClick={() => setRascunho(null)}>Cancelar</button>
                    </div>
                </>
            ) : (
                <div className="prestigio-hist-motivo">
                    <span>{[rotuloMotivoPrestigio(r.motivo), r.detalhe].filter(Boolean).join(' · ') || 'Sem motivo'}</span>
                    <span className="prestigio-hist-meta">ficou com {fmt(r.depois)}{r.origem === 'ficha' ? ' · mudado na ficha' : ''}</span>
                    <button type="button" className="btn-neon prestigio-lote-mini" aria-label={`Editar o motivo de ${r.personagem}, ${quando(r.ts)}`}
                        onClick={() => setRascunho({ motivo: r.motivo, detalhe: r.detalhe })}>✏️</button>
                </div>
            )}
        </li>
    );
}

// 📜 Histórico de Pontos de Prestígio (Mestre e Co-Mestre). Só lê do Firebase enquanto está aberto.
export default function PrestigioHistorico() {
    const isMestre = useStore(s => s.isMestre);
    const mesaId = useStore(s => s.mesaId);
    const [aberto, setAberto] = useState(false);
    const [bruto, setBruto] = useState(null);
    const [falhou, setFalhou] = useState(false);
    const [limite, setLimite] = useState(PAGINA_HISTORICO_PRESTIGIO);
    const [personagem, setPersonagem] = useState('');
    const [motivo, setMotivo] = useState('');

    useEffect(() => { setBruto(null); setPersonagem(''); }, [mesaId]);
    useEffect(() => {
        if (!aberto || !isMestre) return undefined;
        setFalhou(false);
        return acompanharHistoricoPrestigio(setBruto, limite, () => setFalhou(true));
    }, [aberto, isMestre, mesaId, limite]);

    const lista = useMemo(() => lerHistoricoPrestigio(bruto), [bruto]);
    const nomes = useMemo(() => [...new Set(lista.map(r => r.personagem))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [lista]);
    const visiveis = useMemo(() => filtrarHistoricoPrestigio(lista, { personagem, motivo }), [lista, personagem, motivo]);
    const total = useMemo(() => somarHistoricoPrestigio(visiveis), [visiveis]);
    const temMais = !!bruto && Object.keys(bruto).length >= limite;

    if (!isMestre) return null;
    return (
        <details className="prestigio-hist" onToggle={e => { if (e.target === e.currentTarget) setAberto(e.currentTarget.open); }}>
            <summary>📜 Histórico de Prestígio</summary>
            {aberto && (
                <>
                    <div className="prestigio-motivo">
                        <label className="prestigio-lote-campo">Personagem
                            <select className="input-neon" value={personagem} onChange={e => setPersonagem(e.target.value)}>
                                <option value="">Todos</option>
                                {nomes.map(n => <option key={n} value={n}>{n}</option>)}
                            </select>
                        </label>
                        <label className="prestigio-lote-campo">Motivo
                            <select className="input-neon" value={motivo} onChange={e => setMotivo(e.target.value)}>
                                <option value="">Todos</option>
                                {MOTIVOS_PRESTIGIO.map(m => <option key={m.id} value={m.id}>{m.rotulo}</option>)}
                                <option value={SEM_MOTIVO}>Sem motivo</option>
                            </select>
                        </label>
                    </div>
                    {falhou && <p className="prestigio-lote-nota" role="alert">Não foi possível ler o histórico.</p>}
                    {!falhou && bruto === null && <p className="prestigio-lote-nota">Carregando…</p>}
                    {bruto !== null && lista.length === 0 && <p className="prestigio-lote-nota">Nenhum registro ainda. O histórico guarda o que for dado a partir de agora.</p>}
                    {lista.length > 0 && visiveis.length === 0 && <p className="prestigio-lote-nota">Nada com este filtro{temMais ? ' nos registros carregados. Use "Carregar mais antigos" para procurar antes deles' : ''}.</p>}
                    {visiveis.length > 0 && (
                        <>
                            <p className="prestigio-hist-total">
                                Recebidos: <b>{fmt(total.recebidos)}</b>{total.retirados > 0 && <> · Retirados: <b>{fmt(total.retirados)}</b></>}
                                {temMais && ' (só dos registros carregados)'}
                            </p>
                            <ul className="prestigio-hist-lista">{visiveis.map(r => <LinhaHistorico key={r.id} r={r} />)}</ul>
                        </>
                    )}
                    {temMais && <button type="button" className="btn-neon prestigio-lote-mini" onClick={() => setLimite(l => l + PAGINA_HISTORICO_PRESTIGIO)}>Carregar mais antigos</button>}
                </>
            )}
        </details>
    );
}
