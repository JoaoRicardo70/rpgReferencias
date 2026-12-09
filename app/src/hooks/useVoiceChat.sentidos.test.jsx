import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

const peers = vi.hoisted(() => []);

vi.mock('peerjs', () => {
    class Peer {
        constructor(id) {
            this.id = id;
            this.connections = {};
            this.handlers = {};
            this.destroy = vi.fn();
            peers.push(this);
        }
        on(ev, fn) { this.handlers[ev] = fn; }
        call() { return null; }
        reconnect() {}
    }
    return { default: Peer };
});

vi.mock('../core/iceServers', () => ({ montarIceServers: () => [], temTurnConfigurado: () => false }));

import { useVoiceChat } from './useVoiceChat';
import { estadoPortao } from '../core/audioVoz';

function criarTrilha() {
    const t = { kind: 'audio', enabled: true, stop: vi.fn(), clones: [] };
    t.clone = vi.fn(() => { const c = criarTrilha(); c.enabled = t.enabled; t.clones.push(c); return c; });
    return t;
}
function criarStream() {
    const trilha = criarTrilha();
    return { trilha, getTracks: () => [trilha], getAudioTracks: () => [trilha] };
}
function pendente() {
    let resolver;
    const promessa = new Promise((res) => { resolver = res; });
    return { promessa, resolver };
}
const esvaziar = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

let getUserMedia;
let quadros;
let nivel;
let agora;

beforeEach(() => {
    peers.length = 0;
    localStorage.clear();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('MediaStream', class { constructor(t = []) { this.trilhas = t; } getTracks() { return this.trilhas; } getAudioTracks() { return this.trilhas; } });
    // Laco do portao de ruido controlado quadro a quadro.
    quadros = new Map();
    let seq = 0;
    nivel = 0;
    agora = 0;
    vi.stubGlobal('requestAnimationFrame', (fn) => { quadros.set(++seq, fn); return seq; });
    vi.stubGlobal('cancelAnimationFrame', (id) => { quadros.delete(id); });
    vi.spyOn(performance, 'now').mockImplementation(() => agora);
    vi.stubGlobal('AudioContext', class {
        constructor() { this.sampleRate = 48000; this.state = 'running'; }
        createMediaStreamSource() { return { connect() {} }; }
        createAnalyser() { return { frequencyBinCount: 128, getByteFrequencyData: (d) => d.fill(nivel) }; }
        close() { this.state = 'closed'; return Promise.resolve(); }
    });
    getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia, enumerateDevices: vi.fn(() => Promise.resolve([])) } });
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const rodar = (n, v) => act(() => {
    nivel = v;
    for (let i = 0; i < n; i++) {
        agora += 16;
        const fila = [...quadros.values()];
        quadros.clear();
        fila.forEach(fn => fn());
    }
});

const LIVRE = { semFala: false, semAudicao: false };
const MUDO = { semFala: true, semAudicao: false };
const SURDO = { semFala: false, semAudicao: true };

const montar = (bloqueios, presente = true) => renderHook(
    ({ p, b }) => useVoiceChat('Alice', [], p, b),
    { initialProps: { p: presente, b: bloqueios } }
);

describe('useVoiceChat - Mudo', () => {
    it('ja Mudo antes de entrar: trilha nasce fechada, clone do analisador fica aberto', async () => {
        const s = criarStream();
        getUserMedia.mockResolvedValue(s);
        const { result, rerender } = montar(MUDO, false);
        expect(result.current.mutado).toBe(true);
        expect(result.current.mudoForcado).toBe(true);
        rerender({ p: true, b: MUDO });
        await esvaziar();
        expect(s.trilha.enabled).toBe(false);
        expect(s.trilha.clones[0].enabled).toBe(true);
    });

    it('ficar Mudo enquanto o navegador ainda abre o microfone tambem fecha a trilha', async () => {
        const d = pendente();
        getUserMedia.mockReturnValue(d.promessa);
        const { rerender } = montar(LIVRE);
        rerender({ p: true, b: MUDO });
        const s = criarStream();
        await act(async () => { d.resolver(s); await d.promessa; });
        await esvaziar();
        expect(s.trilha.enabled).toBe(false);
    });

    it('ficar Mudo com o microfone aberto fecha na hora; remover reabre', async () => {
        const s = criarStream();
        getUserMedia.mockResolvedValue(s);
        const { result, rerender } = montar(LIVRE);
        await esvaziar();
        rodar(5, 0);
        rodar(10, 200); // falando: o portao de ruido abre
        expect(s.trilha.enabled).toBe(true);
        rerender({ p: true, b: MUDO });
        expect(s.trilha.enabled).toBe(false);
        expect(result.current.mutado).toBe(true);
        rerender({ p: true, b: LIVRE });
        expect(s.trilha.enabled).toBe(true);
        expect(result.current.mutado).toBe(false);
        expect(result.current.mudoForcado).toBe(false);
    });

    it('mute manual anterior sobrevive ao Mudo', async () => {
        const s = criarStream();
        getUserMedia.mockResolvedValue(s);
        const { result, rerender } = montar(LIVRE);
        await esvaziar();
        act(() => { result.current.toggleMute(); });
        rerender({ p: true, b: MUDO });
        rerender({ p: true, b: LIVRE });
        expect(result.current.mutado).toBe(true);
        expect(s.trilha.enabled).toBe(false);
    });

    it('toggleMute e ignorado enquanto Mudo (nao abre o mic nem altera a preferencia)', async () => {
        const s = criarStream();
        getUserMedia.mockResolvedValue(s);
        const { result, rerender } = montar(MUDO);
        await esvaziar();
        act(() => { result.current.toggleMute(); });
        expect(s.trilha.enabled).toBe(false);
        rerender({ p: true, b: LIVRE });
        expect(result.current.mutado).toBe(false);
        expect(s.trilha.enabled).toBe(true);
    });

    it('referencia antiga de toggleMute tambem respeita o Mudo', async () => {
        const s = criarStream();
        getUserMedia.mockResolvedValue(s);
        const { result, rerender } = montar(LIVRE);
        await esvaziar();
        const antigo = result.current.toggleMute;
        rerender({ p: true, b: MUDO });
        act(() => { antigo(); });
        expect(s.trilha.enabled).toBe(false);
    });

    it('sair e voltar para a call continuando Mudo: microfone novo nasce fechado', async () => {
        const s1 = criarStream();
        const s2 = criarStream();
        getUserMedia.mockResolvedValueOnce(s1).mockResolvedValueOnce(s2);
        const { rerender } = montar(MUDO);
        await esvaziar();
        rerender({ p: false, b: MUDO });
        rerender({ p: true, b: MUDO });
        await esvaziar();
        expect(s2.trilha.enabled).toBe(false);
    });

    it('trocar de microfone Mudo: trilha enviada as ligacoes nasce fechada', async () => {
        const s1 = criarStream();
        const s2 = criarStream();
        getUserMedia.mockResolvedValueOnce(s1).mockResolvedValueOnce(s2);
        const replaceTrack = vi.fn();
        const { result } = montar(MUDO);
        await esvaziar();
        const peer = peers[0];
        peer.connections = { x: [{ peerConnection: { getSenders: () => [{ track: { kind: 'audio' }, replaceTrack }] } }] };
        act(() => { peer.handlers.open(peer.id); });
        await act(async () => { await result.current.trocarMicrofone('mic-2'); });
        expect(replaceTrack).toHaveBeenCalledWith(s2.trilha);
        expect(s2.trilha.enabled).toBe(false);
        expect(s2.trilha.clones[0].enabled).toBe(true);
    });

    it('ficar Mudo no meio da troca de microfone: o microfone novo nasce fechado', async () => {
        const s1 = criarStream();
        const d = pendente();
        getUserMedia.mockResolvedValueOnce(s1).mockReturnValueOnce(d.promessa);
        const { result, rerender } = montar(LIVRE);
        await esvaziar();
        let p;
        act(() => { p = result.current.trocarMicrofone('mic-2'); });
        rerender({ p: true, b: MUDO });
        const s2 = criarStream();
        await act(async () => { d.resolver(s2); await p; });
        expect(s2.trilha.enabled).toBe(false);
    });

    it('portao de ruido: voz alta nao abre o microfone enquanto Mudo; abre depois de remover', async () => {
        const s = criarStream();
        getUserMedia.mockResolvedValue(s);
        const { rerender } = montar(MUDO);
        await esvaziar();
        rodar(5, 0);
        rodar(20, 200);
        expect(s.trilha.enabled).toBe(false);
        expect(estadoPortao.ativo).toBe(true);
        expect(estadoPortao.aberto).toBe(false);
        rerender({ p: true, b: LIVRE });
        rodar(5, 200);
        expect(s.trilha.enabled).toBe(true);
        expect(estadoPortao.aberto).toBe(true);
    });

    it('portao ja aberto pela voz fecha ao ficar Mudo e continua fechado', async () => {
        const s = criarStream();
        getUserMedia.mockResolvedValue(s);
        const { rerender } = montar(LIVRE);
        await esvaziar();
        rodar(5, 0);
        rodar(10, 200);
        expect(s.trilha.enabled).toBe(true);
        rerender({ p: true, b: MUDO });
        rodar(10, 200);
        expect(s.trilha.enabled).toBe(false);
    });

    it('desligar o Filtro de Eco estando Mudo nao abre o microfone', async () => {
        const s = criarStream();
        getUserMedia.mockResolvedValue(s);
        const { result } = montar(MUDO);
        await esvaziar();
        act(() => { result.current.setSupressorAtivo(false); });
        expect(s.trilha.enabled).toBe(false);
        act(() => { result.current.setSupressorAtivo(true); });
        rodar(10, 200);
        expect(s.trilha.enabled).toBe(false);
    });
});

describe('useVoiceChat - Surdo', () => {
    it('Surdo forcado liga surdo/surdoForcado sem mexer no microfone', async () => {
        const s = criarStream();
        getUserMedia.mockResolvedValue(s);
        const { result } = montar(SURDO);
        await esvaziar();
        expect(result.current.surdo).toBe(true);
        expect(result.current.surdoForcado).toBe(true);
        expect(result.current.mutado).toBe(false);
        rodar(5, 0);
        rodar(10, 200);
        expect(s.trilha.enabled).toBe(true);
    });

    it('preferencia manual de ensurdecer volta ao remover o estado', () => {
        const { result, rerender } = montar(LIVRE, false);
        act(() => { result.current.toggleDeafen(); });
        rerender({ p: false, b: SURDO });
        rerender({ p: false, b: LIVRE });
        expect(result.current.surdo).toBe(true);
        expect(result.current.surdoForcado).toBe(false);
        act(() => { result.current.toggleDeafen(); });
        expect(result.current.surdo).toBe(false);
    });

    it('sem o 4o argumento o hook se comporta como antes', () => {
        const { result } = renderHook(() => useVoiceChat('Alice', [], false));
        expect(result.current).toMatchObject({ mutado: false, surdo: false, mudoForcado: false, surdoForcado: false });
        act(() => { result.current.toggleDeafen(); result.current.toggleMute(); });
        expect(result.current).toMatchObject({ mutado: true, surdo: true });
    });
});
