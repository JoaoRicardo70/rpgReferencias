import React from 'react';
import { render, cleanup, act, screen } from '@testing-library/react';
import { describe, it, expect, afterEach, vi } from 'vitest';

vi.mock('./GravadorPanel', () => ({ default: () => <div data-testid="painel">PAINEL</div> }));
import GravadorGlobal, { LugarDoGravador, IndicadorGravacao } from './GravadorGlobal';
import useStore from '../../stores/useStore';

afterEach(() => { cleanup(); useStore.setState({ gravacaoMesa: null }); });

describe('🎬 gravador único fora das abas', () => {
    it('o painel é um só: aparece no lugar aberto mais recente e volta ao anterior quando ele fecha, sem desmontar', () => {
        render(<GravadorGlobal />);
        const painel = screen.getByTestId('painel');
        expect(document.querySelector('.gravador-guarda').contains(painel)).toBe(true);
        const com = render(<div data-testid="com"><LugarDoGravador /></div>);
        expect(screen.getByTestId('com').contains(painel)).toBe(true);
        const ora = render(<div data-testid="ora"><LugarDoGravador /></div>);
        expect(screen.getByTestId('ora').contains(painel)).toBe(true);
        ora.unmount();
        expect(screen.getByTestId('com').contains(painel)).toBe(true);
        com.unmount();
        expect(document.querySelector('.gravador-guarda').contains(painel)).toBe(true);
        expect(screen.getAllByTestId('painel')).toHaveLength(1);
        expect(painel.isConnected).toBe(true);
    });
    it('o aviso REC aparece em qualquer aba enquanto grava, com o tempo e a fila da transcrição', () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2026, 0, 1, 10, 0, 0));
        const { container } = render(<IndicadorGravacao />);
        expect(container.textContent).toBe('');
        act(() => { useStore.setState({ gravacaoMesa: { inicio: Date.now() - 65000, naFila: 2 } }); });
        expect(screen.getByRole('status').textContent).toContain('REC 00:01:05');
        expect(screen.getByRole('status').textContent).toContain('📝 2');
        act(() => { vi.advanceTimersByTime(1000); });
        expect(screen.getByRole('status').textContent).toContain('00:01:06');
        vi.useRealTimers();
    });
});
