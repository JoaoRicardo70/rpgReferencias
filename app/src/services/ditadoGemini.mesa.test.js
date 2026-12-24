import { describe, it, expect, vi, afterEach } from 'vitest';
import { gravarAteCalar } from './ditadoGemini';

afterEach(() => { vi.unstubAllGlobals(); });

describe('🎙️ gravarAteCalar com o microfone da chamada da mesa', () => {
    it('grava uma cópia da trilha da chamada (sem abrir outro microfone) e, ao soltar, para só a cópia', async () => {
        const copia = { kind: 'audio', readyState: 'live', enabled: false, stop: vi.fn() };
        const original = { kind: 'audio', readyState: 'live', stop: vi.fn(), clone: vi.fn(() => copia) };
        const getUserMedia = vi.fn();
        vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
        vi.stubGlobal('MediaStream', class { constructor(t) { this.t = t; } getTracks() { return this.t; } getAudioTracks() { return this.t; } });
        // Sem AudioContext a gravação termina na hora (sem fala), o que basta para ver qual microfone foi usado.
        vi.stubGlobal('AudioContext', undefined);
        const g = gravarAteCalar({ streamBase: { getAudioTracks: () => [original] } });
        await g.resultado.catch(() => {});
        expect(getUserMedia).not.toHaveBeenCalled();
        expect(original.clone).toHaveBeenCalled();
        expect(original.stop).not.toHaveBeenCalled();
        expect(copia.stop).toHaveBeenCalled();
        // O filtro de ruído da chamada desliga a original no silêncio: a cópia nasce ligada mesmo assim.
        expect(copia.enabled).toBe(true);
    });
    it('sem chamada da mesa (ou trilha encerrada) abre o microfone normalmente', async () => {
        const getUserMedia = vi.fn(async () => ({ getTracks: () => [], getAudioTracks: () => [] }));
        vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
        vi.stubGlobal('AudioContext', undefined);
        await gravarAteCalar({ streamBase: { getAudioTracks: () => [{ readyState: 'ended' }] } }).resultado.catch(() => {});
        await gravarAteCalar().resultado.catch(() => {});
        expect(getUserMedia).toHaveBeenCalledTimes(2);
    });
});
