import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup, waitFor } from '@testing-library/react';

// Cada teste carrega um useVoiceChat novo (cache do peerjs zerado) com um import controlado por "porta".
let criados;
let porta;

function prepararModulo({ falhar = false } = {}) {
    criados = [];
    let liberar;
    const gate = new Promise((res) => { liberar = res; });
    porta = { liberar, chamadas: 0 };
    vi.resetModules();
    vi.doMock('../core/iceServers', () => ({ montarIceServers: () => [], temTurnConfigurado: () => false }));
    vi.doMock('peerjs', async () => {
        porta.chamadas += 1;
        await gate;
        if (falhar && porta.chamadas === 1) throw new Error('sem rede');
        class Peer {
            constructor(id) {
                this.id = id; this.handlers = {}; this.destroyed = false;
                this.destroy = vi.fn(() => { this.destroyed = true; });
                criados.push(this);
            }
            on(ev, cb) { (this.handlers[ev] = this.handlers[ev] || []).push(cb); }
            emit(ev, ...a) { (this.handlers[ev] || []).forEach(h => h(...a)); }
            call() { return null; }
            reconnect() {}
        }
        return { default: Peer };
    });
    return import('./useVoiceChat');
}

beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: vi.fn(() => Promise.reject(new Error('sem mic'))), enumerateDevices: vi.fn(() => Promise.resolve([])) }
    });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.doUnmock('peerjs'); vi.doUnmock('../core/iceServers'); });

describe('useVoiceChat - peerjs sob demanda', () => {
    it('primeira montagem: o Peer so aparece depois do import, com o id normalizado', async () => {
        const { useVoiceChat } = await prepararModulo();
        renderHook(() => useVoiceChat('Heroi Um', [], true));
        expect(criados.length).toBe(0);
        await act(async () => { porta.liberar(); });
        await waitFor(() => expect(criados.length).toBe(1));
        expect(criados[0].id).toBe('anime-rpg-heroium');
    });

    it('desmontar antes do import resolver nunca cria Peer', async () => {
        const { useVoiceChat, carregarPeerJs } = await prepararModulo();
        const { unmount } = renderHook(() => useVoiceChat('Heroi', [], true));
        unmount();
        await act(async () => { porta.liberar(); await carregarPeerJs(); });
        expect(criados.length).toBe(0);
    });

    it('trocar o nome antes do import resolver cria so o Peer do nome novo', async () => {
        const { useVoiceChat } = await prepararModulo();
        const { rerender } = renderHook(({ nome }) => useVoiceChat(nome, [], true), { initialProps: { nome: 'Heroi' } });
        rerender({ nome: 'Vilao' });
        expect(criados.length).toBe(0);
        await act(async () => { porta.liberar(); });
        await waitFor(() => expect(criados.length).toBe(1));
        await act(async () => { await Promise.resolve(); });
        expect(criados.map(p => p.id)).toEqual(['anime-rpg-vilao']);
    });

    it('com o modulo carregado, trocar o nome cria o novo Peer de forma sincrona e destroi o antigo', async () => {
        const { useVoiceChat, carregarPeerJs } = await prepararModulo();
        porta.liberar();
        await carregarPeerJs();
        const { rerender } = renderHook(({ nome }) => useVoiceChat(nome, [], true), { initialProps: { nome: 'Heroi' } });
        expect(criados.map(p => p.id)).toEqual(['anime-rpg-heroi']);
        rerender({ nome: 'Vilao Dois!' });
        expect(criados.map(p => p.id)).toEqual(['anime-rpg-heroi', 'anime-rpg-vilaodois']);
        expect(criados[0].destroy).toHaveBeenCalledTimes(1);
        expect(criados[1].destroy).not.toHaveBeenCalled();
    });

    it('carregarPeerJs devolve sempre o mesmo construtor (e importa uma vez so)', async () => {
        const { carregarPeerJs } = await prepararModulo();
        porta.liberar();
        const [a, b] = await Promise.all([carregarPeerJs(), carregarPeerJs()]);
        const c = await carregarPeerJs();
        expect(typeof a).toBe('function');
        expect(a).toBe(b);
        expect(a).toBe(c);
        expect(porta.chamadas).toBe(1);
    });

    it('unmount com Peer criado destroi uma vez', async () => {
        const { useVoiceChat, carregarPeerJs } = await prepararModulo();
        porta.liberar();
        await carregarPeerJs();
        const { unmount } = renderHook(() => useVoiceChat('Heroi', [], true));
        unmount();
        expect(criados[0].destroy).toHaveBeenCalledTimes(1);
    });

    it('falha no import: mostra o erro de ligacao e tenta de novo depois da espera de 4s', async () => {
        const { useVoiceChat } = await prepararModulo({ falhar: true });
        vi.useFakeTimers({ shouldAdvanceTime: true });
        const { result } = renderHook(() => useVoiceChat('Heroi', [], true));
        await act(async () => { porta.liberar(); });
        await waitFor(() => expect(result.current.voiceStatus).toBe('Erro de Ligação: não consegui ligar o rádio'));
        expect(criados.length).toBe(0);
        await act(async () => { await vi.advanceTimersByTimeAsync(4100); });
        await waitFor(() => expect(criados.length).toBe(1));
        expect(criados[0].id).toBe('anime-rpg-heroi');
    });
});
