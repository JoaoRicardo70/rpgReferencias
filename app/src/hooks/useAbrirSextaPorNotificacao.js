import { useEffect } from 'react';
import useStore from '../stores/useStore';

// 🚶 Aviso do modo ausente (core/modoAusente.js > URL_VOLTEI): tocar nele é voltar — o modo desliga e o Mapa (onde se passa o turno) abre.
const ehVoltei = (url) => { try { return new URL(String(url || ''), 'http://x').searchParams.get('voltei') === '1'; } catch (e) { return false; } };

// 🔔 Tocar numa notificação (public/sw-notificacoes.js) abre a Sexta-Feira:
//  - app fechado: ele abre em "/?sexta=1" — aqui a gaveta abre e o parâmetro sai da barra de endereço;
//  - app aberto: o service worker manda { tipo: 'rpg-abrir-sexta' } para a janela.
// Montado uma vez no App.
export default function useAbrirSextaPorNotificacao() {
    const setAberta = useStore(s => s.setSextaGavetaAberta);
    const setModoAusente = useStore(s => s.setModoAusente);
    const setAbaAtiva = useStore(s => s.setAbaAtiva);

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        try {
            const url = new URL(window.location.href);
            if (url.searchParams.get('sexta') === '1') {
                setAberta(true);
                url.searchParams.delete('sexta');
                window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
            } else if (url.searchParams.get('voltei') === '1') {
                setModoAusente(false);
                setAbaAtiva('aba-mapa');
                url.searchParams.delete('voltei');
                window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
            }
        } catch (e) { /* URL estranha: segue sem abrir */ }
        const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : null;
        if (!sw || typeof sw.addEventListener !== 'function') return undefined;
        const aoMensagem = (e) => {
            if (!e || !e.data || e.data.tipo !== 'rpg-abrir-sexta') return;
            if (ehVoltei(e.data.url)) { setModoAusente(false); setAbaAtiva('aba-mapa'); return; }
            setAberta(true);
        };
        sw.addEventListener('message', aoMensagem);
        return () => sw.removeEventListener('message', aoMensagem);
    }, [setAberta, setModoAusente, setAbaAtiva]);
}
