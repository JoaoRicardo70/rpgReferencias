import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const carregar = async () => { vi.resetModules(); return (await import('./useStore')).default; };
beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

describe('store: modoAusente', () => {
    it('começa desligado sem nada guardado', async () => {
        expect((await carregar()).getState().modoAusente).toBe(false);
    });
    it('o estado inicial lê rpgModoAusente', async () => {
        localStorage.setItem('rpgModoAusente', '1');
        expect((await carregar()).getState().modoAusente).toBe(true);
    });
    it('setModoAusente grava e apaga a chave, e sobrevive a recarregar', async () => {
        const store = await carregar();
        store.getState().setModoAusente(1);
        expect(store.getState().modoAusente).toBe(true);
        expect(localStorage.getItem('rpgModoAusente')).toBe('1');
        expect((await carregar()).getState().modoAusente).toBe(true);
        store.getState().setModoAusente(false);
        expect(store.getState().modoAusente).toBe(false);
        expect(localStorage.getItem('rpgModoAusente')).toBeNull();
    });
});
