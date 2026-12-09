/**
 * GravadorPanel.jsx com o personagem Surdo (voz.surdoForcado): a mixagem so leva a voz do Mestre.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act, screen } from '@testing-library/react';
import { VoiceContext } from '../../hooks/VoiceContext';
import useStore from '../../stores/useStore';
import GravadorPanel from './GravadorPanel.jsx';

class MockMediaRecorder {
    constructor() { this.state = 'inactive'; }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; if (this.onstop) this.onstop(); }
}

let contextos;
class MockAudioContext {
    constructor() { this.state = 'running'; this.fontes = []; this.ganhos = []; contextos.push(this); }
    createAnalyser() { return { fftSize: 0, frequencyBinCount: 128, getByteFrequencyData: vi.fn() }; }
    createMediaStreamSource(stream) { const f = { stream, connect: vi.fn(), disconnect: vi.fn() }; this.fontes.push(f); return f; }
    createMediaStreamDestination() { return { stream: { getAudioTracks: () => [{ kind: 'audio' }] } }; }
    createGain() { const g = { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() }; this.ganhos.push(g); return g; }
    resume() {}
    close() { this.state = 'closed'; }
}

class MockMediaStream {
    constructor(tracks) { this.tracks = tracks || []; }
    getTracks() { return this.tracks; }
    getAudioTracks() { return this.tracks.filter(t => t.kind === 'audio'); }
}

const streamAudio = (id) => { const t = [{ kind: 'audio', stop: vi.fn() }]; return { id, getTracks: () => t, getAudioTracks: () => t }; };

let comAudioDaPagina;

beforeEach(() => {
    contextos = [];
    comAudioDaPagina = true;
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal('MediaRecorder', MockMediaRecorder);
    vi.stubGlobal('AudioContext', MockAudioContext);
    vi.stubGlobal('MediaStream', MockMediaStream);
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    vi.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const video = { kind: 'video', stop: vi.fn(), getSettings: () => ({ displaySurface: 'browser' }) };
    Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
            getUserMedia: vi.fn(() => Promise.resolve(streamAudio('micProprio'))),
            getDisplayMedia: vi.fn(() => Promise.resolve({
                getTracks: () => [video],
                getVideoTracks: () => [video],
                getAudioTracks: () => (comAudioDaPagina ? [{ kind: 'audio', stop: vi.fn() }] : [])
            }))
        }
    });
    useStore.setState({ meuNome: 'Alice', cenario: { tavernaMestres: { Mestre: 'ap1' } } });
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const base = () => ({
    meuStream: streamAudio('meu'),
    conexoes: [
        { id: 'anime-rpg-mestre', stream: streamAudio('sMestre') },
        { id: 'anime-rpg-bruno', stream: streamAudio('sBruno') }
    ],
    surdo: false,
    surdoForcado: false
});
const surdo = (v) => ({ ...v, surdo: true, surdoForcado: true });

const arvore = (v) => React.createElement(VoiceContext.Provider, { value: v }, React.createElement(GravadorPanel));

async function gravar(v) {
    let utils;
    await act(async () => { utils = render(arvore(v)); });
    await act(async () => {
        fireEvent.click(screen.getByText('▶ INICIAR GRAVAÇÃO'));
        for (let i = 0; i < 8; i++) await Promise.resolve();
    });
    return { trocar: (n) => act(async () => { utils.rerender(arvore(n)); }) };
}

const mix = () => contextos[0];
// Vozes ligadas agora na mixagem (criadas e ainda nao desconectadas).
const ligadas = () => mix().fontes.filter(f => f.stream.id && !f.disconnect.mock.calls.length).map(f => f.stream.id).sort();

describe('GravadorPanel - personagem Surdo', () => {
    it('sem estados grava todas as vozes', async () => {
        await gravar(base());
        expect(ligadas()).toEqual(['meu', 'sBruno', 'sMestre']);
    });

    it('com audio da pagina: so o Mestre entre as remotas e ganho 0 (nao grava em dobro)', async () => {
        await gravar(surdo(base()));
        expect(ligadas()).toEqual(['meu', 'sMestre']);
        expect(mix().ganhos[0].gain.value).toBe(0);
    });

    it('sem audio da pagina: o Mestre entra pela mixagem com ganho 1', async () => {
        comAudioDaPagina = false;
        await gravar(surdo(base()));
        expect(ligadas()).toEqual(['meu', 'sMestre']);
        expect(mix().ganhos[0].gain.value).toBe(1);
        expect(mix().fontes.find(f => f.stream.id === 'sMestre').connect).toHaveBeenCalledWith(mix().ganhos[0]);
    });

    it('sem Mestre marcado nenhuma voz remota entra', async () => {
        useStore.setState({ cenario: null });
        await gravar(surdo(base()));
        expect(ligadas()).toEqual(['meu']);
    });

    it('ficar Surdo durante a gravacao corta os jogadores e remover devolve', async () => {
        const v = base();
        const { trocar } = await gravar(v);
        await trocar(surdo(v));
        expect(ligadas()).toEqual(['meu', 'sMestre']);
        expect(mix().ganhos[0].gain.value).toBe(0);
        await trocar({ ...v });
        expect(ligadas()).toEqual(['meu', 'sBruno', 'sMestre']);
    });

    it('ensurdecer manual seguido de Surdo forcado: o ganho vai de 1 para 0', async () => {
        const v = { ...base(), surdo: true };
        const { trocar } = await gravar(v);
        expect(mix().ganhos[0].gain.value).toBe(1);
        await trocar(surdo(v));
        expect(mix().ganhos[0].gain.value).toBe(0);
    });

    it('jogador que entra na call durante a gravacao nao e captado', async () => {
        const v = surdo(base());
        const { trocar } = await gravar(v);
        await trocar({ ...v, conexoes: [...v.conexoes, { id: 'anime-rpg-carla', stream: streamAudio('sCarla') }] });
        expect(ligadas()).toEqual(['meu', 'sMestre']);
    });

    // As conexoes de voz continuam as mesmas; so a marca de Mestre no cenario muda (como no app real).
    it('marca do Mestre chegando durante a gravacao passa a incluir a voz dele', async () => {
        comAudioDaPagina = false;
        useStore.setState({ cenario: {} });
        const v = surdo(base());
        const { trocar } = await gravar(v);
        await act(async () => { useStore.setState({ cenario: { tavernaMestres: { Mestre: 'ap1' } } }); });
        await trocar({ ...v });
        expect(ligadas()).toEqual(['meu', 'sMestre']);
    });

    it('marca do Mestre removida (Modo Jogador) durante a gravacao tira a voz dele', async () => {
        comAudioDaPagina = false;
        const v = surdo(base());
        const { trocar } = await gravar(v);
        await act(async () => { useStore.setState({ cenario: { tavernaMestres: {} } }); });
        await trocar({ ...v });
        expect(ligadas()).toEqual(['meu']);
    });
});
