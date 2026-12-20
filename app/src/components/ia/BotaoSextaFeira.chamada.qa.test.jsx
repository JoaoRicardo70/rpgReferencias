import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));

import BotaoSextaFeira from './BotaoSextaFeira';
import useStore from '../../stores/useStore';
import { ligarChamada, registrarConversa, reiniciarChamadaParaTeste, lerChamada } from '../../services/chamadaSexta';

class FakeReco { constructor() { this.start = vi.fn(); this.stop = vi.fn(); this.abort = vi.fn(); } }
const conversa = () => ({ mensagem: '', carregando: false, nomeArquivo: '', iaConfigurada: true, setMensagem: vi.fn(), enviarMensagem: vi.fn(async () => true), dialogos: { avisar: vi.fn() } });

beforeEach(() => {
    window.SpeechRecognition = FakeReco;
    localStorage.clear();
    useStore.setState({ sextaGavetaAberta: false });
});
afterEach(() => {
    act(() => { reiniciarChamadaParaTeste(); });
    cleanup(); vi.restoreAllMocks();
    delete window.SpeechRecognition;
});

const pilula = () => document.querySelector('.sexta-chamada-flutuante');

describe('BotaoSextaFeira - indicador de chamada', () => {
    it('sem chamada: so o botao da gaveta, sem pilula', () => {
        render(<BotaoSextaFeira />);
        expect(pilula()).toBeNull();
        expect(screen.queryByLabelText('Desligar a chamada com a Sexta-Feira')).toBeNull();
        expect(screen.getByRole('button', { name: 'Sexta-Feira' }).className).not.toContain('em-chamada');
    });
    it('em chamada com a gaveta fechada: mostra a pilula com o status e marca o botao', () => {
        act(() => { registrarConversa(() => conversa()); });
        render(<BotaoSextaFeira />);
        act(() => { ligarChamada(); });
        expect(pilula()).not.toBeNull();
        expect(pilula().textContent).toMatch(/Pode falar/);
        expect(screen.getByRole('button', { name: 'Sexta-Feira' }).className).toContain('em-chamada');
        expect(screen.getByLabelText('Desligar a chamada com a Sexta-Feira')).toBeTruthy();
    });
    it('gaveta aberta: a pilula some, a chamada segue', () => {
        act(() => { registrarConversa(() => conversa()); });
        render(<BotaoSextaFeira />);
        act(() => { ligarChamada(); });
        act(() => { useStore.getState().setSextaGavetaAberta(true); });
        expect(pilula()).toBeNull();
        expect(lerChamada().emChamada).toBe(true);
        act(() => { useStore.getState().setSextaGavetaAberta(false); });
        expect(pilula()).not.toBeNull();
    });
    it('sem chat registrado: pede "toque para continuar"', () => {
        render(<BotaoSextaFeira />);
        act(() => { ligarChamada(); });
        expect(pilula().textContent).toMatch(/toque para continuar/);
    });
    it('tocar na pilula abre a gaveta', () => {
        act(() => { registrarConversa(() => conversa()); });
        render(<BotaoSextaFeira />);
        act(() => { ligarChamada(); });
        fireEvent.click(screen.getByTitle('Abrir a conversa com a Sexta-Feira'));
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        expect(pilula()).toBeNull();
    });
    it('desligar pela pilula encerra a chamada e a pilula some', () => {
        act(() => { registrarConversa(() => conversa()); });
        render(<BotaoSextaFeira />);
        act(() => { ligarChamada(); });
        fireEvent.click(screen.getByLabelText('Desligar a chamada com a Sexta-Feira'));
        expect(lerChamada().emChamada).toBe(false);
        expect(pilula()).toBeNull();
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
    });
    it('classe falando acompanha o estado', () => {
        act(() => { registrarConversa(() => conversa()); });
        render(<BotaoSextaFeira />);
        act(() => { ligarChamada(); });
        expect(pilula().className).not.toContain('falando');
    });
    it('botao da gaveta alterna abrir/fechar', () => {
        render(<BotaoSextaFeira />);
        const b = screen.getByRole('button', { name: 'Sexta-Feira' });
        fireEvent.click(b);
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        expect(b.getAttribute('aria-expanded')).toBe('true');
    });
});
