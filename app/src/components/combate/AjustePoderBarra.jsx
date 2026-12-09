import React, { useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { getAcoesExibicao, alternarAcao } from '../../core/acoes';
import { ajusteEmAndamento, confirmarAjustePoder, cancelarAjustePoder } from '../../core/ajustePoderReacao';
import { getPoderParaDisputa, calcularDisputaPoder, classificarEfetividade, formatarFatorDisputa, formatarPoderDisputa } from '../../core/disputaPoder';
import { mascararNomesAgora } from '../shared/useCegueira';

const ROTULO_EFETIVIDADE = { nula: 'o golpe não surtiria efeito', reduzida: 'o dano seria reduzido', normal: 'o dano seria o normal', alta: 'o dano seria maior' };

// ⚡ Barra do ajuste de Poder (Reação padrão, core/ajustePoderReacao.js). Não bloqueia a tela: quem reage vai à Ficha/Poderes,
// ajusta o que quiser e volta aqui para CONFIRMAR o Poder com que leva o golpe. Enquanto não confirma (ou cancela), o Dano
// que viria para ele fica em espera. Aparece sempre que a ficha ativa tem o ajuste em andamento (sobrevive a recarregar a página).
export default function AjustePoderBarra({ ficha, updateFicha, salvar, nomeFeed }) {
    const divisorPoderMesa = useStore(s => s.divisorPoderMesa);
    const personagens = useStore(s => s.personagens);
    const souMestre = useStore(s => s.isMestre);
    const setAbaAtiva = useStore(s => s.setAbaAtiva);
    const ajuste = ajusteEmAndamento(ficha);

    const poderAgora = useMemo(() => (ajuste ? getPoderParaDisputa(ficha, divisorPoderMesa) : null), [ajuste, ficha, divisorPoderMesa]);
    const temReacao = getAcoesExibicao(ficha).reacao.atual > 0;
    // O Poder do atacante no golpe (gravado no feed) ou, na falta dele, o de agora.
    const poderAtacante = useMemo(() => {
        if (!ajuste) return null;
        if (Number.isFinite(Number(ajuste.poderAtacante))) return Number(ajuste.poderAtacante);
        return getPoderParaDisputa(personagens ? personagens[ajuste.atacante] : null, divisorPoderMesa);
    }, [ajuste, personagens, divisorPoderMesa]);
    const disputa = useMemo(() => calcularDisputaPoder(poderAtacante, poderAgora), [poderAtacante, poderAgora]);
    const efetividade = classificarEfetividade(disputa);

    const confirmar = useCallback(() => {
        // A confirmação gasta 1 Reação: sem Reação disponível não dá para confirmar (só desistir).
        if (!ajuste || !temReacao) return;
        const poder = getPoderParaDisputa(ficha, divisorPoderMesa);
        updateFicha((f) => {
            if (getAcoesExibicao(f).reacao.atual <= 0 || !confirmarAjustePoder(f, poder)) return;
            alternarAcao(f, 'reacao', true);
        });
        salvar();
        const antes = Number.isFinite(Number(ajuste.poderInicial)) ? formatarPoderDisputa(ajuste.poderInicial) : '?';
        enviarParaFeed({
            tipo: 'sistema', nome: nomeFeed, ts: Date.now(),
            texto: `⚡ ${nomeFeed} confirmou o ajuste de Poder (Reação) antes de levar o golpe de ${ajuste.atacante} (gastou 1 Reação).`,
            textoMestre: `Poder Calculado confirmado: ${formatarPoderDisputa(poder)} (ao reagir: ${antes}).`,
        });
    }, [ajuste, temReacao, ficha, divisorPoderMesa, updateFicha, salvar, nomeFeed]);

    const cancelar = useCallback(() => {
        updateFicha((f) => { cancelarAjustePoder(f); });
        salvar();
        enviarParaFeed({ tipo: 'sistema', nome: nomeFeed, ts: Date.now(), texto: `⚡ ${nomeFeed} desistiu de ajustar o Poder: o golpe de ${ajuste ? ajuste.atacante : 'seu atacante'} pode ser aplicado (nenhuma Reação foi gasta).` });
    }, [ajuste, updateFicha, salvar, nomeFeed]);

    if (!ajuste || typeof document === 'undefined' || !document.body) return null;

    return createPortal(
        <div className="ajuste-poder-barra" role="region" aria-label="Ajustar Poder Calculado">
            <div className="ajuste-poder-titulo">⚡ Ajustando o Poder — {mascararNomesAgora(ajuste.atacante)} te acertou</div>
            <div className="ajuste-poder-linha">
                <span>Poder Calculado agora:</span>
                <strong className="ajuste-poder-valor">{formatarPoderDisputa(poderAgora)}</strong>
            </div>
            {disputa.ativa && (
                <div className="ajuste-poder-linha ajuste-poder-disputa">
                    {souMestre
                        ? <span>⚖️ Atacante {formatarPoderDisputa(poderAtacante)} → dano ×{formatarFatorDisputa(disputa.fator)}</span>
                        : <span>⚖️ Com este Poder, {ROTULO_EFETIVIDADE[efetividade] || 'o dano seria o normal'}.</span>}
                </div>
            )}
            <p className="ajuste-poder-dica">
                Ajuste na Ficha, ligue Formas ou Poderes — o que você decidir. O Dano só será aplicado depois que você confirmar.
            </p>
            <div className="ajuste-poder-botoes">
                <button type="button" className="btn-neon" onClick={() => setAbaAtiva('aba-Ficha Def')}>📋 Ir para a Ficha</button>
                <button type="button" className="btn-neon" onClick={() => setAbaAtiva('aba-grimorio')}>📖 Poderes</button>
                <button type="button" className="btn-neon btn-green" onClick={confirmar} disabled={!temReacao} title={temReacao ? 'Gasta 1 Reação' : 'Sem Reação disponível: só dá para desistir'}>✅ Confirmar este Poder</button>
                <button type="button" className="btn-neon btn-red" onClick={cancelar}>✖ Desistir</button>
            </div>
        </div>,
        document.body
    );
}
