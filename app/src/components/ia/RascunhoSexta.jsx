import React, { useCallback, useEffect, useMemo, useState } from 'react';
import useStore, { sanitizarNome } from '../../stores/useStore';
import { auth } from '../../services/firebase-config';
import { podeAplicarDireto } from '../../core/confiancaSexta';
import { TIPOS_PEDIDO_JOGADOR } from '../../core/sextaFeiraCriacao';
import { useFichaAtiva } from '../Ficha Def/FichaAlvoContext';
import { linhasDoRascunho, revelarRascunho, VALIDADE_ACAO_RASCUNHO_MS } from '../../core/rascunhoSexta';
import { rolarAteODestaque } from '../../core/destaqueSexta';

const INTERVALO_ESCRITA = 40; // ms entre um quadro e outro da "digitação"
// Rascunhos que já foram "digitados" uma vez: voltar à página depois mostra o texto pronto, sem redigitar.
const jaEscritos = new Set();
// 🔐 O nick da conta logada (a parte antes do @), para a confiança do criador (core/confiancaSexta.js).
const nickDaConta = () => { try { return String(auth?.currentUser?.email || '').split('@')[0]; } catch (e) { return ''; } };
const semAnimacao = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ✍️ O rascunho que a Sexta-Feira está escrevendo na MINHA ficha (core/rascunhoSexta.js), no topo da lista onde a
// criação vai ficar (Poderes, Elementos ou Arsenal). Nada aqui é gravado direto: os botões ✅ Aprovar / 🗑️ Descartar
// pedem ao cartão da conversa (store.acaoRascunhoSexta → AIFormContext), que monta, envia ao Mestre ou descarta.
// `campo`: 'poderes' | 'ataquesElementais' | 'inventario' | 'combos' | 'followUps' — só aparece na lista do campo do rascunho.
export default function RascunhoSexta({ campo }) {
    const rascunho = useStore(s => s.rascunhoSexta);
    const meuNome = useStore(s => s.meuNome);
    const isMestre = useStore(s => s.isMestre);
    const setRascunho = useStore(s => s.setRascunhoSexta);
    const acao = useStore(s => s.acaoRascunhoSexta);
    const setAcao = useStore(s => s.setAcaoRascunhoSexta);
    const { souEuMesmo } = useFichaAtiva();
    const visivel = !!(rascunho && rascunho.campo === campo && souEuMesmo
        && sanitizarNome(rascunho.dono || '') === sanitizarNome(meuNome || ''));

    const linhas = useMemo(() => (visivel ? linhasDoRascunho(rascunho.tipo, rascunho.objeto, rascunho.edicao) : []), [visivel, rascunho]);
    // A escrita (re)começa quando o rascunho aparece aqui ou ganha uma versão nova.
    const [decorrido, setDecorrido] = useState(0);
    const chave = visivel ? `${rascunho.id}@${rascunho.em}` : '';
    useEffect(() => {
        if (!chave) return undefined;
        if (semAnimacao() || jaEscritos.has(chave)) { setDecorrido(Number.MAX_SAFE_INTEGER); return undefined; }
        const inicio = Date.now();
        setDecorrido(0);
        const timer = setInterval(() => {
            const agora = Date.now() - inicio;
            setDecorrido(agora);
            if (revelarRascunho(linhas, agora).completo) { jaEscritos.add(chave); clearInterval(timer); }
        }, INTERVALO_ESCRITA);
        return () => clearInterval(timer);
    }, [chave]); // eslint-disable-line react-hooks/exhaustive-deps -- `linhas` acompanha `chave`

    const idRascunho = visivel ? rascunho.id : null;
    const pedir = useCallback((qual) => {
        if (!idRascunho || typeof setAcao !== 'function') return;
        setAcao({ id: idRascunho, acao: qual, em: Date.now() });
    }, [idRascunho, setAcao]);
    const aprovar = useCallback(() => pedir('aprovar'), [pedir]);
    // Ninguém pegou o pedido a tempo (conversa fechada): esquece e libera os botões. Pedido aguardando a resposta da
    // Sexta-Feira terminar (marcado pela conversa) espera sem prazo.
    const acaoParada = !!(acao && idRascunho && acao.id === idRascunho && !acao.rodando && !acao.aguardando);
    const emAcao = acaoParada ? acao.em : 0;
    useEffect(() => {
        if (!acaoParada) return undefined;
        const timer = setTimeout(() => {
            const atual = useStore.getState().acaoRascunhoSexta;
            if (atual && atual.em === emAcao && !atual.rodando && !atual.aguardando) useStore.getState().setAcaoRascunhoSexta?.(null);
        }, Math.max(0, VALIDADE_ACAO_RASCUNHO_MS - (Date.now() - emAcao)));
        return () => clearTimeout(timer);
    }, [acaoParada, emAcao]);
    const descartar = useCallback(() => pedir('descartar'), [pedir]);

    if (!visivel) return null;
    const { linhas: mostradas, completo } = revelarRascunho(linhas, decorrido);
    // Quem pode montar direto (Mestre; o Natsu na própria ficha) ou só mandar para o Mestre aprovar.
    const direto = podeAplicarDireto({ tipo: rascunho.tipo, alvo: meuNome }, { meuNome, isMestre, nickLogin: nickDaConta() });
    const podeEnviar = !direto && TIPOS_PEDIDO_JOGADOR.includes(rascunho.tipo);
    const ocupado = !!(acao && acao.id === rascunho.id);
    const rotuloAprovar = direto ? (rascunho.edicao ? '✏️ Aplicar edição' : '✅ Aprovar e montar') : '📨 Enviar ao Mestre';
    return (
        <div className={`sexta-rascunho${completo ? ' pronto' : ''}`} ref={rolarAteODestaque}>
            <div className="sexta-rascunho-topo">
                <span className="sexta-rascunho-titulo" role="status">{rascunho.edicao ? (completo ? '✏️ Edição proposta pela Sexta-Feira' : '✏️ A Sexta-Feira está editando…') : (completo ? '📝 Rascunho da Sexta-Feira' : '✍️ A Sexta-Feira está escrevendo…')}</span>
                {rascunho.versao > 1 && <span className="sexta-criacao-versao" title="Versão ajustada na conversa">v{rascunho.versao}</span>}
                <button type="button" className="sexta-rascunho-fechar" onClick={() => setRascunho(null)} title="Esconder o rascunho (o cartão da conversa continua)" aria-label="Esconder o rascunho">✕</button>
            </div>
            {/* Enquanto digita, o texto muda a cada quadro: o leitor de tela só lê a lista pronta. */}
            <ul className="sexta-rascunho-linhas" aria-hidden={!completo}>
                {mostradas.map((l, i) => (
                    <li key={i} className={i === 0 ? 'sexta-rascunho-nome' : undefined}>
                        {l.rotulo && <span className="sexta-rascunho-rotulo">{l.rotulo}</span>}
                        <span>{l.texto}</span>
                        {l.digitando && <span className="sexta-rascunho-cursor" aria-hidden="true" />}
                    </li>
                ))}
            </ul>
            {completo && (
                <>
                    <p className="sexta-rascunho-dica">
                        {rascunho.edicao ? 'Nada mudou ainda: ' : 'Ainda não está na ficha: '}{direto ? 'aprove aqui ou no cartão da conversa.' : podeEnviar ? 'envie para o Mestre aprovar, aqui ou pelo cartão da conversa.' : 'só o Mestre pode aplicar isto.'}
                    </p>
                    <div className="sexta-rascunho-acoes">
                        {(direto || podeEnviar) && (
                            <button type="button" className={`sexta-chip-btn ${direto ? 'verde' : 'azul'}`} disabled={ocupado} onClick={aprovar}>
                                {ocupado && acao.acao === 'aprovar' ? '⏳ Aguarde…' : rotuloAprovar}
                            </button>
                        )}
                        <button type="button" className="sexta-chip-btn" disabled={ocupado} onClick={descartar} title="Descarta esta criação (o cartão da conversa fica marcado como descartado)">🗑️ Descartar</button>
                    </div>
                </>
            )}
        </div>
    );
}
