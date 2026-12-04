// ❤️‍🔥 Vida de Combate (core/vidaCombate.js) com a mesa atual: o fator da ficha dada, lendo o Cenário do store. Nunca lança.
import useStore from '../stores/useStore';
import { fatorVidaCombate } from '../core/vidaCombate';

export function fatorDaFicha(ficha) {
    try {
        const st = typeof useStore.getState === 'function' ? useStore.getState() : null;
        return fatorVidaCombate(ficha, st && st.cenario);
    } catch (e) {
        return 1;
    }
}
