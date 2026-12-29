import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./sextaFeiraIA', () => ({ chamarGemini: vi.fn() }));

import { gravarAteCalar } from './ditadoGemini';
import { CHAVE_MIC } from '../core/dispositivosAudio';
import { ESPERA_SEM_FALA } from '../core/ditadoVoz';

let tracks; let ctxs; let agora; let getUserMedia;
const novaTrack = () => ({ stop: vi.fn(), addEventListener: vi.fn() });
class FakeCtx {
    constructor() {
        this.sampleRate = 16000;
        this.destination = {};
        this.processador = { connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: null };
        this.fonte = { connect: vi.fn(), disconnect: vi.fn() };
        this.close = vi.fn(() => Promise.resolve());
        this.resume = vi.fn(() => Promise.resolve());
        ctxs.push(this);
    }
    createMediaStreamSource() { return this.fonte; }
    createScriptProcessor() { return this.processador; }
}
const trecho = (nivel, n = 1600) => ({ inputBuffer: { getChannelData: () => new Float32Array(n).fill(nivel) } });
const tick = (ctx, nivel, ms, n) => { agora = ms; ctx.processador.onaudioprocess(trecho(nivel, n)); };
const esperarCtx = async () => { for (let i = 0; i < 30 && !ctxs.length; i++) await Promise.resolve(); return ctxs[ctxs.length - 1]; };
const audioPedido = () => getUserMedia.mock.calls[0][0].audio;

beforeEach(() => {
    tracks = [novaTrack()]; ctxs = []; agora = 0;
    localStorage.clear();
    vi.spyOn(performance, 'now').mockImplementation(() => agora);
    getUserMedia = vi.fn(async () => ({ getTracks: () => tracks }));
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
    window.AudioContext = FakeCtx;
});
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
    delete window.AudioContext;
    delete navigator.mediaDevices;
});

describe('gravarAteCalar — qual microfone abre', () => {
    it('sem deviceId e sem preferido: não pede deviceId (padrão do sistema)', async () => {
        const g = gravarAteCalar();
        await esperarCtx();
        expect(audioPedido()).toEqual({ echoCancellation: true, noiseSuppression: true, channelCount: 1 });
        g.parar(); await g.resultado;
    });
    it('sem deviceId: usa o microfone salvo em Configurações (ideal)', async () => {
        localStorage.setItem(CHAVE_MIC, JSON.stringify({ deviceId: 'mic-salvo', label: 'USB Mic' }));
        const g = gravarAteCalar();
        await esperarCtx();
        expect(audioPedido().deviceId).toEqual({ ideal: 'mic-salvo' });
        expect(audioPedido().echoCancellation).toBe(true);
        g.parar(); await g.resultado;
    });
    it('deviceId explícito ganha do salvo', async () => {
        localStorage.setItem(CHAVE_MIC, JSON.stringify({ deviceId: 'mic-salvo', label: 'USB Mic' }));
        const g = gravarAteCalar({ deviceId: 'da-chamada' });
        await esperarCtx();
        expect(audioPedido().deviceId).toEqual({ ideal: 'da-chamada' });
        g.parar(); await g.resultado;
    });
    it('preferido só com nome (sem id) ou JSON quebrado: padrão do sistema', async () => {
        localStorage.setItem(CHAVE_MIC, JSON.stringify({ deviceId: '', label: 'USB Mic' }));
        let g = gravarAteCalar();
        await esperarCtx();
        expect(audioPedido().deviceId).toBeUndefined();
        g.parar(); await g.resultado;
        getUserMedia.mockClear();
        localStorage.setItem(CHAVE_MIC, '{quebrado');
        g = gravarAteCalar();
        await esperarCtx();
        expect(audioPedido().deviceId).toBeUndefined();
        g.parar(); await g.resultado;
    });
    it('com a trilha da chamada não abre microfone nenhum (nem o salvo)', async () => {
        localStorage.setItem(CHAVE_MIC, JSON.stringify({ deviceId: 'mic-salvo', label: 'USB Mic' }));
        vi.stubGlobal('MediaStream', class { constructor(t) { this.t = t; } getTracks() { return this.t; } getAudioTracks() { return this.t; } });
        const copia = { readyState: 'live', stop: vi.fn(), addEventListener: vi.fn() };
        const original = { readyState: 'live', stop: vi.fn(), clone: () => copia };
        const g = gravarAteCalar({ streamBase: { getAudioTracks: () => [original] }, deviceId: 'x' });
        await esperarCtx();
        expect(getUserMedia).not.toHaveBeenCalled();
        g.parar();
        const r = await g.resultado;
        expect(r.daChamada).toBe(true);
    });
    it('getUserMedia falha → resultado rejeita com o erro', async () => {
        const erro = Object.assign(new Error('x'), { name: 'NotAllowedError' });
        getUserMedia.mockRejectedValueOnce(erro);
        await expect(gravarAteCalar().resultado).rejects.toBe(erro);
    });
});

describe('gravarAteCalar — resultado (pico, daChamada, duracaoMs, normalização)', () => {
    it('falou baixo e calou: amostras normalizadas, pico, daChamada=false e duração', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        // 1600 amostras a 16 kHz = 100 ms por trecho.
        tick(ctx, 0.05, 100);
        tick(ctx, 0.05, 200);
        tick(ctx, 0.002, 700);
        tick(ctx, 0.002, 1300); // 1300 - 200 ≥ 1000 → silencio
        const r = await g.resultado;
        expect(r.motivo).toBe('silencio');
        expect(r.daChamada).toBe(false);
        expect(r.pico).toBeCloseTo(0.05, 5);
        expect(r.duracaoMs).toBe(400);
        expect(r.amostras).toHaveLength(6400);
        // 0,05 de pico < 0,3 → ganho 18 → 0,9
        expect(Math.max(...r.amostras)).toBeCloseTo(0.9, 4);
        expect(tracks[0].stop).toHaveBeenCalled();
    });
    it('sem fala: amostras NÃO normalizadas, motivo sem-fala, pico do ruído', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        tick(ctx, 0.001, 100);
        tick(ctx, 0.003, 200);
        tick(ctx, 0.001, ESPERA_SEM_FALA);
        const r = await g.resultado;
        expect(r.motivo).toBe('sem-fala');
        expect(r.pico).toBeCloseTo(0.003, 6);
        expect(Math.max(...r.amostras)).toBeCloseTo(0.003, 6);
        expect(r.duracaoMs).toBe(300);
    });
    it('silêncio digital completo: pico 0', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        for (let ms = 100; ms <= ESPERA_SEM_FALA; ms += 100) tick(ctx, 0, ms);
        const r = await g.resultado;
        expect(r.motivo).toBe('sem-fala');
        expect(r.pico).toBe(0);
        expect(r.duracaoMs).toBe(8000);
    });
    it('fala alta não é alterada (mesmo nível nas amostras)', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        tick(ctx, 0.5, 100);
        tick(ctx, 0.001, 1200);
        const r = await g.resultado;
        expect(r.motivo).toBe('silencio');
        expect(r.pico).toBeCloseTo(0.5, 5);
        expect(r.amostras[0]).toBeCloseTo(0.5, 5);
    });
    it('parar antes de chegar áudio: pico 0, duração 0, daChamada false', async () => {
        const g = gravarAteCalar();
        await esperarCtx();
        g.parar();
        const r = await g.resultado;
        expect(r).toMatchObject({ motivo: 'sem-fala', pico: 0, daChamada: false, duracaoMs: 0 });
    });
    it('parar antes do microfone abrir: resultado curto (sem pico/duracaoMs, consumidores tratam como 0)', async () => {
        const g = gravarAteCalar();
        g.parar();
        const r = await g.resultado;
        expect(r.motivo).toBe('sem-fala');
        expect((r.duracaoMs || 0)).toBe(0);
        expect((r.pico || 0)).toBe(0);
    });
    it('clique depois de falar mantém motivo clique e normaliza', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        tick(ctx, 0.05, 100);
        g.parar();
        const r = await g.resultado;
        expect(r.motivo).toBe('clique');
        expect(Math.max(...r.amostras)).toBeCloseTo(0.9, 4);
    });
});
