import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import DetalhesCriacao from './DetalhesCriacao';
import { normalizarPoder } from '../../core/sextaFeiraCriacao';

afterEach(() => cleanup());
const poder = (habilidades) => normalizarPoder({ nome: 'Sharingan', categoria: 'ocular', habilidades }).objeto;

describe('DetalhesCriacao: habilidades de dentro', () => {
    it('lista nome, tipo, efeitos e descrição focável', () => {
        const { container } = render(<DetalhesCriacao tipo="poder" objeto={poder([{ nome: 'Genjutsu', dano: { valor: '2d10' }, descricao: 'Ilusão.' }, { nome: 'Cópia Perfeita', tipo: 'reacao' }])} />);
        expect(container.textContent).toContain('2 habilidades de dentro');
        expect(container.textContent).toContain('Genjutsu (Ação)');
        expect(container.textContent).toContain('Dano 2d10');
        expect(container.textContent).toContain('Cópia Perfeita (Reação)');
        expect(container.querySelector('.sexta-criacao-habilidade-desc').getAttribute('tabindex')).toBe('0');
    });
    it('singular, e nada quando não há', () => {
        const a = render(<DetalhesCriacao tipo="poder" objeto={poder([{ nome: 'X' }])} />);
        expect(a.container.textContent).toContain('1 habilidade de dentro');
        cleanup();
        const b = render(<DetalhesCriacao tipo="poder" objeto={poder([])} />);
        expect(b.container.textContent).not.toContain('de dentro');
    });
});
