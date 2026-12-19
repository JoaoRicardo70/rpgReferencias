import React from 'react';
import { render, cleanup, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import AjudaControles3D from './AjudaControles3D';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const esc = (alvo = window, extra = {}) => fireEvent.keyDown(alvo, { code: 'Escape', key: 'Escape', ...extra });

describe('AjudaControles3D', () => {
    it('fechada não renderiza nada', () => {
        const { container } = render(<AjudaControles3D aberta={false} aoFechar={() => {}} temPersonagem />);
        expect(container.innerHTML).toBe('');
    });
    it('aberta mostra região, título, seções e kbd', () => {
        const { container } = render(<AjudaControles3D aberta aoFechar={() => {}} temPersonagem />);
        const reg = screen.getByRole('region', { name: 'Controles do mapa 3D' });
        expect(reg).toBeTruthy();
        expect(screen.getByText(/Andar e voar/)).toBeTruthy();
        const kbds = [...container.querySelectorAll('kbd')].map(k => k.textContent);
        expect(kbds).toEqual(expect.arrayContaining(['W', 'A', 'S', 'D', 'Espaço', 'Shift', 'C', 'R', 'G']));
    });
    it('sem personagem não mostra Andar e voar', () => {
        const { container } = render(<AjudaControles3D aberta aoFechar={() => {}} temPersonagem={false} />);
        expect(screen.queryByText(/Andar e voar/)).toBeNull();
        expect([...container.querySelectorAll('kbd')].map(k => k.textContent)).not.toContain('Seguir');
    });
    it('Entendi chama aoFechar uma vez', () => {
        const f = vi.fn();
        render(<AjudaControles3D aberta aoFechar={f} temPersonagem />);
        fireEvent.click(screen.getByRole('button', { name: 'Entendi' }));
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('Esc chama aoFechar e não faz preventDefault', () => {
        const f = vi.fn();
        render(<AjudaControles3D aberta aoFechar={f} temPersonagem />);
        const ev = new KeyboardEvent('keydown', { code: 'Escape', bubbles: true, cancelable: true });
        window.dispatchEvent(ev);
        expect(f).toHaveBeenCalledTimes(1);
        expect(ev.defaultPrevented).toBe(false);
    });
    it('outras teclas não fecham', () => {
        const f = vi.fn();
        render(<AjudaControles3D aberta aoFechar={f} temPersonagem />);
        fireEvent.keyDown(window, { code: 'KeyW' });
        expect(f).not.toHaveBeenCalled();
    });
    it('Esc ignorado: defaultPrevented, repeat, campos de texto, contentEditable, pointer lock', () => {
        const f = vi.fn();
        render(<div><input data-testid="i" /><textarea data-testid="t" /><select data-testid="s" /><div data-testid="ce" contentEditable="true" /><AjudaControles3D aberta aoFechar={f} temPersonagem /></div>);
        const ev = new KeyboardEvent('keydown', { code: 'Escape', bubbles: true, cancelable: true });
        const antes = (e) => e.preventDefault();
        document.addEventListener('keydown', antes, true);
        document.body.dispatchEvent(ev);
        document.removeEventListener('keydown', antes, true);
        expect(f).not.toHaveBeenCalled();
        esc(window, { repeat: true });
        for (const id of ['i', 't', 's']) esc(screen.getByTestId(id));
        const ce = screen.getByTestId('ce');
        Object.defineProperty(ce, 'isContentEditable', { value: true });
        esc(ce);
        expect(f).not.toHaveBeenCalled();
        Object.defineProperty(document, 'pointerLockElement', { value: document.body, configurable: true });
        try { esc(); expect(f).not.toHaveBeenCalled(); } finally { delete document.pointerLockElement; }
        esc();
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('listener removido ao fechar e ao desmontar', () => {
        const f = vi.fn();
        const { rerender, unmount } = render(<AjudaControles3D aberta aoFechar={f} temPersonagem />);
        rerender(<AjudaControles3D aberta={false} aoFechar={f} temPersonagem />);
        esc(); expect(f).not.toHaveBeenCalled();
        rerender(<AjudaControles3D aberta aoFechar={f} temPersonagem />);
        unmount();
        esc(); expect(f).not.toHaveBeenCalled();
    });
    it('não registra listener quando fechada e remove o que registrou', () => {
        const add = vi.spyOn(window, 'addEventListener'); const rem = vi.spyOn(window, 'removeEventListener');
        const { unmount } = render(<AjudaControles3D aberta aoFechar={() => {}} temPersonagem />);
        const n = add.mock.calls.filter(c => c[0] === 'keydown').length;
        expect(n).toBe(1);
        unmount();
        expect(rem.mock.calls.filter(c => c[0] === 'keydown').length).toBe(1);
    });
});
