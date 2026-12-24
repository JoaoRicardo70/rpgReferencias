import { useEffect } from 'react';
import useStore from '../stores/useStore';
import { CONSULTA_TELA_CELULAR } from '../core/telaCelular';

// 📱 Acompanha se a tela é de celular (core/telaCelular.js): girar o aparelho ou mudar o tamanho da janela troca a navegação na hora.
export default function useTelaDeCelular() {
    const setNaTelaDeCelular = useStore(s => s.setNaTelaDeCelular);
    useEffect(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
        let consulta;
        try { consulta = window.matchMedia(CONSULTA_TELA_CELULAR); } catch (e) { return undefined; }
        const aoMudar = () => setNaTelaDeCelular(consulta.matches);
        aoMudar();
        if (typeof consulta.addEventListener === 'function') {
            consulta.addEventListener('change', aoMudar);
            return () => consulta.removeEventListener('change', aoMudar);
        }
        // Safari antigo (iOS 13 e anteriores) só tem addListener.
        if (typeof consulta.addListener === 'function') {
            consulta.addListener(aoMudar);
            return () => consulta.removeListener(aoMudar);
        }
        return undefined;
    }, [setNaTelaDeCelular]);
}
