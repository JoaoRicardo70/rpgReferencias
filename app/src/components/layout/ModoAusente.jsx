import React, { useCallback, useEffect, useState } from 'react';
import useStore from '../../stores/useStore';
import { notificacoesSuportadas, permissaoNotificacao, pedirPermissaoNotificacao } from '../../services/notificacoes';
import { tipoDeAparelho, abertoComoApp } from '../../core/notificacoes';
import { personaAtiva, dadosDaPersona } from '../../core/personasIA';

function estaInstalado() {
    if (typeof window === 'undefined') return false;
    let modo = false;
    try { modo = !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches); } catch (e) { modo = false; }
    return abertoComoApp({ standalone: !!(window.navigator && window.navigator.standalone), displayModeStandalone: modo });
}

// Este aparelho vai receber o aviso? { texto: '' quando vai, podePedir: dá para pedir a permissão agora }.
// O iPhone só mostra notificação pelo app instalado.
function situacaoDoAviso() {
    if (typeof navigator !== 'undefined' && tipoDeAparelho(navigator.userAgent, { maxTouchPoints: navigator.maxTouchPoints, plataforma: navigator.platform }) === 'ios' && !estaInstalado()) {
        return { texto: 'No iPhone o aviso só chega pelo app instalado (Configurações > 📲).', podePedir: false };
    }
    if (!notificacoesSuportadas()) return { texto: 'Este navegador não mostra notificações.', podePedir: false };
    const p = permissaoNotificacao();
    if (p === 'denied') return { texto: 'As notificações estão bloqueadas: libere nas permissões do site.', podePedir: false };
    if (p !== 'granted') return { texto: 'Permita as notificações para receber o aviso.', podePedir: true };
    return { texto: '', podePedir: false };
}

// 🚶 Liga/desliga o modo ausente (core/modoAusente.js). Ao ligar, pede a permissão de notificação se ainda não foi dada.
export function BotaoModoAusente() {
    const ligado = useStore(s => s.modoAusente);
    const setModoAusente = useStore(s => s.setModoAusente);
    const alternar = useCallback(async () => {
        if (ligado) { setModoAusente(false); return; }
        setModoAusente(true);
        if (notificacoesSuportadas() && permissaoNotificacao() === 'default') await pedirPermissaoNotificacao();
    }, [ligado, setModoAusente]);
    return (
        <button type="button" className={`sessao-botao-ausente${ligado ? ' ativa' : ''}`} aria-pressed={ligado} aria-label="Modo ausente" onClick={alternar}
            title={ligado ? 'Modo ausente ligado: toque para avisar que voltou' : 'Vai sair um pouco? A Sexta-Feira avisa no aparelho quando for a sua vez'}>
            {ligado ? '💤' : '🚶'} Modo ausente
        </button>
    );
}

// Faixa no topo enquanto o modo ausente está ligado: quem avisa, se o aparelho vai receber, e o "Voltei".
export function AvisoModoAusente() {
    const ligado = useStore(s => s.modoAusente);
    const setModoAusente = useStore(s => s.setModoAusente);
    const isMestre = useStore(s => s.isMestre);
    const escolhida = useStore(s => s.personaIAEscolhida);
    // Relê a situação depois de pedir a permissão pela própria faixa.
    const [, setVersao] = useState(0);
    const permitir = useCallback(async () => { await pedirPermissaoNotificacao(); setVersao(v => v + 1); }, []);
    const voltei = useCallback(() => setModoAusente(false), [setModoAusente]);
    // No celular a faixa ganha um espaço no topo do conteúdo (styles.css > body.modo-ausente).
    useEffect(() => {
        if (typeof document === 'undefined') return undefined;
        document.body.classList.toggle('modo-ausente', ligado);
        return () => document.body.classList.remove('modo-ausente');
    }, [ligado]);
    if (!ligado) return null;
    const persona = dadosDaPersona(personaAtiva({ isMestre, escolhida }));
    const situacao = situacaoDoAviso();
    return (
        <div className="aviso-ausente" role="status">
            <span className="aviso-ausente-texto">
                💤 <strong>Modo ausente</strong>: {persona.icone} {persona.nome} te avisa na sua vez
                <span className="aviso-ausente-detalhe"> (deixe o app aberto; pode ficar em segundo plano)</span>.
                {situacao.texto && <span className="aviso-ausente-alerta"> ⚠️ {situacao.texto}</span>}
            </span>
            {situacao.podePedir && <button type="button" className="aviso-ausente-botao" onClick={permitir}>🔔 Permitir</button>}
            <button type="button" className="aviso-ausente-botao voltei" onClick={voltei}>✅ Voltei</button>
        </div>
    );
}
