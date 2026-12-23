import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react';

vi.mock('../../services/firebase-config', () => ({ db: null, functions: {}, auth: {} }));

import BotaoSextaFeira from './BotaoSextaFeira';
import useStore from '../../stores/useStore';

beforeEach(() => useStore.setState({ sextaRecados: [], sextaGavetaAberta: false }));
afterEach(() => cleanup());

describe('BotaoSextaFeira - contador de recados', () => {
    it('sem recados: rotulo simples e sem contador', () => {
        const { container } = render(<BotaoSextaFeira />);
        expect(screen.getByRole('button', { name: 'Sexta-Feira' })).toBeTruthy();
        expect(container.querySelector('.sexta-gaveta-recados')).toBeNull();
    });
    it('mostra a quantidade, atualiza e some; o clique continua abrindo', () => {
        const { container } = render(<BotaoSextaFeira />);
        act(() => useStore.getState().setSextaRecados([{ id: 'a' }, { id: 'b' }]));
        const b = screen.getByRole('button', { name: 'Sexta-Feira: 2 recado(s) novo(s)' });
        expect(container.querySelector('.sexta-gaveta-recados').textContent).toBe('2');
        fireEvent.click(b);
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        act(() => useStore.getState().setSextaRecados(null));
        expect(container.querySelector('.sexta-gaveta-recados')).toBeNull();
    });
});
