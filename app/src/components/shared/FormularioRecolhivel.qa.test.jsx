import React from 'react';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import FormularioRecolhivel from './FormularioRecolhivel';

const Filho = () => <input data-testid="campo" />;
let scroll;
beforeEach(() => { scroll = vi.fn(); Element.prototype.scrollIntoView = scroll; });
afterEach(() => { cleanup(); delete Element.prototype.scrollIntoView; });

const raiz = (c) => c.querySelector('.formulario-recolhivel');

describe('FormularioRecolhivel', () => {
    it('começa recolhido, com a barra "➕ rótulo" e aria-expanded=false', () => {
        const { container } = render(<FormularioRecolhivel rotulo="Criar poder"><Filho /></FormularioRecolhivel>);
        expect(raiz(container).classList.contains('aberto')).toBe(false);
        const btn = screen.getByRole('button');
        expect(btn.textContent).toContain('➕');
        expect(btn.textContent).toContain('Criar poder');
        expect(btn.getAttribute('aria-expanded')).toBe('false');
    });
    it('clicar abre e clicar de novo recolhe', () => {
        const { container } = render(<FormularioRecolhivel rotulo="Criar poder"><Filho /></FormularioRecolhivel>);
        fireEvent.click(screen.getByRole('button'));
        expect(raiz(container).classList.contains('aberto')).toBe(true);
        expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('true');
        expect(screen.getByRole('button').textContent).toContain('Recolher: Criar poder');
        fireEvent.click(screen.getByRole('button'));
        expect(raiz(container).classList.contains('aberto')).toBe(false);
    });
    it('o conteúdo fica montado (e mantém o rascunho) mesmo recolhido', () => {
        const { container } = render(<FormularioRecolhivel rotulo="x"><Filho /></FormularioRecolhivel>);
        const campo = screen.getByTestId('campo');
        expect(campo).toBeTruthy();
        fireEvent.change(campo, { target: { value: 'rascunho' } });
        fireEvent.click(screen.getByRole('button'));
        fireEvent.click(screen.getByRole('button'));
        expect(raiz(container).classList.contains('aberto')).toBe(false);
        expect(screen.getByTestId('campo')).toBe(campo);
        expect(campo.value).toBe('rascunho');
    });
    it('forcarAberto: aberto e sem barra', () => {
        const { container } = render(<FormularioRecolhivel rotulo="x" forcarAberto><Filho /></FormularioRecolhivel>);
        expect(raiz(container).classList.contains('aberto')).toBe(true);
        expect(screen.queryByRole('button')).toBeNull();
    });
    it('editando: aberto e sem barra', () => {
        const { container } = render(<FormularioRecolhivel rotulo="x" editando><Filho /></FormularioRecolhivel>);
        expect(raiz(container).classList.contains('aberto')).toBe(true);
        expect(screen.queryByRole('button')).toBeNull();
    });
    it('voltar de forçado para livre devolve a barra e recolhe se não foi aberto à mão', () => {
        const { container, rerender } = render(<FormularioRecolhivel rotulo="x" forcarAberto><Filho /></FormularioRecolhivel>);
        rerender(<FormularioRecolhivel rotulo="x"><Filho /></FormularioRecolhivel>);
        expect(screen.getByRole('button')).toBeTruthy();
        expect(raiz(container).classList.contains('aberto')).toBe(false);
    });
    it('scrollIntoView só quando editando vira true', () => {
        const { rerender } = render(<FormularioRecolhivel rotulo="x"><Filho /></FormularioRecolhivel>);
        expect(scroll).not.toHaveBeenCalled();
        rerender(<FormularioRecolhivel rotulo="x" editando><Filho /></FormularioRecolhivel>);
        expect(scroll).toHaveBeenCalledTimes(1);
        expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
        rerender(<FormularioRecolhivel rotulo="x" editando><Filho /></FormularioRecolhivel>);
        expect(scroll).toHaveBeenCalledTimes(1);
    });
    it('não rola ao montar sem editando nem quando só forcarAberto', () => {
        render(<FormularioRecolhivel rotulo="x" forcarAberto><Filho /></FormularioRecolhivel>);
        expect(scroll).not.toHaveBeenCalled();
    });
    it('não quebra se scrollIntoView não existe (jsdom)', () => {
        delete Element.prototype.scrollIntoView;
        expect(() => render(<FormularioRecolhivel rotulo="x" editando><Filho /></FormularioRecolhivel>)).not.toThrow();
    });
});
