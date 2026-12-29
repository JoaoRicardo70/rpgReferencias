import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const fala = vi.hoisted(() => ({ falando: false, ouvinte: null }));
const cfg = vi.hoisted(() => ({ interromperFalando: false }));
const grav = vi.hoisted(() => ({ fila: [], pendentes: [] }));

vi.mock('./falaSexta', () => ({
    estaFalando: () => fala.falando,
    pararVoz: () => { fala.falando = false; },
    assinarFimDaFala: (fn) => { fala.ouvinte = fn; return () => {}; },
}));
// Cada gravação: se há resultado na fila, resolve com ele; senão fica pendente (até parar() ou resolver na mão).
vi.mock('./ditadoGemini', () => ({
    podeGravarFala: () => true,
    gravarAteCalar: vi.fn(() => {
        let resolver;
        const resultado = new Promise((r) => { resolver = r; });
        const parar = vi.fn(() => resolver({ amostras: new Float32Array(0), motivo: 'sem-fala', pico: 0, daChamada: false, duracaoMs: 0 }));
        if (grav.fila.length) resolver(grav.fila.shift());
        else grav.pendentes.push(resolver);
        return { parar, resultado };
    }),
    transcreverFala: vi.fn(async () => ''),
}));
vi.mock('../core/configuracoes', () => ({ lerConfig: () => ({ interromperFalando: cfg.interromperFalando }) }));

import * as C from './chamadaSexta';
import { gravarAteCalar } from './ditadoGemini';
import { CHAVE_MIC } from '../core/dispositivosAudio';

const reconhecimentos = [];
class Reco { constructor() { reconhecimentos.push(this); } start() {} stop() {} abort() {} }
const micMesa = (deviceId = 'dev-chamada') => ({ getAudioTracks: () => [{ kind: 'audio', getSettings: () => ({ deviceId }) }] });
const mudo = (daChamada, extra = {}) => ({ amostras: new Float32Array(0), motivo: 'sem-fala', pico: 0, daChamada, duracaoMs: 8000, ...extra });
let avisar;
const conversa = () => C.registrarConversa(() => ({ iaConfigurada: true, mensagem: '', dialogos: { avisar }, sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' } }));
const UA_ORIGINAL = navigator.userAgent;
const definirUA = (ua) => Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => ua });
// Deixa as gravações da fila terminarem e o microfone reabrir (ESPERA_REABRIR_MS = 250).
const ciclo = async (n = 1) => { for (let i = 0; i < n; i++) await vi.advanceTimersByTimeAsync(300); };
const ultimaChamada = () => gravarAteCalar.mock.calls[gravarAteCalar.mock.calls.length - 1][0];
const avisosCom = (re) => avisar.mock.calls.filter(([t]) => re.test(t));

let getUserMedia;
beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    grav.fila.length = 0; grav.pendentes.length = 0;
    reconhecimentos.length = 0;
    cfg.interromperFalando = false;
    fala.falando = false;
    sessionStorage.clear();
    localStorage.clear();
    avisar = vi.fn();
    window.SpeechRecognition = Reco;
    window.AudioContext = class {};
    getUserMedia = vi.fn(async () => ({ getTracks: () => [] }));
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
});
afterEach(async () => {
    C.informarMicDaMesa(null);
    C.reiniciarChamadaParaTeste();
    await vi.advanceTimersByTimeAsync(0);
    vi.useRealTimers();
    definirUA(UA_ORIGINAL);
    localStorage.clear();
    delete window.SpeechRecognition; delete window.AudioContext; delete navigator.mediaDevices;
});

describe('modoDeOuvir / podeOuvir com micEscolhido', () => {
    it('com microfone escolhido em Configurações (sem a mesa) ouve pelo Gemini, sem reconhecimento do navegador', () => {
        localStorage.setItem(CHAVE_MIC, JSON.stringify({ deviceId: 'mic1', label: 'USB' }));
        conversa(); C.ligarChamada();
        expect(gravarAteCalar).toHaveBeenCalledWith({ streamBase: null, deviceId: '' });
        expect(reconhecimentos).toHaveLength(0);
    });
    it('sem microfone escolhido (nem mesa) usa o reconhecimento do navegador', () => {
        conversa(); C.ligarChamada();
        expect(gravarAteCalar).not.toHaveBeenCalled();
        expect(reconhecimentos).toHaveLength(1);
    });
    it('preferência só com nome (sem deviceId) não conta como escolhido', () => {
        localStorage.setItem(CHAVE_MIC, JSON.stringify({ deviceId: '', label: 'USB' }));
        conversa(); C.ligarChamada();
        expect(gravarAteCalar).not.toHaveBeenCalled();
        expect(reconhecimentos).toHaveLength(1);
    });
    it('podeOuvir: sem reconhecimento e sem IA → false; com IA → true', () => {
        delete window.SpeechRecognition;
        localStorage.setItem(CHAVE_MIC, JSON.stringify({ deviceId: 'mic1', label: 'USB' }));
        expect(C.podeOuvir(false)).toBe(false);
        expect(C.podeOuvir(true)).toBe(true);
    });
});

describe('sem som pela trilha da chamada da mesa', () => {
    it('duas capturas mudas seguidas → passa a ouvir pelo próprio microfone (aparelho da chamada) e avisa ok', async () => {
        grav.fila.push(mudo(true), mudo(true));
        conversa(); C.informarMicDaMesa(micMesa('dev-chamada')); C.ligarChamada();
        expect(gravarAteCalar.mock.calls[0][0]).toEqual({ streamBase: expect.anything(), deviceId: '' });
        await ciclo(2);
        expect(gravarAteCalar).toHaveBeenCalledTimes(3);
        expect(ultimaChamada()).toEqual({ streamBase: null, deviceId: 'dev-chamada' });
        const avisos = avisosCom(/Não chegou som pelo microfone da chamada/);
        expect(avisos).toHaveLength(1);
        expect(avisos[0][1]).toBe('ok');
        expect(avisosCom(/Não chega som do seu microfone/)).toHaveLength(0);
    });
    it('uma só captura muda não troca', async () => {
        grav.fila.push(mudo(true));
        conversa(); C.informarMicDaMesa(micMesa()); C.ligarChamada();
        await ciclo(1);
        expect(ultimaChamada().streamBase).not.toBeNull();
        expect(avisar).not.toHaveBeenCalled();
    });
    it("deviceId 'default' da trilha vira '' (o padrão do sistema / o salvo)", async () => {
        grav.fila.push(mudo(true), mudo(true));
        conversa(); C.informarMicDaMesa(micMesa('default')); C.ligarChamada();
        await ciclo(2);
        expect(ultimaChamada()).toEqual({ streamBase: null, deviceId: '' });
    });
    it('trilha sem getSettings (ou que lança) → deviceId vazio, sem quebrar', async () => {
        grav.fila.push(mudo(true), mudo(true));
        const quebra = { getAudioTracks: () => [{ kind: 'audio', getSettings: () => { throw new Error('x'); } }] };
        conversa(); C.informarMicDaMesa(quebra); C.ligarChamada();
        await ciclo(2);
        expect(ultimaChamada()).toEqual({ streamBase: null, deviceId: '' });
        C.reiniciarChamadaParaTeste();
        await ciclo(1);
        vi.clearAllMocks();
        grav.fila.push(mudo(true), mudo(true));
        conversa(); C.informarMicDaMesa({ getAudioTracks: () => [{ kind: 'audio' }] }); C.ligarChamada();
        await ciclo(2);
        expect(ultimaChamada()).toEqual({ streamBase: null, deviceId: '' });
    });
    it('captura curta (< 3 s) não conta como "sem som"', async () => {
        grav.fila.push(mudo(true, { duracaoMs: 2999 }), mudo(true, { duracaoMs: 2999 }), mudo(true, { duracaoMs: 100 }));
        conversa(); C.informarMicDaMesa(micMesa()); C.ligarChamada();
        await ciclo(3);
        expect(ultimaChamada().streamBase).not.toBeNull();
        expect(avisar).not.toHaveBeenCalled();
    });
    it('exatamente 3000 ms conta', async () => {
        grav.fila.push(mudo(true, { duracaoMs: 3000 }), mudo(true, { duracaoMs: 3000 }));
        conversa(); C.informarMicDaMesa(micMesa()); C.ligarChamada();
        await ciclo(2);
        expect(ultimaChamada().streamBase).toBeNull();
    });
    it('pico ≥ 0,0005 (ruído chegando) não conta como "sem som"', async () => {
        grav.fila.push(mudo(true, { pico: 0.0005 }), mudo(true, { pico: 0.001 }), mudo(true, { pico: 0.0005 }));
        conversa(); C.informarMicDaMesa(micMesa()); C.ligarChamada();
        await ciclo(3);
        expect(ultimaChamada().streamBase).not.toBeNull();
        expect(avisar).not.toHaveBeenCalled();
    });
    it('uma captura com som no meio zera o contador', async () => {
        grav.fila.push(mudo(true), mudo(true, { pico: 0.01 }), mudo(true));
        conversa(); C.informarMicDaMesa(micMesa()); C.ligarChamada();
        await ciclo(3);
        expect(gravarAteCalar).toHaveBeenCalledTimes(4);
        expect(ultimaChamada().streamBase).not.toBeNull();
        expect(avisar).not.toHaveBeenCalled();
    });
    it('no celular nunca troca a trilha da chamada: avisa para conferir o microfone (uma vez)', async () => {
        definirUA('Mozilla/5.0 (Linux; Android 14) Mobile');
        grav.fila.push(mudo(true), mudo(true), mudo(true), mudo(true));
        conversa(); C.informarMicDaMesa(micMesa()); C.ligarChamada();
        await ciclo(4);
        expect(ultimaChamada().streamBase).not.toBeNull();
        expect(avisosCom(/Não chegou som pelo microfone da chamada/)).toHaveLength(0);
        const erro = avisosCom(/Não chega som do seu microfone/);
        expect(erro).toHaveLength(1);
        expect(erro[0][1]).toBe('erro');
    });
    it('já trocado e o próprio microfone também mudo → avisa erro uma vez', async () => {
        grav.fila.push(mudo(true), mudo(true), mudo(false), mudo(false), mudo(false), mudo(false));
        conversa(); C.informarMicDaMesa(micMesa()); C.ligarChamada();
        await ciclo(6);
        expect(ultimaChamada().streamBase).toBeNull();
        expect(avisosCom(/Não chegou som pelo microfone da chamada/)).toHaveLength(1);
        expect(avisosCom(/Não chega som do seu microfone/)).toHaveLength(1);
    });
    it('informarMicDaMesa(novo stream) volta a tentar pela trilha da chamada', async () => {
        grav.fila.push(mudo(true), mudo(true));
        conversa(); C.informarMicDaMesa(micMesa()); C.ligarChamada();
        await ciclo(2);
        expect(ultimaChamada().streamBase).toBeNull();
        const novo = micMesa('dev-novo');
        C.informarMicDaMesa(novo);
        // termina a captura pendente (com som) e o microfone reabre
        grav.pendentes.shift()(mudo(false, { pico: 0.01 }));
        await ciclo(1);
        expect(ultimaChamada()).toEqual({ streamBase: novo, deviceId: '' });
    });
    it('informarMicDaMesa zera o contador de capturas mudas', async () => {
        grav.fila.push(mudo(true));
        conversa(); C.informarMicDaMesa(micMesa()); C.ligarChamada();
        await ciclo(1); // 1 muda; a 2ª está pendente
        C.informarMicDaMesa(micMesa('outro'));
        grav.pendentes.shift()(mudo(true)); // 2ª muda, mas o contador foi zerado
        await ciclo(1);
        expect(ultimaChamada().streamBase).not.toBeNull();
        expect(avisar).not.toHaveBeenCalled();
    });
    it('ligarChamada de novo volta a tentar pela trilha da chamada', async () => {
        grav.fila.push(mudo(true), mudo(true));
        const mic = micMesa();
        conversa(); C.informarMicDaMesa(mic); C.ligarChamada();
        await ciclo(2);
        expect(ultimaChamada().streamBase).toBeNull();
        C.desligarChamada(); // parar() resolve a pendente (descartada)
        await ciclo(1);
        gravarAteCalar.mockClear();
        C.ligarChamada();
        expect(gravarAteCalar).toHaveBeenCalledTimes(1);
        expect(ultimaChamada()).toEqual({ streamBase: mic, deviceId: '' });
    });
});

describe('sem som pelo próprio microfone (sem a mesa)', () => {
    beforeEach(() => { localStorage.setItem(CHAVE_MIC, JSON.stringify({ deviceId: 'mic1', label: 'USB' })); });
    it('duas capturas mudas → avisa erro (Configurações) uma vez por chamada', async () => {
        grav.fila.push(mudo(false), mudo(false), mudo(false), mudo(false), mudo(false), mudo(false));
        conversa(); C.ligarChamada();
        await ciclo(6);
        const erro = avisosCom(/Não chega som do seu microfone/);
        expect(erro).toHaveLength(1);
        expect(erro[0][1]).toBe('erro');
        expect(erro[0][0]).toMatch(/Configurações/);
        expect(avisosCom(/Não chegou som pelo microfone da chamada/)).toHaveLength(0);
        // continua sem deviceId explícito (o salvo é aplicado dentro do gravarAteCalar)
        expect(ultimaChamada()).toEqual({ streamBase: null, deviceId: '' });
    });
    it('uma nova chamada pode avisar de novo', async () => {
        grav.fila.push(mudo(false), mudo(false));
        conversa(); C.ligarChamada();
        await ciclo(2);
        expect(avisosCom(/Não chega som do seu microfone/)).toHaveLength(1);
        C.desligarChamada();
        await ciclo(1);
        grav.fila.push(mudo(false), mudo(false));
        C.ligarChamada();
        await ciclo(2);
        expect(avisosCom(/Não chega som do seu microfone/)).toHaveLength(2);
    });
    it('daChamada=false nunca liga o "ignorar mic da mesa" (sem mesa, nada a trocar)', async () => {
        grav.fila.push(mudo(false), mudo(false));
        conversa(); C.ligarChamada();
        await ciclo(2);
        expect(gravarAteCalar.mock.calls.every(([a]) => a.streamBase === null && a.deviceId === '')).toBe(true);
    });
});

describe('monitor de interrupção usa o microfone escolhido', () => {
    it('getUserMedia do monitor leva deviceId ideal do salvo', async () => {
        cfg.interromperFalando = true;
        localStorage.setItem(CHAVE_MIC, JSON.stringify({ deviceId: 'mic1', label: 'USB' }));
        conversa(); C.ligarChamada();
        fala.falando = true; fala.ouvinte('inicio');
        await vi.advanceTimersByTimeAsync(0);
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(getUserMedia.mock.calls[0][0].audio).toMatchObject({ echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1, deviceId: { ideal: 'mic1' } });
    });
    it('sem preferido o monitor não pede deviceId', async () => {
        cfg.interromperFalando = true;
        conversa(); C.ligarChamada();
        fala.falando = true; fala.ouvinte('inicio');
        await vi.advanceTimersByTimeAsync(0);
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(getUserMedia.mock.calls[0][0].audio.deviceId).toBeUndefined();
    });
});
