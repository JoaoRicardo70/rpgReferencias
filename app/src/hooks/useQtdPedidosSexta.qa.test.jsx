import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act, waitFor, cleanup } from '@testing-library/react';

const carregamentos = vi.hoisted(() => ({ n: 0 }));

const pedidos = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, {
    tipo: 'poder', alvo: 'Ana', solicitante: 'Ana', em: i + 1, avisos: [], objeto: { nome: `Golpe ${i}` },
}]));

let useQtd, carregar, useStore;
beforeEach(async () => {
    vi.resetModules();
    carregamentos.n = 0;
    vi.doMock('../core/sextaFeiraCriacao', async (orig) => { carregamentos.n++; return await orig(); });
    useQtd = (await import('./useQtdPedidosSexta')).default;
    carregar = (await import('./useQtdPedidosSexta')).carregarContadorDePedidos;
    useStore = (await import('../stores/useStore')).default;
    useStore.setState({ isMestre: false, sextaFeiraPendentes: {} });
});
afterEach(() => cleanup());

describe('useQtdPedidosSexta', () => {
    it('não-Mestre: 0 e nunca carrega o módulo', async () => {
        useStore.setState({ isMestre: false, sextaFeiraPendentes: pedidos(3) });
        const { result } = renderHook(() => useQtd());
        await act(async () => { await new Promise(r => setTimeout(r, 30)); });
        expect(result.current).toBe(0);
        expect(carregamentos.n).toBe(0);
    });
    it('Mestre sem pedidos: 0 e sem carregar', async () => {
        useStore.setState({ isMestre: true, sextaFeiraPendentes: {} });
        const { result } = renderHook(() => useQtd());
        await act(async () => { await new Promise(r => setTimeout(r, 30)); });
        expect(result.current).toBe(0);
        expect(carregamentos.n).toBe(0);
    });
    it('Mestre sem pedidos nulo: 0', () => {
        useStore.setState({ isMestre: true, sextaFeiraPendentes: null });
        const { result } = renderHook(() => useQtd());
        expect(result.current).toBe(0);
    });
    it('Mestre com pedidos: carrega uma vez e conta', async () => {
        useStore.setState({ isMestre: true, sextaFeiraPendentes: pedidos(3) });
        const { result } = renderHook(() => useQtd());
        expect(result.current).toBe(0);
        await waitFor(() => expect(result.current).toBe(3));
        expect(carregamentos.n).toBe(1);
    });
    it('pedidos inválidos não contam', async () => {
        useStore.setState({ isMestre: true, sextaFeiraPendentes: { ...pedidos(2), a: null, b: { tipo: 'npc', objeto: { nome: 'x' } }, c: { tipo: 'poder', objeto: {} } } });
        const { result } = renderHook(() => useQtd());
        await waitFor(() => expect(result.current).toBe(2));
    });
    it('só inválidos: continua 0', async () => {
        useStore.setState({ isMestre: true, sextaFeiraPendentes: { a: null, c: { tipo: 'poder', objeto: {} } } });
        const { result } = renderHook(() => useQtd());
        await act(async () => { await carregar(); });
        expect(result.current).toBe(0);
    });
    it('atualiza quando pedidos mudam e zera quando limpam', async () => {
        useStore.setState({ isMestre: true, sextaFeiraPendentes: pedidos(2) });
        const { result } = renderHook(() => useQtd());
        await waitFor(() => expect(result.current).toBe(2));
        act(() => useStore.setState({ sextaFeiraPendentes: pedidos(5) }));
        await waitFor(() => expect(result.current).toBe(5));
        act(() => useStore.setState({ sextaFeiraPendentes: {} }));
        await waitFor(() => expect(result.current).toBe(0));
        act(() => useStore.setState({ sextaFeiraPendentes: null }));
        expect(result.current).toBe(0);
        expect(carregamentos.n).toBe(1);
    });
    it('deixa de ser Mestre: vai a 0; volta a ser: conta de novo', async () => {
        useStore.setState({ isMestre: true, sextaFeiraPendentes: pedidos(4) });
        const { result } = renderHook(() => useQtd());
        await waitFor(() => expect(result.current).toBe(4));
        act(() => useStore.setState({ isMestre: false }));
        expect(result.current).toBe(0);
        act(() => useStore.setState({ isMestre: true }));
        await waitFor(() => expect(result.current).toBe(4));
    });
    it('sem setState após desmontar', async () => {
        const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
        useStore.setState({ isMestre: true, sextaFeiraPendentes: pedidos(2) });
        const { unmount } = renderHook(() => useQtd());
        unmount();
        await act(async () => { await carregar(); });
        expect(erro).not.toHaveBeenCalled();
        erro.mockRestore();
    });
    it('dois consumidores, um já com módulo carregado: ambos contam', async () => {
        useStore.setState({ isMestre: true, sextaFeiraPendentes: pedidos(2) });
        const a = renderHook(() => useQtd());
        await waitFor(() => expect(a.result.current).toBe(2));
        const b = renderHook(() => useQtd());
        await waitFor(() => expect(b.result.current).toBe(2));
        expect(carregamentos.n).toBe(1);
    });
    it('dois consumidores simultâneos compartilham a promise', async () => {
        useStore.setState({ isMestre: true, sextaFeiraPendentes: pedidos(2) });
        const a = renderHook(() => useQtd());
        const b = renderHook(() => useQtd());
        await waitFor(() => { expect(a.result.current).toBe(2); expect(b.result.current).toBe(2); });
        expect(carregamentos.n).toBe(1);
    });
    it('carregarContadorDePedidos devolve a mesma promise/módulo', async () => {
        const p1 = carregar(); const p2 = carregar();
        expect(p1).toBe(p2);
        const m = await p1;
        expect(typeof m.ordenarPedidosPendentes).toBe('function');
        expect(await carregar()).toBe(m);
    });
});
