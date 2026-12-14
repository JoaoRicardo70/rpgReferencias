import React from 'react';
import { render, cleanup, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../../stores/useStore', () => ({
    default: (sel) => sel({ cenario: {} }),
    sanitizarNome: (n) => String(n || ''),
}));

import ArvoreHabilidades from './ArvoreHabilidades';

afterEach(cleanup);

describe('ArvoreHabilidades com habilidades do poder', () => {
    it('mostra a Habilidade propria como filha ao abrir', () => {
        const ficha = { poderes: [{ id: 1, nome: 'Mae', categoria: 'habilidade', habilidades: [{ id: 1, nome: 'Sub', tipo: 'acao' }] }] };
        render(<ArvoreHabilidades ficha={ficha} />);
        expect(screen.queryByText('Sub')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Árvore/ }));
        expect(screen.getByText('Mae')).toBeTruthy();
        expect(screen.getByText('Sub')).toBeTruthy();
        expect(screen.getByText(/Habilidade do Poder/)).toBeTruthy();
    });
    it('habilidade sem nome e filtrada (nao aparece)', () => {
        const ficha = { poderes: [{ id: 1, nome: 'Mae', categoria: 'habilidade', habilidades: [{ id: 3, tipo: 'acao' }] }] };
        render(<ArvoreHabilidades ficha={ficha} />);
        fireEvent.click(screen.getByRole('button', { name: /Árvore/ }));
        expect(screen.queryByText('Sem nome')).toBeNull();
    });
    it('poder sem habilidades nem ligacoes mostra a dica vazia', () => {
        render(<ArvoreHabilidades ficha={{ poderes: [{ id: 1, nome: 'Mae', categoria: 'habilidade' }] }} />);
        fireEvent.click(screen.getByRole('button', { name: /Árvore/ }));
        expect(screen.getByText(/Nenhuma Habilidade ou Técnica nasce/)).toBeTruthy();
    });
    it('habilidade tambem aparece sob poder filho de outro', () => {
        const ficha = { poderes: [
            { id: 1, nome: 'Mae', categoria: 'habilidade' },
            { id: 2, nome: 'Filha', categoria: 'habilidade', nasceDe: { tipo: 'poder', id: 1 }, habilidades: [{ id: 1, nome: 'Sub', tipo: 'acao' }] },
        ] };
        render(<ArvoreHabilidades ficha={ficha} />);
        fireEvent.click(screen.getByRole('button', { name: /Árvore/ }));
        expect(screen.getByText('Sub')).toBeTruthy();
        expect(screen.getByText('Filha')).toBeTruthy();
    });
});
