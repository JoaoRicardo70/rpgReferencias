import { useEffect } from 'react';
import useStore from '../stores/useStore';

// 🔔 Tocar numa notificação (public/sw-notificacoes.js) abre a Sexta-Feira:
//  - app fechado: ele abre em "/?sexta=1" — aqui a gaveta abre e o parâmetro sai da barra de endereço;
//  - app aberto: o service worker manda { tipo: 'rpg-abrir-sexta' } para a janela.
// Montado uma vez no App.
export default function useAbrirSextaPorNotificacao() {
    const setAberta = useStore(s => s.setSextaGavetaAberta);

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        try {
            const url = new URL(window.location.href);
            if (url.searchParams.get('sexta') === '1') {
                setAberta(true);
                url.searchParams.delete('sexta');
                window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
            }
        } catch (e) { /* URL estranha: segue sem abrir */ }
        const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : null;
        if (!sw || typeof sw.addEventListener !== 'function') return undefined;
        const aoMensagem = (e) => { if (e && e.data && e.data.tipo === 'rpg-abrir-sexta') setAberta(true); };
        sw.addEventListener('message', aoMensagem);
        return () => sw.removeEventListener('message', aoMensagem);
    }, [setAberta]);
}
