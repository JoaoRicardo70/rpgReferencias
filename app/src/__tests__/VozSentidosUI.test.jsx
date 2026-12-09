import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('../services/firebase-sync', async (original) => ({ ...(await original()), salvarCenarioCompleto: vi.fn() }));
vi.mock('../components/mapa/MapaSextaFeira', () => ({ MapaOlhoSextaFeira: () => null }));
vi.mock('../components/mapa/useOuvidoSextaFeira', () => ({ useOuvidoSextaFeira: () => {}, default: () => {} }));

import useStore from '../stores/useStore';
import { VoiceContext } from '../hooks/VoiceContext';
import AudioVozGlobal from '../components/comunicacao/AudioVozGlobal';
import { AbaVoz } from '../components/comunicacao/DockComunicacao';
import { MapaSessaoRP, PlayerDeAudioRemoto } from '../components/mapa/MapaVoz';
import { idDeVoz } from '../core/volumesVoz';

let ganhos; // streamId -> ganho
const AudioContextOriginal = window.AudioContext;

beforeEach(() => {
    localStorage.clear();
    ganhos = {};
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
    window.AudioContext = class {
        constructor() { this.state = 'running'; this.destination = {}; }
        setSinkId() { return Promise.resolve(); }
        createMediaStreamSource(stream) { this.stream = stream; return { connect() {} }; }
        createGain() { const g = { gain: { value: 1 }, connect() {} }; ganhos[this.stream.id] = g; return g; }
        createDynamicsCompressor() { const p = () => ({ value: 0 }); return { threshold: p(), knee: p(), ratio: p(), attack: p(), release: p(), connect() {} }; }
        resume() { return Promise.resolve(); }
        close() { this.state = 'closed'; return Promise.resolve(); }
    };
    useStore.setState({ meuNome: 'Alice', cenario: { tavernaMestres: { Mestre: 'ap1' } }, personagens: {} });
});

afterEach(() => {
    cleanup();
    window.AudioContext = AudioContextOriginal;
    vi.restoreAllMocks();
});

const SALA = ['Alice', 'Mestre', 'Bruno'];
const conexoes = [
    { id: idDeVoz('Mestre'), stream: { id: 'sMestre' } },
    { id: idDeVoz('Bruno'), stream: { id: 'sBruno' } }
];
const voz = (over = {}) => ({
    voiceStatus: 'Online', mutado: false, surdo: false, mudoForcado: false, surdoForcado: false,
    conexoes, selectedSpeaker: '', toggleMute: vi.fn(), toggleDeafen: vi.fn(), mics: [], speakers: [], ...over
});
const arvore = (v, sala = SALA) => (
    <VoiceContext.Provider value={v}><AudioVozGlobal tavernaAtivos={sala} /></VoiceContext.Provider>
);
const volumes = () => ({ mestre: ganhos.sMestre.gain.value, bruno: ganhos.sBruno.gain.value });
const banner = () => document.querySelector('.aviso-voz-sentidos');

describe('AudioVozGlobal - Surdo ouve so o Mestre', () => {
    it('sem estados todos sao ouvidos e nao ha aviso', () => {
        render(arvore(voz()));
        expect(volumes()).toEqual({ mestre: 2, bruno: 2 });
        expect(banner()).toBeNull();
    });

    it('surdo forcado: Mestre audivel, jogador em silencio', () => {
        render(arvore(voz({ surdo: true, surdoForcado: true })));
        expect(volumes()).toEqual({ mestre: 2, bruno: 0 });
    });

    it('ensurdecer manual (nao forcado) silencia todos e nao mostra aviso', () => {
        render(arvore(voz({ surdo: true })));
        expect(volumes()).toEqual({ mestre: 0, bruno: 0 });
        expect(banner()).toBeNull();
    });

    it('sem marca de Mestre (cenario nulo) o surdo nao ouve ninguem', () => {
        useStore.setState({ cenario: null });
        render(arvore(voz({ surdo: true, surdoForcado: true })));
        expect(volumes()).toEqual({ mestre: 0, bruno: 0 });
    });

    it('reage a marca do Mestre aparecer e sumir durante a call', () => {
        useStore.setState({ cenario: {} });
        render(arvore(voz({ surdo: true, surdoForcado: true })));
        expect(volumes().mestre).toBe(0);
        act(() => { useStore.setState({ cenario: { tavernaMestres: { Mestre: 'ap1' } } }); });
        expect(volumes()).toEqual({ mestre: 2, bruno: 0 });
        act(() => { useStore.setState({ cenario: { tavernaMestres: {} } }); });
        expect(volumes()).toEqual({ mestre: 0, bruno: 0 });
    });

    it('remover o estado volta a ouvir todos', () => {
        const { rerender } = render(arvore(voz({ surdo: true, surdoForcado: true })));
        rerender(arvore(voz()));
        expect(volumes()).toEqual({ mestre: 2, bruno: 2 });
    });

    it('aviso aparece na call, com as duas frases, e some ao sair', () => {
        const v = voz({ mutado: true, surdo: true, mudoForcado: true, surdoForcado: true });
        const { rerender } = render(arvore(v));
        expect(banner().getAttribute('role')).toBe('status');
        expect(banner().querySelectorAll('span')).toHaveLength(2);
        rerender(arvore(v, ['Mestre', 'Bruno']));
        expect(banner()).toBeNull();
    });

    it('fora da call (sala vazia ou indefinida) nao ha aviso', () => {
        const v = voz({ mudoForcado: true, conexoes: [] });
        const { rerender } = render(arvore(v, []));
        expect(banner()).toBeNull();
        rerender(<VoiceContext.Provider value={v}><AudioVozGlobal /></VoiceContext.Provider>);
        expect(banner()).toBeNull();
    });
});

describe('PlayerDeAudioRemoto sem Web Audio (iOS ignora volume)', () => {
    it('surdo tambem usa muted no elemento e desfaz depois', () => {
        delete window.AudioContext;
        const stream = { id: 's' };
        const { container, rerender } = render(<PlayerDeAudioRemoto stream={stream} volume={1} surdo />);
        const audio = container.querySelector('audio');
        expect(audio.muted).toBe(true);
        expect(audio.volume).toBe(0);
        rerender(<PlayerDeAudioRemoto stream={stream} volume={1} surdo={false} />);
        expect(audio.muted).toBe(false);
        expect(audio.volume).toBe(1);
    });
});

describe('DockComunicacao (AbaVoz) - botoes', () => {
    const aba = (v, naCall = true) => render(<AbaVoz voz={v} estouNaCall={naCall} naTaverna={[]} alternarPresenca={vi.fn()} meuNome="Alice" compacto />);
    const botoes = () => [...document.querySelectorAll('.sala-party-controles .dock-com-redondo')].slice(0, 2);

    it('sem estados: habilitados e clicaveis', () => {
        const v = voz();
        aba(v);
        fireEvent.click(screen.getByLabelText('Silenciar microfone'));
        fireEvent.click(screen.getByLabelText('Ensurdecer'));
        expect(v.toggleMute).toHaveBeenCalledTimes(1);
        expect(v.toggleDeafen).toHaveBeenCalledTimes(1);
    });

    it('mudo forcado: so o microfone fica desabilitado', () => {
        const v = voz({ mutado: true, mudoForcado: true });
        aba(v);
        const [mic, fone] = botoes();
        expect(mic.disabled).toBe(true);
        expect(mic.title).toBe('Personagem Mudo: microfone fechado');
        expect(mic.getAttribute('aria-pressed')).toBe('true');
        expect(fone.disabled).toBe(false);
        fireEvent.click(mic);
        expect(v.toggleMute).not.toHaveBeenCalled();
    });

    it('surdo forcado: so o fone fica desabilitado', () => {
        const v = voz({ surdo: true, surdoForcado: true });
        aba(v);
        const [mic, fone] = botoes();
        expect(mic.disabled).toBe(false);
        expect(fone.disabled).toBe(true);
        expect(fone.title).toBe('Personagem Surdo: você só ouve o Mestre');
        fireEvent.click(fone);
        expect(v.toggleDeafen).not.toHaveBeenCalled();
    });

    it('fora da call os dois seguem desabilitados', () => {
        aba(voz(), false);
        botoes().forEach(b => expect(b.disabled).toBe(true));
    });
});

describe('Mapa (MapaSessaoRP) - botoes', () => {
    it('desabilita microfone e fone quando forcados', () => {
        const chatCtx = voz({ mutado: true, surdo: true, mudoForcado: true, surdoForcado: true, conexoes: [] });
        render(<MapaSessaoRP chatCtx={chatCtx} meuNome="Alice" personagens={{}} cenario={{ tavernaAtivos: [] }} isPresenteNaTaverna togglePresencaTaverna={vi.fn()} />);
        fireEvent.click(screen.getByText('▶ ENTRAR NO RÁDIO'));
        expect(screen.getByTitle('Personagem Mudo: microfone fechado').disabled).toBe(true);
        expect(screen.getByTitle('Personagem Surdo: você só ouve o Mestre').disabled).toBe(true);
    });
});
