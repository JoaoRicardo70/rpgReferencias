import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('@react-three/fiber', () => ({ useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }) => <div data-testid="html">{children}</div>, Line: () => null }));

import Zonas3D from './Zonas3D';
import { zonasParaO3D, destacarZona, EVENTO_DESTAQUE_DA_ZONA } from '../../core/zonas3D';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const zonas = zonasParaO3D([
    { id: 'a', nome: 'Névoa', x: 5, y: 5, z: 0, raio: 2, rgb: '0,255,0', duracao: 3 },
    { id: 'b', nome: 'Fogo', x: 15, y: 15, z: 3, raio: 1, rgb: '255,0,0', duracao: 1 },
], { cenaId: null });
const etiquetas = (c) => [...c.querySelectorAll('.zona3d-etiqueta')];

describe('Zonas3D', () => {
    it('não renderiza nada sem zonas', () => {
        for (const z of [undefined, null, []]) {
            const { container, unmount } = render(<Zonas3D zonas={z} />);
            expect(container.innerHTML).toBe('');
            unmount();
        }
    });
    it('uma etiqueta por zona com o texto', () => {
        const { container } = render(<Zonas3D zonas={zonas} />);
        const t = etiquetas(container).map(e => e.textContent);
        expect(t).toHaveLength(2);
        expect(t[0]).toContain('Névoa · raio 2 · 3 turnos');
        expect(t[1]).toContain('Fogo · raio 1 · 1 turno');
        expect(etiquetas(container)[0].style.borderColor).not.toBe('');
    });
    it('evento de destaque marca só a etiqueta da zona; null tira', () => {
        const { container } = render(<Zonas3D zonas={zonas} />);
        act(() => destacarZona('b'));
        expect(etiquetas(container).map(e => e.classList.contains('destaque'))).toEqual([false, true]);
        act(() => destacarZona('a'));
        expect(etiquetas(container).map(e => e.classList.contains('destaque'))).toEqual([true, false]);
        act(() => destacarZona(null));
        expect(etiquetas(container).some(e => e.classList.contains('destaque'))).toBe(false);
    });
    it('id desconhecido não destaca nada', () => {
        const { container } = render(<Zonas3D zonas={zonas} />);
        act(() => destacarZona('zzz'));
        expect(etiquetas(container).some(e => e.classList.contains('destaque'))).toBe(false);
    });
    it('remove o listener ao desmontar', () => {
        const add = vi.spyOn(window, 'addEventListener'); const rem = vi.spyOn(window, 'removeEventListener');
        const { unmount } = render(<Zonas3D zonas={zonas} />);
        const fn = add.mock.calls.find(c => c[0] === EVENTO_DESTAQUE_DA_ZONA)[1];
        unmount();
        expect(rem).toHaveBeenCalledWith(EVENTO_DESTAQUE_DA_ZONA, fn);
    });
});
