import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../../services/firebase-config', () => ({ db: {}, database: {}, functions: {}, auth: {}, storage: {} }));
vi.mock('firebase/storage', () => ({ ref: vi.fn(), uploadBytes: vi.fn() }));
vi.mock('firebase/functions', () => ({ httpsCallable: vi.fn(() => vi.fn()) }));

import { MapaOlhoSextaFeira } from './VoiceRoom';

afterEach(() => cleanup());
const montar = () => render(<MapaOlhoSextaFeira meuNome="Eu" personagens={{}} minhaFicha={{}} tavernaAtivos={[]} meuStream={null} conexoes={{}} />);

describe('Orbe da sala de voz - teclado', () => {
    it('e botao focavel, fechado, com rotulo para abrir', () => {
        montar();
        const o = screen.getByRole('button', { name: 'Abrir a sala de voz' });
        expect(o.tabIndex).toBe(0);
        expect(o.getAttribute('aria-expanded')).toBe('false');
    });
    it('clique, Enter e Espaco alternam aria-expanded e o rotulo', () => {
        montar();
        fireEvent.click(screen.getByRole('button', { name: 'Abrir a sala de voz' }));
        let o = screen.getByRole('button', { name: 'Recolher a sala de voz' });
        expect(o.getAttribute('aria-expanded')).toBe('true');
        fireEvent.keyDown(o, { key: 'Enter' });
        o = screen.getByRole('button', { name: 'Abrir a sala de voz' });
        expect(o.getAttribute('aria-expanded')).toBe('false');
        fireEvent.keyDown(o, { key: ' ' });
        expect(screen.getByRole('button', { name: 'Recolher a sala de voz' }).getAttribute('aria-expanded')).toBe('true');
    });
    it('outra tecla nao alterna', () => {
        montar();
        fireEvent.keyDown(screen.getByRole('button', { name: 'Abrir a sala de voz' }), { key: 'x' });
        expect(screen.getByRole('button', { name: 'Abrir a sala de voz' }).getAttribute('aria-expanded')).toBe('false');
    });
});
