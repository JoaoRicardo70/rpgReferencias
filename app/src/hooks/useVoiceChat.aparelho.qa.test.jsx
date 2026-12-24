import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup, waitFor } from '@testing-library/react';

const criados = vi.hoisted(() => []);
vi.mock('../core/iceServers', () => ({ montarIceServers: () => [], temTurnConfigurado: () => false }));
vi.mock('peerjs', () => ({
    default: class {
        constructor(id) { this.id = id; this.handlers = {}; this.destroy = vi.fn(); criados.push(this); }
        on(ev, cb) { (this.handlers[ev] = this.handlers[ev] || []).push(cb); }
        emit(ev, ...a) { (this.handlers[ev] || []).forEach(h => h(...a)); }
        call() { return null; }
        reconnect() {}
    }
}));

import { useVoiceChat, carregarPeerJs } from './useVoiceChat';

beforeEach(async () => {
    criados.length = 0;
    localStorage.clear();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: vi.fn(() => new Promise(() => {})), enumerateDevices: vi.fn(() => Promise.resolve([])) }
    });
    await carregarPeerJs();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const montar = (na) => renderHook(({ p }) => useVoiceChat('Heroi', ['Heroi'], p), { initialProps: { p: na } });

describe('useVoiceChat - antena so no aparelho da call', () => {
    it('fora da call nao cria Peer nem pede microfone', () => {
        montar(false);
        expect(criados).toHaveLength(0);
        expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
    });

    it('entrar cria, sair destroi, voltar cria outro', () => {
        const { rerender, result } = montar(false);
        rerender({ p: true });
        expect(criados).toHaveLength(1);
        rerender({ p: false });
        expect(criados[0].destroy).toHaveBeenCalledTimes(1);
        expect(result.current.voiceStatus).toBe('Fora da Taverna');
        rerender({ p: true });
        expect(criados).toHaveLength(2);
    });

    it('sair cancela a nova tentativa agendada (ID ocupado)', async () => {
        vi.useFakeTimers();
        const { rerender } = montar(true);
        act(() => { criados[0].emit('error', { type: 'unavailable-id' }); });
        rerender({ p: false });
        await act(async () => { await vi.advanceTimersByTimeAsync(70000); });
        expect(criados).toHaveLength(1);
    });

    it('ID ocupado ao trazer a call: tenta de novo e o erro sai da tela ao abrir', async () => {
        vi.useFakeTimers();
        const { result } = montar(true);
        act(() => { criados[0].emit('error', { type: 'unavailable-id' }); });
        expect(result.current.voiceStatus).toBe('Erro de Ligação: unavailable-id');
        await act(async () => { await vi.advanceTimersByTimeAsync(4100); });
        expect(criados).toHaveLength(2);
        act(() => { criados[1].emit('open', 'anime-rpg-heroi'); });
        expect(result.current.voiceStatus).toBe('Online na Taverna!');
    });

    it('open sem erro anterior nao mexe no status', () => {
        const { result } = montar(true);
        const antes = result.current.voiceStatus;
        act(() => { criados[0].emit('open', 'x'); });
        expect(result.current.voiceStatus).toBe(antes);
    });
});
