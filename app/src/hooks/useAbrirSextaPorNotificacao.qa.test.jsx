import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

vi.mock('../services/firebase-config', () => ({ db: null, functions: {}, auth: {} }));

import useAbrirSextaPorNotificacao from './useAbrirSextaPorNotificacao';
import useStore from '../stores/useStore';

let sw;
const aberta = () => useStore.getState().sextaGavetaAberta;
const mandar = (data) => act(() => { sw.dispatchEvent(new MessageEvent('message', { data })); });

beforeEach(() => {
    sw = new EventTarget();
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: sw });
    useStore.setState({ sextaGavetaAberta: false });
    window.history.replaceState(null, '', '/');
});
afterEach(() => { cleanup(); delete navigator.serviceWorker; window.history.replaceState(null, '', '/'); });

describe('useAbrirSextaPorNotificacao', () => {
    it('?sexta=1 abre a gaveta e tira so esse parametro, mantendo o resto e o state', () => {
        window.history.replaceState({ a: 1 }, '', '/p?x=2&sexta=1#h');
        renderHook(() => useAbrirSextaPorNotificacao());
        expect(aberta()).toBe(true);
        expect(window.location.pathname + window.location.search + window.location.hash).toBe('/p?x=2#h');
        expect(window.history.state).toEqual({ a: 1 });
    });
    it.each(['/', '/?sexta=0', '/?sexta=', '/?outra=1'])('%s nao abre', (u) => {
        window.history.replaceState(null, '', u);
        renderHook(() => useAbrirSextaPorNotificacao());
        expect(aberta()).toBe(false);
        expect(window.location.pathname + window.location.search).toBe(u);
    });
    it('mensagem do service worker abre; outras sao ignoradas', () => {
        renderHook(() => useAbrirSextaPorNotificacao());
        mandar(null); mandar({ tipo: 'outra' }); mandar('rpg-abrir-sexta');
        expect(aberta()).toBe(false);
        mandar({ tipo: 'rpg-abrir-sexta' });
        expect(aberta()).toBe(true);
    });
    it('remove o listener no unmount', () => {
        const rem = vi.spyOn(sw, 'removeEventListener');
        const { unmount } = renderHook(() => useAbrirSextaPorNotificacao());
        unmount();
        expect(rem).toHaveBeenCalledWith('message', expect.any(Function));
        mandar({ tipo: 'rpg-abrir-sexta' });
        expect(aberta()).toBe(false);
    });
    it('sem serviceWorker nao quebra', () => {
        delete navigator.serviceWorker;
        expect(() => renderHook(() => useAbrirSextaPorNotificacao()).unmount()).not.toThrow();
    });
});
