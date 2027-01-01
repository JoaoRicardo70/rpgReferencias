import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';
import AvisosSexta3D from './AvisosSexta3D.jsx';
import { ESPERA_FOTO_MS } from '../../hooks/useAvisosSexta';
import useStore from '../../stores/useStore';
import { CARENCIA_AVISOS, DURACAO_AVISO, CHAVE_VOZ } from '../../core/avisosSexta';

const ficha = (atual) => ({ vida: { base: 100, atual } });
const ordemCom = (idx) => ({ combateAtivo: true, rodadaAtual: 1, turnoAtualIndex: idx, ordem: [{ nome: 'A' }, { nome: 'B' }, { nome: 'Ana' }] });

const ajustar = (parcial) => { act(() => { useStore.setState(parcial); }); act(() => { vi.advanceTimersByTime(ESPERA_FOTO_MS); }); };

describe('AvisosSexta3D', () => {
    let speak;
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
        localStorage.clear();
        speak = vi.fn();
        window.speechSynthesis = { speak, getVoices: () => [] };
        window.SpeechSynthesisUtterance = function (t) { this.text = t; };
        useStore.setState({ meuNome: 'Ana', minhaFicha: ficha(100), resumoTurnoMapa: { ordem: [], turnoAtualIndex: 0 } });
    });
    afterEach(() => {
        cleanup();
        vi.useRealTimers();
        delete window.speechSynthesis;
        delete window.SpeechSynthesisUtterance;
    });

    it('renderiza o botão de voz e a região status mesmo sem avisos', () => {
        render(<AvisosSexta3D />);
        expect(screen.getByRole('status')).toBeTruthy();
    });

    it('não avisa durante a carência', () => {
        render(<AvisosSexta3D />);
        act(() => { vi.advanceTimersByTime(CARENCIA_AVISOS - 1000); });
        ajustar({ minhaFicha: ficha(10) });
        expect(screen.queryByText(/\d+% de Vida|Vida em \d+%/)).toBeNull();
    });

    it('avisa depois da carência, some sozinho após 6 s', () => {
        render(<AvisosSexta3D />);
        act(() => { vi.advanceTimersByTime(CARENCIA_AVISOS + 100); });
        ajustar({ minhaFicha: ficha(40) });
        expect(screen.getByText(/40%/)).toBeTruthy();
        act(() => { vi.advanceTimersByTime(DURACAO_AVISO - 100); });
        expect(screen.queryByText(/\d+% de Vida|Vida em \d+%/)).not.toBeNull();
        act(() => { vi.advanceTimersByTime(200); });
        expect(screen.queryByText(/\d+% de Vida|Vida em \d+%/)).toBeNull();
    });

    it('botão ✕ dispensa o aviso', () => {
        render(<AvisosSexta3D />);
        act(() => { vi.advanceTimersByTime(CARENCIA_AVISOS + 100); });
        ajustar({ minhaFicha: ficha(40) });
        fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
        expect(screen.queryByText(/\d+% de Vida|Vida em \d+%/)).toBeNull();
    });

    it('"é a sua vez" substitui "você é o próximo"', () => {
        render(<AvisosSexta3D />);
        ajustar({ resumoTurnoMapa: ordemCom(0) });
        act(() => { vi.advanceTimersByTime(CARENCIA_AVISOS + 100); });
        ajustar({ resumoTurnoMapa: ordemCom(1) });
        expect(screen.getByText(/próximo/i)).toBeTruthy();
        ajustar({ resumoTurnoMapa: ordemCom(2) });
        expect(screen.getByText(/sua vez/i)).toBeTruthy();
        expect(screen.queryByText(/próximo/i)).toBeNull();
    });

    it('voz: alterna, persiste e só fala quando ligada', () => {
        render(<AvisosSexta3D />);
        act(() => { vi.advanceTimersByTime(CARENCIA_AVISOS + 100); });
        ajustar({ minhaFicha: ficha(40) });
        expect(speak).not.toHaveBeenCalled();
        const botao = screen.getByText('🔈');
        fireEvent.click(botao);
        expect(localStorage.getItem(CHAVE_VOZ)).toBe('1');
        expect(screen.getByText('🔊')).toBeTruthy();
        ajustar({ minhaFicha: ficha(20) });
        const falado = () => speak.mock.calls.map(c => c[0].text).join(' '); // a voz dela sai frase a frase
        expect(falado()).toMatch(/20%/);
        expect(falado()).not.toMatch(/⚠/);
        const vezes = speak.mock.calls.length;
        fireEvent.click(screen.getByText('🔊'));
        expect(localStorage.getItem(CHAVE_VOZ)).toBe('0');
        ajustar({ minhaFicha: ficha(5) });
        expect(speak).toHaveBeenCalledTimes(vezes);
    });

    it('lê voz ligada do localStorage ao montar', () => {
        localStorage.setItem(CHAVE_VOZ, '1');
        render(<AvisosSexta3D />);
        expect(screen.getByText('🔊')).toBeTruthy();
    });

    it('sem speechSynthesis não quebra com voz ligada', () => {
        localStorage.setItem(CHAVE_VOZ, '1');
        delete window.speechSynthesis;
        render(<AvisosSexta3D />);
        act(() => { vi.advanceTimersByTime(CARENCIA_AVISOS + 100); });
        expect(() => ajustar({ minhaFicha: ficha(40) })).not.toThrow();
        expect(screen.getByText(/40%/)).toBeTruthy();
    });

    it('desmontar limpa timers', () => {
        const { unmount } = render(<AvisosSexta3D />);
        act(() => { vi.advanceTimersByTime(CARENCIA_AVISOS + 100); });
        ajustar({ minhaFicha: ficha(40) });
        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });
});
