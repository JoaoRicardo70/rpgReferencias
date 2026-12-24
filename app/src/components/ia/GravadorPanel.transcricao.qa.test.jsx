/**
 * QA — GravadorPanel: transcrição da mesa, .txt ao encerrar, caixa de recuperação e preferência "Transcrever".
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act, screen, waitFor } from '@testing-library/react';
import { VoiceContext } from '../../hooks/VoiceContext';
import GravadorPanel from './GravadorPanel';

const h = vi.hoisted(() => ({ estado: {}, seguro: {}, gemini: null }));

vi.mock('../../stores/useStore', () => {
    const usar = vi.fn((s) => s(h.estado));
    usar.getState = () => h.estado;
    return { default: usar };
});
vi.mock('../../services/gravacaoSegura', () => {
    const nomes = ['iniciarSessaoSegura', 'guardarPedacoSeguro', 'atualizarSessaoSegura', 'montarArquivoSeguro', 'apagarSessaoSegura', 'listarSessoesInterrompidas'];
    return Object.fromEntries(nomes.map(n => [n, (...a) => h.seguro[n](...a)]));
});
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: (...a) => h.gemini(...a) }));

class Rec {
    static instancias = [];
    static isTypeSupported(t) { return t.startsWith('audio/webm') || t === 'video/webm'; }
    constructor(stream, op) { this.stream = stream; this.op = op; this.state = 'inactive'; Rec.instancias.push(this); }
    start() { this.state = 'recording'; }
    stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['dados']) });
        this.onstop?.();
    }
}
class Ctx {
    constructor() { this.state = 'running'; }
    createAnalyser() { return { fftSize: 0, frequencyBinCount: 8, getByteFrequencyData() {}, getFloatTimeDomainData: (a) => a.fill(0.5) }; }
    createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
    createMediaStreamDestination() { return { stream: { getAudioTracks: () => [{ kind: 'audio' }] } }; }
    createGain() { return { gain: { value: 1 }, connect() {}, disconnect() {} }; }
    resume() {}
    async close() { this.state = 'closed'; }
}
class Stream {
    constructor(t) { this.t = t || []; this.id = 'mic1'; }
    getTracks() { return this.t; }
    getAudioTracks() { return this.t.filter(x => x.kind === 'audio'); }
    getVideoTracks() { return this.t.filter(x => x.kind === 'video'); }
}

let baixados;
const lerBlob = (b) => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsText(b); });

function armazemFalso() {
    const pedacos = [];
    return {
        pedacos,
        iniciarSessaoSegura: vi.fn(async (m) => `g${m.inicio}`),
        guardarPedacoSeguro: vi.fn(async (id, seq, blob) => { pedacos.push(blob); return true; }),
        atualizarSessaoSegura: vi.fn(async () => {}),
        montarArquivoSeguro: vi.fn(async () => ({ blob: new Blob(pedacos, { type: 'audio/webm' }), quantos: pedacos.length })),
        apagarSessaoSegura: vi.fn(async () => {}),
        listarSessoesInterrompidas: vi.fn(async () => []),
    };
}

beforeEach(() => {
    localStorage.clear();
    Rec.instancias = [];
    baixados = [];
    h.estado = {
        meuNome: 'Natsu', mesaId: 'SALA1', isMestre: true, registrosCompartilhados: true,
        sextaFeiraConfig: { chaveGemini: 'k', modelo: 'm' },
        setGravacaoMesa: vi.fn(), setLoreCapitulosPresente: vi.fn(),
    };
    h.seguro = armazemFalso();
    h.gemini = vi.fn(async ({ configuracaoGeracao }) => (configuracaoGeracao ? '[{"inicio":"00:00","texto":"Eu ataco"}]' : 'O grupo atacou.'));
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal('MediaRecorder', Rec);
    vi.stubGlobal('MediaStream', Stream);
    vi.stubGlobal('AudioContext', Ctx);
    window.AudioContext = Ctx;
    vi.stubGlobal('requestAnimationFrame', () => 0);
    let ultimo;
    URL.createObjectURL = vi.fn((b) => { ultimo = b; return 'blob:x'; });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { baixados.push({ nome: this.download, blob: ultimo }); });
    Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: { getUserMedia: vi.fn(async () => new Stream([{ kind: 'audio', stop() {} }])) },
    });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); delete window.AudioContext; });

async function montar() {
    await act(async () => { render(<VoiceContext.Provider value={null}><GravadorPanel /></VoiceContext.Provider>); });
}
async function iniciar() {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    await act(async () => { fireEvent.click(screen.getByText('▶ INICIAR GRAVAÇÃO')); await vi.advanceTimersByTimeAsync(10); });
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
}
async function encerrar() {
    vi.useRealTimers();
    await act(async () => { fireEvent.click(screen.getByText('⏹ ENCERRAR E BAIXAR')); });
    await waitFor(() => expect(h.seguro.apagarSessaoSegura).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText('▶ INICIAR GRAVAÇÃO')).toBeTruthy());
}
const transcritores = () => Rec.instancias.filter(r => r.op?.audioBitsPerSecond === 24000);

describe('GravadorPanel + transcrição', () => {
    it('com chave do Gemini cria gravador extra por voz e ao encerrar baixa a gravação, o .txt e cria o capítulo', async () => {
        await montar();
        await iniciar();
        expect(transcritores()).toHaveLength(1);
        await encerrar();
        expect(baixados.map(b => b.nome.replace(/\d{4}-.*\./, 'X.'))).toEqual([expect.stringMatching(/^gravacao_Natsu_/), expect.stringMatching(/^Transcricao SALA1 .*txt$/)]);
        expect(await lerBlob(baixados[1].blob)).toContain('Natsu: Eu ataco');
        expect(h.estado.setLoreCapitulosPresente).toHaveBeenCalledTimes(1);
        expect(h.estado.setGravacaoMesa).toHaveBeenLastCalledWith(null);
    });

    it('sem chave: não cria transcritor nem .txt, e avisa no log', async () => {
        h.estado.sextaFeiraConfig = {};
        await montar();
        await iniciar();
        expect(transcritores()).toHaveLength(0);
        expect(screen.getByText(/Sem chave do Gemini/)).toBeTruthy();
        await encerrar();
        expect(baixados).toHaveLength(1);
    });

    it('"Transcrever" desmarcado persiste em localStorage, vale ao remontar e não cria transcritor', async () => {
        await montar();
        fireEvent.click(screen.getByRole('checkbox', { name: /Transcrever a mesa/ }));
        expect(localStorage.getItem('rpg_gravador_transcrever')).toBe('0');
        cleanup();
        await montar();
        expect(screen.getByRole('checkbox', { name: /Transcrever a mesa/ }).checked).toBe(false);
        await iniciar();
        expect(transcritores()).toHaveLength(0);
        await encerrar();
        expect(baixados.some(b => b.nome.endsWith('.txt'))).toBe(false);
    });

    it('recuperar uma sessão com falas baixa o arquivo e o .txt e apaga a sessão', async () => {
        const inicio = new Date(2026, 0, 1, 20, 0, 0).getTime();
        const sessao = { id: 'g1', inicio, mesa: 'SALA1', nome: 'Natsu', extensao: 'webm', participantes: ['Mestre'], linhas: [{ t: inicio + 5000, nome: 'Mestre', texto: 'Rolem' }] };
        h.seguro.listarSessoesInterrompidas = vi.fn().mockResolvedValueOnce([sessao]).mockResolvedValue([]);
        h.seguro.montarArquivoSeguro = vi.fn(async () => ({ blob: new Blob(['x']), quantos: 1 }));
        await montar();
        expect(screen.getByText(/1 falas transcritas/)).toBeTruthy();
        await act(async () => { fireEvent.click(screen.getByText('💾 Recuperar')); });
        await waitFor(() => expect(screen.queryByText(/Gravação interrompida encontrada/)).toBeNull());
        expect(baixados.map(b => b.nome)).toEqual([expect.stringMatching(/^gravacao_recuperada_Natsu_.*\.webm$/), expect.stringMatching(/^Transcricao SALA1 .*\.txt$/)]);
        const txt = await lerBlob(baixados[1].blob);
        expect(txt).toContain('[00:00:05] Mestre: Rolem');
        expect(h.seguro.apagarSessaoSegura).toHaveBeenCalledWith('g1');
    });

    it('falha ao recuperar mantém a sessão guardada', async () => {
        h.seguro.listarSessoesInterrompidas = vi.fn(async () => [{ id: 'g1', inicio: 1 }]);
        h.seguro.montarArquivoSeguro = vi.fn(async () => { throw new Error('disco'); });
        await montar();
        await act(async () => { fireEvent.click(screen.getByText('💾 Recuperar')); });
        expect(screen.getByText(/Não deu para recuperar: disco/)).toBeTruthy();
        expect(h.seguro.apagarSessaoSegura).not.toHaveBeenCalled();
    });

    it.each([[false, 0], [true, 1]])('descartar com confirmação=%s apaga %i vez(es)', async (resposta, vezes) => {
        h.seguro.listarSessoesInterrompidas = vi.fn(async () => [{ id: 'g1', inicio: 1 }]);
        window.confirm = vi.fn(() => resposta);
        await montar();
        await act(async () => { fireEvent.click(screen.getByText('🗑️ Descartar')); });
        expect(h.seguro.apagarSessaoSegura).toHaveBeenCalledTimes(vezes);
        expect(baixados).toHaveLength(0);
    });

    // Robustez: o que a proteção em disco não conseguiu guardar não pode sumir.
    it('se o disco recusa os pedaços (cota cheia), a gravação da memória ainda é baixada', async () => {
        h.seguro.guardarPedacoSeguro = vi.fn(async () => false);
        await montar();
        await iniciar();
        await act(async () => { Rec.instancias[0].ondataavailable({ data: new Blob(['pedaco']) }); });
        await encerrar();
        expect(baixados.some(b => b.nome.startsWith('gravacao_'))).toBe(true);
    });

    it('se montar o arquivo do disco falhar, a sessão guardada não é apagada', async () => {
        h.seguro.montarArquivoSeguro = vi.fn(async () => { throw new Error('leitura'); });
        await montar();
        await iniciar();
        await act(async () => { Rec.instancias[0].ondataavailable({ data: new Blob(['pedaco']) }); });
        vi.useRealTimers();
        await act(async () => { fireEvent.click(screen.getByText('⏹ ENCERRAR E BAIXAR')); });
        await waitFor(() => expect(screen.getByText('▶ INICIAR GRAVAÇÃO')).toBeTruthy());
        expect(h.seguro.apagarSessaoSegura).not.toHaveBeenCalled();
    });
});
