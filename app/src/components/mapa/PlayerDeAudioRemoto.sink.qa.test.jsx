import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// 🎧 Voltar para "Padrão do sistema" ('') também troca a saída; na montagem sem escolha, não chama.
vi.mock('firebase/storage', () => ({ ref: vi.fn(() => ({})), uploadBytes: vi.fn(() => Promise.resolve()) }));
vi.mock('firebase/functions', () => ({ httpsCallable: vi.fn(() => () => Promise.resolve({})) }));
vi.mock('../../services/firebase-config', () => ({ storage: {}, functions: {} }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn() }));

import { PlayerDeAudioRemoto as PlayerMapaVoz } from './MapaVoz';
import { PlayerDeAudioRemoto as PlayerVoiceRoom } from './VoiceRoom';

const stream = { id: 'remoto' };
let sinkOriginal;
let playOriginal;
let contextos;

function ContextoComSink() {
    this.state = 'running';
    this.destination = {};
    this.setSinkId = vi.fn(() => Promise.resolve());
    this.close = vi.fn(() => { this.state = 'closed'; return Promise.resolve(); });
    this.resume = vi.fn(() => Promise.resolve());
    this.createMediaStreamSource = () => ({ connect: vi.fn() });
    this.createGain = () => ({ gain: { value: 1 }, connect: vi.fn() });
    this.createDynamicsCompressor = () => ({ threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect: vi.fn() });
    contextos.push(this);
}

beforeEach(() => {
    contextos = [];
    sinkOriginal = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'setSinkId');
    HTMLMediaElement.prototype.setSinkId = vi.fn(() => Promise.resolve());
    playOriginal = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
    cleanup();
    if (sinkOriginal) Object.defineProperty(HTMLMediaElement.prototype, 'setSinkId', sinkOriginal);
    else delete HTMLMediaElement.prototype.setSinkId;
    HTMLMediaElement.prototype.play = playOriginal;
    delete window.AudioContext;
    delete window.webkitAudioContext;
    vi.restoreAllMocks();
});

const sinkEl = () => HTMLMediaElement.prototype.setSinkId;

describe.each([
    ['MapaVoz (sem Web Audio)', PlayerMapaVoz, () => { delete window.AudioContext; }],
    ['VoiceRoom', PlayerVoiceRoom, () => {}],
])('PlayerDeAudioRemoto %s - saída no <audio>', (_n, Player, preparar) => {
    beforeEach(() => preparar());

    it('montar sem escolha não chama setSinkId', () => {
        render(<Player stream={stream} volume={1} surdo={false} nome="Ana" sinkId="" />);
        expect(sinkEl()).not.toHaveBeenCalled();
    });
    it('montar sem sinkId (undefined) não chama setSinkId', () => {
        render(<Player stream={stream} volume={1} surdo={false} nome="Ana" />);
        expect(sinkEl()).not.toHaveBeenCalled();
    });
    it('montar com escolha aplica', () => {
        render(<Player stream={stream} volume={1} surdo={false} nome="Ana" sinkId="fone" />);
        expect(sinkEl()).toHaveBeenCalledWith('fone');
    });
    it("voltar para '' chama setSinkId('')", () => {
        const { rerender } = render(<Player stream={stream} volume={1} surdo={false} nome="Ana" sinkId="fone" />);
        rerender(<Player stream={stream} volume={1} surdo={false} nome="Ana" sinkId="" />);
        expect(sinkEl()).toHaveBeenLastCalledWith('');
        expect(sinkEl()).toHaveBeenCalledTimes(2);
    });
    it("de '' para um fone e de volta", () => {
        const { rerender } = render(<Player stream={stream} volume={1} surdo={false} nome="Ana" sinkId="" />);
        rerender(<Player stream={stream} volume={1} surdo={false} nome="Ana" sinkId="caixas" />);
        rerender(<Player stream={stream} volume={1} surdo={false} nome="Ana" sinkId="" />);
        expect(sinkEl().mock.calls.map(c => c[0])).toEqual(['caixas', '']);
    });
    it('falha do setSinkId não quebra', () => {
        HTMLMediaElement.prototype.setSinkId = vi.fn(() => Promise.reject(new Error('NotAllowed')));
        expect(() => render(<Player stream={stream} volume={1} surdo={false} nome="Ana" sinkId="fone" />)).not.toThrow();
    });
    it('sem setSinkId no navegador não quebra', () => {
        delete HTMLMediaElement.prototype.setSinkId;
        const { rerender } = render(<Player stream={stream} volume={1} surdo={false} nome="Ana" sinkId="fone" />);
        expect(() => rerender(<Player stream={stream} volume={1} surdo={false} nome="Ana" sinkId="" />)).not.toThrow();
    });
});

describe('PlayerDeAudioRemoto MapaVoz - com Web Audio (AudioContext.setSinkId)', () => {
    beforeEach(() => { window.AudioContext = ContextoComSink; });

    it('montar sem escolha não chama setSinkId no contexto nem no <audio>', () => {
        render(<PlayerMapaVoz stream={stream} volume={1} surdo={false} sinkId="" />);
        expect(contextos[0].setSinkId).not.toHaveBeenCalled();
        expect(sinkEl()).not.toHaveBeenCalled();
    });
    it("escolher e voltar para '' troca no contexto", () => {
        const { rerender } = render(<PlayerMapaVoz stream={stream} volume={1} surdo={false} sinkId="fone" />);
        expect(contextos[0].setSinkId).toHaveBeenCalledWith('fone');
        rerender(<PlayerMapaVoz stream={stream} volume={1} surdo={false} sinkId="" />);
        expect(contextos[0].setSinkId).toHaveBeenLastCalledWith('');
        expect(sinkEl()).not.toHaveBeenCalled();
    });
    // Contexto novo já nasce na saída padrão: com '' não precisa (nem deve) chamar setSinkId de novo.
    it("stream novo depois de voltar para '' não chama setSinkId no contexto novo", () => {
        const { rerender } = render(<PlayerMapaVoz stream={stream} volume={1} surdo={false} sinkId="fone" />);
        rerender(<PlayerMapaVoz stream={stream} volume={1} surdo={false} sinkId="" />);
        rerender(<PlayerMapaVoz stream={{ id: 'outro' }} volume={1} surdo={false} sinkId="" />);
        expect(contextos).toHaveLength(2);
        expect(contextos[1].setSinkId).not.toHaveBeenCalled();
    });
    it('stream novo com fone escolhido aplica no contexto novo', () => {
        const { rerender } = render(<PlayerMapaVoz stream={stream} volume={1} surdo={false} sinkId="fone" />);
        rerender(<PlayerMapaVoz stream={{ id: 'outro' }} volume={1} surdo={false} sinkId="fone" />);
        expect(contextos[1].setSinkId).toHaveBeenCalledWith('fone');
    });
});
