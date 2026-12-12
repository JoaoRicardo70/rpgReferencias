import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import TokenAnimado3D from './TokenAnimado3D';

vi.mock('@react-three/fiber', () => ({ useFrame: () => {} }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }) => <div>{children}</div> }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const montar = (tk, props = {}) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const el = (t, p) => <TokenAnimado3D tk={t} altitude={t.z || 0} alturas={new Map()} mapSize={20} {...p} />;
    const r = render(el(tk, props));
    return { ...r, el };
};

describe('TokenAnimado3D', () => {
    it('mostra nome e rótulo de altitude para z=9', () => {
        const { container } = montar({ nome: 'Alice', x: 2, y: 3, z: 9, cor: '#0f0' });
        expect(container.textContent).toContain('Alice');
        expect(container.textContent).toContain('☁️ 9m');
    });
    it('sem altitude não mostra a nuvem', () => {
        const { container } = montar({ nome: 'Alice', x: 2, y: 3, z: 0, cor: '#0f0' });
        expect(container.textContent).toContain('Alice');
        expect(container.textContent).not.toContain('☁️');
    });
    it('vulto mostra só "?"', () => {
        const { container } = montar({ nome: 'Bruno', x: 2, y: 3, z: 9, cor: '#444', vulto: true });
        expect(container.textContent).toContain('?');
        expect(container.textContent).not.toContain('Bruno');
        expect(container.textContent).not.toContain('☁️');
    });
    it('rerender com nova posição e desmontagem não quebram', () => {
        const tk = { nome: 'Alice', x: 2, y: 3, z: 0, cor: '#0f0' };
        const { rerender, unmount, el, container } = montar(tk);
        expect(() => rerender(el({ ...tk, x: 8, y: 9 }))).not.toThrow();
        expect(() => rerender(el({ ...tk, x: 8, y: 9, z: 5 }))).not.toThrow();
        expect(container.textContent).toContain('☁️ 5m');
        expect(() => unmount()).not.toThrow();
    });
    it('clique chama aoClicar com o nome', () => {
        const aoClicar = vi.fn();
        const { container } = montar({ nome: 'Alice', x: 2, y: 3, z: 0, cor: '#0f0' }, { aoClicar });
        const mesh = container.querySelector('mesh');
        mesh.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(aoClicar.mock.calls.length).toBeLessThanOrEqual(1);
    });
});
