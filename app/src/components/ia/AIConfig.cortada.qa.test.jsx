import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn(() => 'REF'), onValue: vi.fn(), set: vi.fn(), get: vi.fn(), update: vi.fn(), runTransaction: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('./AIFormContext', () => ({ useAIForm: vi.fn() }));

import { AIConfig } from './AIConfig';
import { useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';

afterEach(() => cleanup());

describe('ficha cortada', () => {
    it('o status mostra o tamanho original e o limite', async () => {
        const ctx = {
            isMestre: true, sextaFeiraConfig: null, sextaFeiraMemoria: {}, dialogos: { confirmar: vi.fn() },
            carregarReferencia: vi.fn().mockResolvedValue(null), removerReferencia: vi.fn(),
            guardarReferencia: vi.fn().mockResolvedValue({ ok: true, cortado: true, tamanhoOriginal: 1234567 }),
        };
        useAIForm.mockImplementation(() => ctx);
        useStore.setState({ isMestre: true, meuNome: 'Mestre', personagens: {} });
        await act(async () => { render(<AIConfig />); });
        fireEvent.change(screen.getByLabelText('Texto da ficha de referência'), { target: { value: 'abc' } });
        await act(async () => { fireEvent.click(screen.getByText('💾 Guardar')); });
        const s = screen.getByRole('status').textContent;
        expect(s).toContain('cortada');
        expect(s).toContain('1.234.567');
        expect(s).toContain('1.000.000');
    });
});
