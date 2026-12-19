import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

const frames = [];
vi.mock('@react-three/fiber', () => ({ useFrame: (fn) => { frames.push(fn); } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }) => <div data-testid="html">{children}</div> }));

import Pings3D from './Pings3D';

const NOW = 1_700_000_000_000;
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); frames.length = 0; });

const ping = (id, extra = {}) => ({ id, autor: 'Ana', cenaId: 'default', x: 2, y: 3, z: 0, ts: NOW, ...extra });
const etiquetas = (c) => [...c.querySelectorAll('.ping3d-etiqueta')].map(e => e.textContent);
const montar = (pings, extra = {}) => render(<Pings3D pings={pings} cenaId="default" escala={1.5} corDe={() => '#0ff'} {...extra} />);

describe('Pings3D', () => {
    it('sem pings: nada', () => {
        const { container } = montar(null);
        expect(container.innerHTML).toBe('');
    });
    it('primeira renderização com pings já existentes: nada aparece', () => {
        const { container } = montar({ ana: ping('p1') });
        expect(etiquetas(container)).toEqual([]);
    });
    it('ping novo no rerender mostra a etiqueta e some em 5 s', () => {
        const { container, rerender } = montar({ ana: ping('p1') });
        rerender(<Pings3D pings={{ ana: ping('p1'), bia: ping('p2', { autor: 'Bia' }) }} cenaId="default" escala={1.5} corDe={() => '#0ff'} />);
        expect(etiquetas(container)).toEqual(['📍 Bia: olhem aqui!']);
        expect(container.querySelector('group')).not.toBeNull();
        act(() => { vi.advanceTimersByTime(4900); });
        expect(etiquetas(container)).toEqual(['📍 Bia: olhem aqui!']);
        act(() => { vi.advanceTimersByTime(300); });
        expect(etiquetas(container)).toEqual([]);
    });
    it('ping de outra cena não aparece', () => {
        const { container, rerender } = montar({});
        rerender(<Pings3D pings={{ x: ping('p9', { cenaId: 'outra' }) }} cenaId="default" escala={1.5} corDe={() => '#0ff'} />);
        expect(etiquetas(container)).toEqual([]);
    });
    it('relógio do autor 2 min atrasado/adiantado: aparece mesmo assim', () => {
        const { container, rerender } = montar({});
        rerender(<Pings3D pings={{ a: ping('a', { ts: NOW - 120000 }), b: ping('b', { autor: 'Bia', ts: NOW + 120000 }) }} cenaId="default" escala={1.5} />);
        expect(etiquetas(container).sort()).toEqual(['📍 Ana: olhem aqui!', '📍 Bia: olhem aqui!']);
    });
    it('ping muito velho (>5 min) ao chegar não aparece', () => {
        const { container, rerender } = montar({});
        rerender(<Pings3D pings={{ a: ping('a', { ts: NOW - 400000 }) }} cenaId="default" escala={1.5} />);
        expect(etiquetas(container)).toEqual([]);
    });
    it('usa a cor do jogador na borda e uma cor padrão sem corDe', () => {
        const { container, rerender } = montar({});
        rerender(<Pings3D pings={{ a: ping('a') }} cenaId="default" escala={1.5} corDe={() => '#0ff'} />);
        expect(container.querySelector('.ping3d-etiqueta').style.borderColor).toBeTruthy();
        const { container: c2, rerender: r2 } = montar({});
        r2(<Pings3D pings={{ a: ping('a') }} cenaId="default" escala={1.5} />);
        expect(c2.querySelector('.ping3d-etiqueta').style.borderColor).toBeTruthy();
    });
    it('callbacks de useFrame rodam sem erro (inclusive após o fim)', () => {
        const { container, rerender } = montar({});
        rerender(<Pings3D pings={{ a: ping('a') }} cenaId="default" escala={1.5} />);
        expect(frames.length).toBeGreaterThan(0);
        // os refs são elementos DOM no mock: dá a eles a forma dos objetos do three
        container.querySelectorAll('mesh').forEach(m => { m.scale = { y: 0, set() {} }; m.position = { y: 0 }; m.material = { opacity: 0 }; });
        expect(() => { frames.forEach(f => f({}, 0.016)); vi.advanceTimersByTime(6000); frames.forEach(f => f({}, 0.016)); }).not.toThrow();
        expect(container).toBeTruthy();
    });
    it('desmontar não quebra nem deixa timer pendente', () => {
        const { rerender, unmount } = montar({});
        rerender(<Pings3D pings={{ a: ping('a') }} cenaId="default" escala={1.5} />);
        unmount();
        expect(vi.getTimerCount()).toBe(0);
    });
});
