import React from 'react';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import SecaoDispositivosAudio from './SecaoDispositivosAudio';
import { VoiceContext } from '../../hooks/VoiceContext';
import { CHAVE_MIC, CHAVE_FONE } from '../../core/dispositivosAudio';

const mic = (deviceId, label) => ({ kind: 'audioinput', deviceId, label });
const saida = (deviceId, label) => ({ kind: 'audiooutput', deviceId, label });

let aparelhos;
let md;
let sinkOriginal;
let playOriginal;
let pauseOriginal;
let contextos;

const salvar = (chave, v) => localStorage.setItem(chave, JSON.stringify(v));
const salvo = (chave) => JSON.parse(localStorage.getItem(chave));
const esvaziar = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
const selMic = () => screen.getByLabelText('Microfone da chamada');
const selFone = () => screen.getByLabelText('Fone da chamada');
const opcoes = (sel) => Array.from(sel.querySelectorAll('option')).map(o => [o.value, o.textContent]);

class FakeCtx {
    constructor() {
        this.osc = { frequency: { value: 0 }, connect: vi.fn(n => n), start: vi.fn(), stop: vi.fn() };
        this.close = vi.fn(() => Promise.resolve());
        contextos.push(this);
    }
    createOscillator() { return this.osc; }
    createGain() { return { gain: { value: 1 }, connect: vi.fn(n => n) }; }
    createMediaStreamDestination() { return { stream: { id: 'destino' } }; }
}

async function renderizar(voz = null) {
    const r = render(<VoiceContext.Provider value={voz}><SecaoDispositivosAudio /></VoiceContext.Provider>);
    await esvaziar();
    return r;
}

beforeEach(() => {
    localStorage.clear();
    contextos = [];
    aparelhos = [
        mic('default', 'Padrão - Microfone (Realtek)'), mic('realtek', 'Microfone (Realtek)'), mic('hx', 'HyperX Cloud'),
        saida('default', 'Padrão - Alto-falantes'), saida('caixas', 'Alto-falantes (Realtek)'), saida('fone', 'Fone HyperX'),
    ];
    md = {
        enumerateDevices: vi.fn(() => Promise.resolve(aparelhos.slice())),
        getUserMedia: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
    };
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: md });
    sinkOriginal = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'setSinkId');
    HTMLMediaElement.prototype.setSinkId = vi.fn(() => Promise.resolve());
    playOriginal = HTMLMediaElement.prototype.play;
    pauseOriginal = HTMLMediaElement.prototype.pause;
    HTMLMediaElement.prototype.play = vi.fn(() => Promise.resolve());
    HTMLMediaElement.prototype.pause = vi.fn();
    window.AudioContext = FakeCtx;
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    if (sinkOriginal) Object.defineProperty(HTMLMediaElement.prototype, 'setSinkId', sinkOriginal);
    else delete HTMLMediaElement.prototype.setSinkId;
    HTMLMediaElement.prototype.play = playOriginal;
    HTMLMediaElement.prototype.pause = pauseOriginal;
    delete window.AudioContext;
    vi.restoreAllMocks();
});

describe('SecaoDispositivosAudio - lista', () => {
    it('mostra os selects com "Padrão do sistema" e os aparelhos (sem o "default" duplicado)', async () => {
        await renderizar();
        expect(screen.getByText(/Microfone e fone/, { selector: 'h3' })).toBeTruthy();
        expect(opcoes(selMic())).toEqual([['', 'Padrão do sistema'], ['realtek', 'Microfone (Realtek)'], ['hx', 'HyperX Cloud']]);
        expect(opcoes(selFone())).toEqual([['', 'Padrão do sistema'], ['caixas', 'Alto-falantes (Realtek)'], ['fone', 'Fone HyperX']]);
        expect(selMic().value).toBe('');
        expect(selFone().value).toBe('');
    });

    it('com nomes liberados não mostra o botão "Mostrar meus aparelhos"', async () => {
        await renderizar();
        expect(screen.queryByRole('button', { name: /Mostrar meus aparelhos/ })).toBeNull();
    });

    it('mostra o aparelho salvo (achado pelo nome se o id mudou)', async () => {
        salvar(CHAVE_MIC, { deviceId: 'velho', label: 'HyperX Cloud' });
        salvar(CHAVE_FONE, { deviceId: 'fone', label: 'Fone HyperX' });
        await renderizar();
        expect(selMic().value).toBe('hx');
        expect(selFone().value).toBe('fone');
    });

    it('aparelho sem nome ganha rótulo numerado', async () => {
        aparelhos = [mic('a', ''), mic('b', 'Mic B'), saida('s', '')];
        await renderizar();
        expect(opcoes(selMic()).map(o => o[1])).toEqual(['Padrão do sistema', 'Microfone 1', 'Mic B']);
        expect(opcoes(selFone()).map(o => o[1])).toEqual(['Padrão do sistema', 'Saída 1']);
    });

    it('escuta devicechange e remove ao desmontar', async () => {
        const { unmount } = await renderizar();
        const h = md.addEventListener.mock.calls.find(c => c[0] === 'devicechange')[1];
        aparelhos = [...aparelhos, mic('usb', 'Mic USB')];
        await act(async () => { await h(); });
        expect(opcoes(selMic()).map(o => o[0])).toContain('usb');
        unmount();
        expect(md.removeEventListener).toHaveBeenCalledWith('devicechange', h);
    });

    it('enumerateDevices falhando: lista vazia, sem quebrar, com o botão de liberar', async () => {
        md.enumerateDevices.mockImplementation(() => Promise.reject(new Error('x')));
        await renderizar();
        expect(opcoes(selMic())).toEqual([['', 'Padrão do sistema']]);
        expect(screen.getByRole('button', { name: /Mostrar meus aparelhos/ })).toBeTruthy();
    });

    it('sem navigator.mediaDevices: renderiza e o botão avisa que não há acesso', async () => {
        Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
        await renderizar();
        fireEvent.click(screen.getByRole('button', { name: /Mostrar meus aparelhos/ }));
        await esvaziar();
        expect(screen.getByRole('status').textContent).toMatch(/não dá acesso ao microfone/);
    });
});

describe('SecaoDispositivosAudio - fora da chamada', () => {
    it('escolher microfone grava no localStorage com o nome', async () => {
        await renderizar();
        fireEvent.change(selMic(), { target: { value: 'hx' } });
        expect(salvo(CHAVE_MIC)).toEqual({ deviceId: 'hx', label: 'HyperX Cloud' });
        expect(selMic().value).toBe('hx');
    });

    it('escolher "Padrão do sistema" apaga a preferência do microfone', async () => {
        salvar(CHAVE_MIC, { deviceId: 'hx', label: 'HyperX Cloud' });
        await renderizar();
        fireEvent.change(selMic(), { target: { value: '' } });
        expect(localStorage.getItem(CHAVE_MIC)).toBeNull();
        expect(selMic().value).toBe('');
    });

    it('escolher fone grava no localStorage com o nome; padrão apaga', async () => {
        await renderizar();
        fireEvent.change(selFone(), { target: { value: 'fone' } });
        expect(salvo(CHAVE_FONE)).toEqual({ deviceId: 'fone', label: 'Fone HyperX' });
        fireEvent.change(selFone(), { target: { value: '' } });
        expect(localStorage.getItem(CHAVE_FONE)).toBeNull();
    });

    it('com VoiceContext mas sem meuStream conta como fora da chamada', async () => {
        const voz = { meuStream: null, trocarMicrofone: vi.fn(), trocarSpeaker: vi.fn(), mics: [], speakers: [] };
        await renderizar(voz);
        fireEvent.change(selMic(), { target: { value: 'hx' } });
        expect(voz.trocarMicrofone).not.toHaveBeenCalled();
        expect(salvo(CHAVE_MIC).deviceId).toBe('hx');
    });
});

describe('SecaoDispositivosAudio - na chamada', () => {
    const vozNaChamada = (extra = {}) => ({
        meuStream: { id: 's' },
        mics: [mic('realtek', 'Microfone (Realtek)'), mic('hx', 'HyperX Cloud'), mic('usb', 'Mic USB')],
        speakers: [saida('caixas', 'Alto-falantes (Realtek)'), saida('fone', 'Fone HyperX')],
        selectedMic: 'realtek',
        selectedSpeaker: 'caixas',
        trocarMicrofone: vi.fn(),
        trocarSpeaker: vi.fn(),
        ...extra,
    });

    it('usa a lista e a seleção da chamada e avisa que vale na hora', async () => {
        await renderizar(vozNaChamada());
        expect(opcoes(selMic()).map(o => o[0])).toEqual(['', 'realtek', 'hx', 'usb']);
        expect(selMic().value).toBe('realtek');
        expect(selFone().value).toBe('caixas');
        expect(screen.getByText(/a troca vale na hora/)).toBeTruthy();
    });

    it('trocar microfone chama voz.trocarMicrofone (que é quem salva)', async () => {
        const voz = vozNaChamada();
        await renderizar(voz);
        fireEvent.change(selMic(), { target: { value: 'usb' } });
        expect(voz.trocarMicrofone).toHaveBeenCalledWith('usb');
        expect(localStorage.getItem(CHAVE_MIC)).toBeNull();
    });

    it('trocar fone chama voz.trocarSpeaker', async () => {
        const voz = vozNaChamada();
        await renderizar(voz);
        fireEvent.change(selFone(), { target: { value: 'fone' } });
        expect(voz.trocarSpeaker).toHaveBeenCalledWith('fone');
        fireEvent.change(selFone(), { target: { value: '' } });
        expect(voz.trocarSpeaker).toHaveBeenLastCalledWith('');
    });

    it("selectedMic 'default' aparece como Padrão do sistema", async () => {
        await renderizar(vozNaChamada({ selectedMic: 'default' }));
        expect(selMic().value).toBe('');
    });

    it('lista da chamada vazia: cai na lista do navegador', async () => {
        await renderizar(vozNaChamada({ mics: [], speakers: [] }));
        expect(opcoes(selMic()).map(o => o[0])).toEqual(['', 'realtek', 'hx']);
    });

    it('sem trocarMicrofone no contexto: grava direto no localStorage', async () => {
        await renderizar(vozNaChamada({ trocarMicrofone: undefined }));
        fireEvent.change(selMic(), { target: { value: 'hx' } });
        expect(salvo(CHAVE_MIC)).toEqual({ deviceId: 'hx', label: 'HyperX Cloud' });
    });
});

describe('SecaoDispositivosAudio - liberar nomes', () => {
    it('sem nomes mostra o botão; liberar abre e para o microfone e relista', async () => {
        aparelhos = [mic('', ''), saida('', '')];
        const trilha = { stop: vi.fn() };
        md.getUserMedia.mockImplementation(() => {
            aparelhos = [mic('hx', 'HyperX Cloud'), saida('fone', 'Fone HyperX')];
            return Promise.resolve({ getTracks: () => [trilha] });
        });
        await renderizar();
        const botao = screen.getByRole('button', { name: /Mostrar meus aparelhos/ });
        fireEvent.click(botao);
        await esvaziar();
        expect(md.getUserMedia).toHaveBeenCalledWith({ audio: true });
        expect(trilha.stop).toHaveBeenCalled();
        expect(opcoes(selMic()).map(o => o[1])).toContain('HyperX Cloud');
        expect(screen.queryByRole('button', { name: /Mostrar meus aparelhos/ })).toBeNull();
    });

    it('permissão negada mostra o aviso do cadeado', async () => {
        aparelhos = [mic('', '')];
        md.getUserMedia.mockImplementation(() => Promise.reject(new Error('NotAllowedError')));
        await renderizar();
        fireEvent.click(screen.getByRole('button', { name: /Mostrar meus aparelhos/ }));
        await esvaziar();
        expect(screen.getByRole('status').textContent).toMatch(/bloqueou o microfone/);
    });

    it('sem getUserMedia avisa que não há acesso', async () => {
        aparelhos = [mic('', '')];
        delete md.getUserMedia;
        await renderizar();
        fireEvent.click(screen.getByRole('button', { name: /Mostrar meus aparelhos/ }));
        await esvaziar();
        expect(screen.getByRole('status').textContent).toMatch(/não dá acesso/);
    });
});

describe('SecaoDispositivosAudio - aparelho salvo desligado', () => {
    it('avisa que o mic salvo não está ligado e "Usar o padrão" apaga', async () => {
        salvar(CHAVE_MIC, { deviceId: 'sumiu', label: 'Mic Sumido' });
        await renderizar();
        const aviso = screen.getByText(/O microfone salvo \(Mic Sumido\) não está ligado/);
        fireEvent.click(within(aviso).getByRole('button', { name: 'Usar o padrão' }));
        expect(localStorage.getItem(CHAVE_MIC)).toBeNull();
        expect(screen.queryByText(/O microfone salvo/)).toBeNull();
    });

    it('avisa que o fone salvo não está ligado e "Usar o padrão" apaga', async () => {
        salvar(CHAVE_FONE, { deviceId: 'sumiu', label: '' });
        await renderizar();
        const aviso = screen.getByText(/O fone salvo \(escolhido antes\) não está ligado/);
        fireEvent.click(within(aviso).getByRole('button', { name: 'Usar o padrão' }));
        expect(localStorage.getItem(CHAVE_FONE)).toBeNull();
    });

    it('sem permissão (lista sem ids/nomes) não avisa', async () => {
        salvar(CHAVE_MIC, { deviceId: 'hx', label: 'HyperX Cloud' });
        salvar(CHAVE_FONE, { deviceId: 'fone', label: 'Fone HyperX' });
        aparelhos = [mic('', ''), mic('default', ''), saida('', '')];
        await renderizar();
        expect(screen.queryByText(/salvo .* não está ligado/)).toBeNull();
    });

    it('lista vazia não avisa', async () => {
        salvar(CHAVE_MIC, { deviceId: 'hx', label: 'HyperX Cloud' });
        aparelhos = [];
        await renderizar();
        expect(screen.queryByText(/O microfone salvo/)).toBeNull();
    });

    it('na chamada: "Usar o padrão" chama trocarMicrofone("")', async () => {
        salvar(CHAVE_MIC, { deviceId: 'sumiu', label: 'Mic Sumido' });
        const voz = { meuStream: {}, mics: [mic('realtek', 'Microfone (Realtek)')], speakers: [], selectedMic: 'realtek', selectedSpeaker: '', trocarMicrofone: vi.fn(), trocarSpeaker: vi.fn() };
        await renderizar(voz);
        fireEvent.click(screen.getByRole('button', { name: 'Usar o padrão' }));
        expect(voz.trocarMicrofone).toHaveBeenCalledWith('');
    });
});

describe('SecaoDispositivosAudio - navegador sem setSinkId', () => {
    it('select de fone desabilitado e dica de usar Chrome/Edge', async () => {
        delete HTMLMediaElement.prototype.setSinkId;
        await renderizar();
        expect(selFone().disabled).toBe(true);
        expect(screen.getByText(/não deixa escolher a saída/)).toBeTruthy();
        expect(selMic().disabled).toBe(false);
    });
    it('com setSinkId o select fica livre e sem a dica', async () => {
        await renderizar();
        expect(selFone().disabled).toBe(false);
        expect(screen.queryByText(/não deixa escolher a saída/)).toBeNull();
    });
});

describe('SecaoDispositivosAudio - testar fone', () => {
    const testar = () => fireEvent.click(screen.getByRole('button', { name: /Testar/ }));

    it('toca o tom pelo fone escolhido e para depois de um tempo', async () => {
        salvar(CHAVE_FONE, { deviceId: 'fone', label: 'Fone HyperX' });
        await renderizar();
        vi.useFakeTimers();
        await act(async () => { testar(); for (let i = 0; i < 5; i++) await Promise.resolve(); });
        expect(HTMLMediaElement.prototype.setSinkId).toHaveBeenCalledWith('fone');
        expect(contextos).toHaveLength(1);
        expect(contextos[0].osc.start).toHaveBeenCalled();
        expect(HTMLMediaElement.prototype.play).toHaveBeenCalled();
        expect(contextos[0].osc.stop).not.toHaveBeenCalled();
        await act(async () => { vi.advanceTimersByTime(800); });
        expect(contextos[0].osc.stop).toHaveBeenCalled();
        expect(contextos[0].close).toHaveBeenCalled();
    });

    it('padrão do sistema: não chama setSinkId', async () => {
        await renderizar();
        await act(async () => { testar(); });
        await esvaziar();
        expect(HTMLMediaElement.prototype.setSinkId).not.toHaveBeenCalled();
        expect(contextos[0].osc.start).toHaveBeenCalled();
    });

    it('testar de novo para o tom anterior', async () => {
        await renderizar();
        await act(async () => { testar(); });
        await esvaziar();
        await act(async () => { testar(); });
        await esvaziar();
        expect(contextos).toHaveLength(2);
        expect(contextos[0].osc.stop).toHaveBeenCalled();
        expect(contextos[1].osc.stop).not.toHaveBeenCalled();
    });

    it('sair da tela no meio para o tom', async () => {
        const { unmount } = await renderizar();
        await act(async () => { testar(); });
        await esvaziar();
        unmount();
        expect(contextos[0].osc.stop).toHaveBeenCalled();
    });

    it('setSinkId falhando avisa e fecha o contexto', async () => {
        salvar(CHAVE_FONE, { deviceId: 'fone', label: 'Fone HyperX' });
        HTMLMediaElement.prototype.setSinkId = vi.fn(() => Promise.reject(new Error('NotFoundError')));
        await renderizar();
        await act(async () => { testar(); });
        await esvaziar();
        expect(screen.getByRole('status').textContent).toMatch(/Não deu para tocar o teste/);
        expect(contextos[0].close).toHaveBeenCalled();
    });

    it('sem AudioContext avisa', async () => {
        delete window.AudioContext;
        delete window.webkitAudioContext;
        await renderizar();
        await act(async () => { testar(); });
        expect(screen.getByRole('status').textContent).toMatch(/não consegue tocar o teste/);
    });
});

describe('ConfiguracoesPanel - mostra a seção de microfone e fone', () => {
    it('a seção aparece dentro das Configurações', async () => {
        const { default: ConfiguracoesPanel } = await import('./ConfiguracoesPanel');
        render(<ConfiguracoesPanel />);
        await esvaziar();
        expect(screen.getByText(/Microfone e fone/, { selector: 'h3' })).toBeTruthy();
        expect(screen.getByLabelText('Microfone da chamada')).toBeTruthy();
        expect(screen.getByLabelText('Fone da chamada')).toBeTruthy();
    });
});
