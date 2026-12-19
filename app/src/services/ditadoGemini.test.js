import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./sextaFeiraIA', () => ({ chamarGemini: vi.fn() }));

import { chamarGemini } from './sextaFeiraIA';
import { gravarAteCalar, transcreverFala, podeGravarFala } from './ditadoGemini';

let tracks; let ctxs; let agora;
const novaTrack = () => {
    const ouvintes = {};
    return { stop: vi.fn(), addEventListener: vi.fn((ev, fn) => { ouvintes[ev] = fn; }), disparar: (ev) => ouvintes[ev]?.() };
};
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
const trecho = (nivel, n = 4096) => ({ inputBuffer: { getChannelData: () => new Float32Array(n).fill(nivel) } });
const tick = async (ctx, nivel, ms, n) => { agora = ms; ctx.processador.onaudioprocess(trecho(nivel, n)); };
const esperarCtx = async () => { for (let i = 0; i < 20 && !ctxs.length; i++) await Promise.resolve(); return ctxs[0]; };

beforeEach(() => {
    tracks = [novaTrack()]; ctxs = []; agora = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => agora);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: vi.fn(async () => ({ getTracks: () => tracks })) } });
    window.AudioContext = FakeCtx;
    chamarGemini.mockReset();
});
afterEach(() => {
    vi.restoreAllMocks(); vi.useRealTimers();
    delete window.AudioContext; delete window.webkitAudioContext;
    delete navigator.mediaDevices;
});

describe('podeGravarFala', () => {
    it('true com getUserMedia e AudioContext', () => { expect(podeGravarFala()).toBe(true); });
    it('webkitAudioContext tambem serve', () => {
        delete window.AudioContext; window.webkitAudioContext = FakeCtx;
        expect(podeGravarFala()).toBe(true);
    });
    it('false sem AudioContext ou sem getUserMedia', () => {
        delete window.AudioContext;
        expect(podeGravarFala()).toBe(false);
        window.AudioContext = FakeCtx;
        navigator.mediaDevices.getUserMedia = undefined;
        expect(podeGravarFala()).toBe(false);
    });
});

describe('gravarAteCalar', () => {
    it('para no silencio depois de falar, libera o microfone e devolve o audio', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        expect(ctx.fonte.connect).toHaveBeenCalledWith(ctx.processador);
        expect(ctx.processador.connect).toHaveBeenCalledWith(ctx.destination);
        await tick(ctx, 0.3, 100);
        await tick(ctx, 0.3, 600);
        await tick(ctx, 0, 1000);
        await tick(ctx, 0, 2100);
        const r = await g.resultado;
        expect(r.motivo).toBe('silencio');
        expect(r.amostras.length).toBe(4096 * 4);
        expect(tracks[0].stop).toHaveBeenCalled();
        expect(ctx.close).toHaveBeenCalled();
        expect(ctx.processador.onaudioprocess).toBeNull();
    });
    it('reamostra para 16 kHz', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        ctx.sampleRate = 48000;
        await tick(ctx, 0.3, 100, 4800);
        g.parar();
        const r = await g.resultado;
        expect(r.amostras.length).toBe(1600);
    });
    it('sem voz ate o tempo de espera: sem-fala', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        await tick(ctx, 0.001, 1000);
        await tick(ctx, 0.001, 8100);
        const r = await g.resultado;
        expect(r.motivo).toBe('sem-fala');
        expect(tracks[0].stop).toHaveBeenCalled();
    });
    it('clique depois de falar: motivo clique', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        await tick(ctx, 0.3, 100);
        g.parar();
        expect((await g.resultado).motivo).toBe('clique');
    });
    it('clique sem ter falado: sem-fala', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        await tick(ctx, 0, 100);
        g.parar();
        expect((await g.resultado).motivo).toBe('sem-fala');
    });
    it('limite de 30 s falando: motivo limite', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        await tick(ctx, 0.3, 1000);
        await tick(ctx, 0.3, 30000);
        expect((await g.resultado).motivo).toBe('limite');
    });
    it('parar() repetido nao quebra', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        await tick(ctx, 0.3, 100);
        g.parar(); g.parar();
        await g.resultado;
        expect(ctx.close).toHaveBeenCalledTimes(1);
    });
    it('cancelar antes do getUserMedia resolver: solta as tracks e nao cria AudioContext', async () => {
        let liberar;
        navigator.mediaDevices.getUserMedia = vi.fn(() => new Promise(r => { liberar = r; }));
        const g = gravarAteCalar();
        g.parar();
        liberar({ getTracks: () => tracks });
        const r = await g.resultado;
        expect(r.motivo).toBe('sem-fala');
        expect(r.amostras.length).toBe(0);
        expect(tracks[0].stop).toHaveBeenCalled();
        expect(ctxs).toHaveLength(0);
    });
    it('erro ao montar o AudioContext: solta as tracks e rejeita', async () => {
        window.AudioContext = class extends FakeCtx { createScriptProcessor() { throw new Error('sem processador'); } };
        const g = gravarAteCalar();
        await expect(g.resultado).rejects.toThrow('sem processador');
        expect(tracks[0].stop).toHaveBeenCalled();
        expect(ctxs[0].close).toHaveBeenCalled();
    });
    it('getUserMedia negado: rejeita com o erro original', async () => {
        const erro = Object.assign(new Error('negado'), { name: 'NotAllowedError' });
        navigator.mediaDevices.getUserMedia = vi.fn(() => Promise.reject(erro));
        const g = gravarAteCalar();
        await expect(g.resultado).rejects.toBe(erro);
        expect(() => g.parar()).not.toThrow();
    });
    it('track ended encerra a gravacao', async () => {
        const g = gravarAteCalar();
        const ctx = await esperarCtx();
        await tick(ctx, 0.3, 100);
        tracks[0].disparar('ended');
        expect((await g.resultado).motivo).toBe('limite');
    });
    it('timer de reserva encerra se o audio nunca chega', async () => {
        vi.useFakeTimers();
        const g = gravarAteCalar();
        await vi.advanceTimersByTimeAsync(0);
        expect(ctxs).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(30600);
        const r = await g.resultado;
        expect(r.motivo).toBe('sem-fala');
        expect(tracks[0].stop).toHaveBeenCalled();
    });
});

describe('transcreverFala', () => {
    const audio = (s = 1) => new Float32Array(16000 * s).fill(0.1);
    it('manda inlineData audio/wav e devolve texto limpo', async () => {
        chamarGemini.mockResolvedValue('  "olá mundo"  ');
        const r = await transcreverFala({ chave: 'K', modelo: 'm', amostras: audio() });
        expect(r).toBe('olá mundo');
        const arg = chamarGemini.mock.calls[0][0];
        expect(arg.chave).toBe('K'); expect(arg.modelo).toBe('m');
        const partes = arg.contents[0].parts;
        expect(partes[0].text).toMatch(/Transcreva/);
        expect(partes[1].inlineData.mimeType).toBe('audio/wav');
        const bin = atob(partes[1].inlineData.data);
        expect(bin.slice(0, 4)).toBe('RIFF');
        expect(bin.length).toBe(44 + 16000 * 2);
        expect(arg.configuracaoGeracao).toEqual({ temperature: 0 });
    });
    it('encaminha sinal e fetchImpl', async () => {
        chamarGemini.mockResolvedValue('x');
        const sinal = new AbortController().signal; const fetchImpl = vi.fn();
        await transcreverFala({ chave: 'K', amostras: audio(), sinal, fetchImpl });
        const arg = chamarGemini.mock.calls[0][0];
        expect(arg.sinal).toBe(sinal); expect(arg.fetchImpl).toBe(fetchImpl);
    });
    it('sem fetchImpl nao envia a chave fetchImpl', async () => {
        chamarGemini.mockResolvedValue('x');
        await transcreverFala({ chave: 'K', amostras: audio() });
        expect('fetchImpl' in chamarGemini.mock.calls[0][0]).toBe(false);
        expect(chamarGemini.mock.calls[0][0].sinal).toBeNull();
    });
    it("audio curto (<0.3 s) ou ausente: '' sem chamar a IA", async () => {
        expect(await transcreverFala({ chave: 'K', amostras: new Float32Array(4000) })).toBe('');
        expect(await transcreverFala({ chave: 'K', amostras: null })).toBe('');
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('exatamente 0.3 s ja e enviado', async () => {
        chamarGemini.mockResolvedValue('ok');
        expect(await transcreverFala({ chave: 'K', amostras: new Float32Array(4800) })).toBe('ok');
    });
    it("'O Gemini respondeu vazio' vira ''", async () => {
        chamarGemini.mockRejectedValue(new Error('O Gemini respondeu vazio. Tente reformular a mensagem.'));
        expect(await transcreverFala({ chave: 'K', amostras: audio() })).toBe('');
    });
    it('outros erros sobem', async () => {
        chamarGemini.mockRejectedValue(new Error('Cota estourada'));
        await expect(transcreverFala({ chave: 'K', amostras: audio() })).rejects.toThrow('Cota estourada');
        chamarGemini.mockRejectedValue('falha');
        await expect(transcreverFala({ chave: 'K', amostras: audio() })).rejects.toBe('falha');
    });
    it("resposta '(vazio)' vira ''", async () => {
        chamarGemini.mockResolvedValue('(vazio)');
        expect(await transcreverFala({ chave: 'K', amostras: audio() })).toBe('');
    });
});
