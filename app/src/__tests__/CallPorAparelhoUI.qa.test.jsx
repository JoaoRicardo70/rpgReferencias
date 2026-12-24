import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('../services/firebase-sync', async (original) => ({ ...(await original()), salvarCenarioCompleto: vi.fn() }));
vi.mock('../components/mapa/MapaSextaFeira', () => ({ MapaOlhoSextaFeira: () => null }));
vi.mock('../components/mapa/useOuvidoSextaFeira', () => ({ useOuvidoSextaFeira: () => {}, default: () => {} }));

import useStore from '../stores/useStore';
import { VoiceContext } from '../hooks/VoiceContext';
import { ChatContext } from '../hooks/ChatContext';
import AudioVozGlobal from '../components/comunicacao/AudioVozGlobal';
import { PainelComunicacao } from '../components/comunicacao/DockComunicacao';
import { salvarCenarioCompleto } from '../services/firebase-sync';
import { idDesteAparelho } from '../services/aparelho';

beforeEach(() => {
    localStorage.clear();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    salvarCenarioCompleto.mockClear();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const voz = {
    voiceStatus: 'Fora da Taverna', mutado: false, surdo: false, mudoForcado: true, surdoForcado: false,
    conexoes: [], selectedSpeaker: '', toggleMute: vi.fn(), toggleDeafen: vi.fn(), mics: [], speakers: []
};
const chat = { chats: [], mensagens: {}, naoLidas: {}, totalNaoLidas: 0 };
const estado = (aparelho) => useStore.setState({
    meuNome: 'Alice', personagens: {},
    cenario: aparelho === null ? { tavernaAtivos: [] } : { tavernaAtivos: ['Alice'], tavernaAparelhos: { Alice: aparelho } }
});
const painel = () => {
    render(<VoiceContext.Provider value={voz}><ChatContext.Provider value={chat}><PainelComunicacao /></ChatContext.Provider></VoiceContext.Provider>);
    fireEvent.click(screen.getByText(/Voz|Party|Call/i, { selector: '[role="tab"], button' }));
};

describe('Sala da Party - call em outro aparelho', () => {
    it('mostra o aviso e "Entrar por aqui", que move a call para este aparelho', () => {
        estado('outro');
        painel();
        expect(screen.getByText(/Na call por outro aparelho/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Entrar por aqui' }));
        const salvo = salvarCenarioCompleto.mock.calls[0][0];
        expect(salvo.tavernaAtivos).toEqual(['Alice']);
        expect(salvo.tavernaAparelhos).toEqual({ Alice: idDesteAparelho() });
    });

    it('neste aparelho: "Sair da call" remove nome e registro', () => {
        estado(idDesteAparelho());
        painel();
        expect(screen.queryByText(/outro aparelho/)).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'Sair da call' }));
        const salvo = salvarCenarioCompleto.mock.calls[0][0];
        expect(salvo.tavernaAtivos).toEqual([]);
        expect(salvo.tavernaAparelhos).toBeUndefined();
    });

    it('fora da call: "Entrar na call"', () => {
        estado(null);
        painel();
        expect(screen.getByRole('button', { name: 'Entrar na call' })).toBeTruthy();
    });
});

describe('AudioVozGlobal - aviso so no aparelho da call', () => {
    it('some no outro aparelho e aparece quando a call vem para ca', () => {
        estado('outro');
        render(<VoiceContext.Provider value={voz}><AudioVozGlobal tavernaAtivos={['Alice']} /></VoiceContext.Provider>);
        expect(document.querySelector('.aviso-voz-sentidos')).toBeNull();
        act(() => { estado(idDesteAparelho()); });
        expect(document.querySelector('.aviso-voz-sentidos')).not.toBeNull();
    });
});
