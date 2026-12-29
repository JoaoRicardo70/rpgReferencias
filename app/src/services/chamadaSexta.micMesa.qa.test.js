import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const fala = vi.hoisted(() => ({ falando: false, ouvinte: null }));
vi.mock('./falaSexta', () => ({
    estaFalando: () => fala.falando,
    pararVoz: () => { fala.falando = false; },
    assinarFimDaFala: (fn) => { fala.ouvinte = fn; return () => {}; },
}));
vi.mock('./ditadoGemini', () => ({
    podeGravarFala: () => true,
    gravarAteCalar: vi.fn(() => ({ parar: vi.fn(), resultado: new Promise(() => {}) })),
    transcreverFala: vi.fn(),
}));
vi.mock('../core/configuracoes', () => ({ lerConfig: () => ({ interromperFalando: true }) }));

import * as C from './chamadaSexta';
import { gravarAteCalar } from './ditadoGemini';

const reconhecimentos = [];
class Reco { constructor() { reconhecimentos.push(this); } start() {} stop() {} abort() {} }
const mic = { getAudioTracks: () => [{ kind: 'audio' }] };
const conversa = (iaConfigurada = true) => C.registrarConversa(() => ({ iaConfigurada, mensagem: '' }));
const falarComecou = async () => { fala.falando = true; fala.ouvinte('inicio'); await Promise.resolve(); };
let getUserMedia;

beforeEach(() => {
    vi.clearAllMocks();
    reconhecimentos.length = 0;
    sessionStorage.clear();
    window.SpeechRecognition = Reco;
    window.AudioContext = class {};
    getUserMedia = vi.fn(async () => ({ getTracks: () => [] }));
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
});
afterEach(() => {
    C.informarMicDaMesa(null);
    C.reiniciarChamadaParaTeste();
    delete window.SpeechRecognition; delete window.AudioContext; delete navigator.mediaDevices;
});

describe('informarMicDaMesa', () => {
    it('com o mic da mesa, ouve pelo Gemini usando a mesma trilha (sem reconhecimento do navegador)', () => {
        conversa(); C.informarMicDaMesa(mic); C.ligarChamada();
        expect(gravarAteCalar).toHaveBeenCalledWith({ streamBase: mic, deviceId: '' });
        expect(reconhecimentos).toHaveLength(0);
    });
    it('com o mic da mesa não abre monitor de interrupção (nenhum segundo getUserMedia)', async () => {
        conversa(); C.informarMicDaMesa(mic); C.ligarChamada();
        await falarComecou();
        expect(getUserMedia).not.toHaveBeenCalled();
    });
    it('controle: sem mic da mesa o monitor abre o microfone', async () => {
        conversa(); C.ligarChamada();
        await falarComecou();
        expect(getUserMedia).toHaveBeenCalledTimes(1);
    });
    it('entrar na mesa com o monitor já aberto solta o microfone dele', async () => {
        const parar = vi.fn();
        getUserMedia.mockResolvedValue({ getTracks: () => [{ stop: parar }] });
        conversa(); C.ligarChamada();
        await falarComecou();
        C.informarMicDaMesa(mic);
        expect(parar).toHaveBeenCalled();
    });
    it.each([['null', null], ['stream sem áudio', { getAudioTracks: () => [] }], ['objeto qualquer', {}]])('%s: volta ao reconhecimento do navegador', (_n, valor) => {
        conversa(); C.informarMicDaMesa(mic); C.informarMicDaMesa(valor); C.ligarChamada();
        expect(gravarAteCalar).not.toHaveBeenCalled();
        expect(reconhecimentos).toHaveLength(1);
    });
});
