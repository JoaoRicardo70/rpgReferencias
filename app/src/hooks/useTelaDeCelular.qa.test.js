import { describe, it, expect, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useTelaDeCelular from './useTelaDeCelular';
import useStore from '../stores/useStore';
import { CONSULTA_TELA_CELULAR } from '../core/telaCelular';

const original = window.matchMedia;
afterEach(() => { cleanup(); window.matchMedia = original; useStore.setState({ naTelaDeCelular: false }); });

function consultaFalsa(api, inicial) {
    const ouvintes = new Set();
    const c = { matches: inicial, pedidas: [], ouvintes };
    if (api === 'moderna') {
        c.addEventListener = (t, f) => { if (t === 'change') ouvintes.add(f); };
        c.removeEventListener = (t, f) => { if (t === 'change') ouvintes.delete(f); };
    } else if (api === 'antiga') {
        c.addListener = (f) => ouvintes.add(f);
        c.removeListener = (f) => ouvintes.delete(f);
    }
    c.mudar = (v) => { c.matches = v; ouvintes.forEach(f => f({ matches: v })); };
    window.matchMedia = (q) => { c.pedidas.push(q); return c; };
    return c;
}
const naTela = () => useStore.getState().naTelaDeCelular;

describe('useTelaDeCelular', () => {
    it.each(['moderna', 'antiga'])('API %s: sincroniza, acompanha mudanças e limpa no unmount', (api) => {
        const c = consultaFalsa(api, true);
        const { unmount } = renderHook(() => useTelaDeCelular());
        expect(c.pedidas).toEqual([CONSULTA_TELA_CELULAR]);
        expect(naTela()).toBe(true);
        act(() => c.mudar(false));
        expect(naTela()).toBe(false);
        act(() => c.mudar(true));
        expect(naTela()).toBe(true);
        expect(c.ouvintes.size).toBe(1);
        unmount();
        expect(c.ouvintes.size).toBe(0);
    });
    it('não acumula ouvintes em re-render', () => {
        const c = consultaFalsa('moderna', false);
        const { rerender } = renderHook(() => useTelaDeCelular());
        rerender(); rerender();
        expect(c.ouvintes.size).toBe(1);
    });
    it('sem nenhuma API de ouvinte: só lê o valor, sem quebrar', () => {
        consultaFalsa('nenhuma', true);
        const { unmount } = renderHook(() => useTelaDeCelular());
        expect(naTela()).toBe(true);
        expect(() => unmount()).not.toThrow();
    });
    it('sem matchMedia ou com matchMedia que lança: não faz nada', () => {
        useStore.setState({ naTelaDeCelular: false });
        window.matchMedia = undefined;
        expect(() => renderHook(() => useTelaDeCelular()).unmount()).not.toThrow();
        window.matchMedia = () => { throw new Error('x'); };
        expect(() => renderHook(() => useTelaDeCelular()).unmount()).not.toThrow();
        expect(naTela()).toBe(false);
    });
});
