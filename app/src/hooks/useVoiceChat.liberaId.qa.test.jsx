// PeerJS de verdade (so o WebSocket e falso): sair da call precisa soltar o ID no servidor de sinalizacao,
// senao o outro aparelho da mesma conta nao consegue liga-lo.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

vi.mock('../core/iceServers', () => ({ montarIceServers: () => [], temTurnConfigurado: () => false }));

const sockets = [];
class SocketFalso {
    static CONNECTING = 0; static OPEN = 1; static CLOSED = 3;
    constructor(url) { this.url = url; this.readyState = 0; sockets.push(this); }
    send() {}
    close() { this.readyState = 3; }
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('sair da call solta o ID do radio', () => {
    it('nenhum WebSocket fica aberto depois de sair', async () => {
        vi.stubGlobal('WebSocket', SocketFalso);
        vi.stubGlobal('RTCPeerConnection', class {
            createDataChannel() { return { close() {} }; }
            addTransceiver() {}
            close() {}
        });
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
        Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: { getUserMedia: vi.fn(() => new Promise(() => {})), enumerateDevices: vi.fn(() => Promise.resolve([])) }
        });
        const { useVoiceChat, carregarPeerJs } = await import('./useVoiceChat');
        await carregarPeerJs();

        const { rerender } = renderHook(({ p }) => useVoiceChat('Heroi', ['Heroi'], p), { initialProps: { p: true } });
        expect(sockets).toHaveLength(1);
        act(() => {
            sockets[0].readyState = 1;
            sockets[0].onmessage({ data: JSON.stringify({ type: 'OPEN' }) });
        });

        rerender({ p: false });
        expect(sockets.filter(s => s.readyState !== 3).map(s => s.url)).toEqual([]);
    });
});
