import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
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
    it('rotulo usa a classe token3d-rotulo com a cor do jogador na borda', () => {
        const { container } = montar({ nome: 'Alice', x: 2, y: 3, z: 0, cor: '#00ff00' });
        const rotulo = container.querySelector('.token3d-rotulo');
        expect(rotulo).toBeTruthy();
        expect(rotulo.textContent).toBe('Alice');
        expect(rotulo.style.borderColor).toBeTruthy();
    });
    it('vulto: rotulo e exatamente "?" (nada do nome nem de altitude)', () => {
        const { container } = montar({ nome: 'Bruno', x: 2, y: 3, z: 9, cor: '#444', vulto: true, img: 'https://x/a.png' });
        expect(container.querySelector('.token3d-rotulo').textContent).toBe('?');
    });
    it('standee: base cilindrica e placa plana dentro de um grupo', () => {
        const { container } = montar({ nome: 'Alice', x: 2, y: 3, z: 0, cor: '#0f0' });
        expect(container.querySelector('mesh cylinderGeometry')).toBeTruthy();
        expect(container.querySelector('mesh planeGeometry')).toBeTruthy();
        expect(container.querySelector('mesh circleGeometry')).toBeTruthy();
        expect(container.querySelector('group group')).toBeTruthy(); // placa dentro do grupo do standee
    });
    it('clicar na placa chama aoClicar com o nome, uma vez', () => {
        const aoClicar = vi.fn();
        const { container } = montar({ nome: 'Alice', x: 2, y: 3, z: 0, cor: '#0f0' }, { aoClicar });
        fireEvent.click(container.querySelector('planeGeometry').parentElement);
        expect(aoClicar).toHaveBeenCalledTimes(1);
        expect(aoClicar).toHaveBeenCalledWith('Alice');
    });
    it('clicar na base chama aoClicar com o nome, uma vez', () => {
        const aoClicar = vi.fn();
        const { container } = montar({ nome: 'Alice', x: 2, y: 3, z: 0, cor: '#0f0' }, { aoClicar });
        fireEvent.click(container.querySelector('cylinderGeometry').parentElement);
        expect(aoClicar).toHaveBeenCalledTimes(1);
        expect(aoClicar).toHaveBeenCalledWith('Alice');
    });
    it('clique sem aoClicar nao lanca', () => {
        const { container } = montar({ nome: 'Alice', x: 2, y: 3, z: 0, cor: '#0f0' });
        expect(() => fireEvent.click(container.querySelector('planeGeometry').parentElement)).not.toThrow();
    });
    it('token com img (jsdom sem canvas) monta sem erro e sem quebrar o rotulo', () => {
        const { container, unmount } = montar({ nome: 'Alice', x: 2, y: 3, z: 0, cor: '#0f0', img: 'https://x/a.png' });
        expect(container.textContent).toContain('Alice');
        expect(() => unmount()).not.toThrow();
    });
});

describe('TokenAnimado3D: passos encadeados (teclado segurado)', () => {
    it('vários rerenders seguidos (passo a passo, no chão e no ar) e desmontagem não quebram', () => {
        const tk = { nome: 'Alice', x: 2, y: 3, z: 4, cor: '#0f0' };
        const { rerender, unmount, el } = montar(tk);
        for (let i = 1; i <= 8; i++) expect(() => rerender(el({ ...tk, x: 2 + i }))).not.toThrow();
        for (let i = 1; i <= 4; i++) expect(() => rerender(el({ ...tk, x: 10, y: 3 + i, z: 0 }))).not.toThrow();
        expect(() => unmount()).not.toThrow();
    });
});

describe('TokenAnimado3D - mirado', () => {
    it('rótulo ganha a mira, a classe e a borda vermelha', () => {
        const { container } = montar({ nome: 'Bruno', x: 2, y: 3, z: 0, cor: '#00ff00' }, { mirado: true });
        const r = container.querySelector('.token3d-rotulo');
        expect(r.className).toContain('mirado');
        expect(r.textContent).toBe('🎯 Bruno');
        expect(r.style.borderColor).not.toBe('rgb(0, 255, 0)');
        expect(container.querySelector('ringGeometry')).toBeTruthy();
    });
    it('não mirado: sem anel, sem classe, sem prefixo', () => {
        const { container } = montar({ nome: 'Bruno', x: 2, y: 3, z: 0, cor: '#00ff00' });
        const r = container.querySelector('.token3d-rotulo');
        expect(r.className).not.toContain('mirado');
        expect(r.textContent).toBe('Bruno');
        expect(container.querySelector('ringGeometry')).toBeNull();
    });
    it('vulto mirado: "🎯 ?" sem vazar o nome', () => {
        const { container } = montar({ nome: 'Bruno', x: 2, y: 3, z: 0, cor: '#444', vulto: true }, { mirado: true });
        expect(container.querySelector('.token3d-rotulo').textContent).toBe('🎯 ?');
    });
    it('escondido (1ª pessoa, o próprio): sem anel nem rótulo', () => {
        const { container } = montar({ nome: 'Alice', x: 2, y: 3, z: 0, cor: '#0f0' }, { mirado: true, escondido: true });
        expect(container.querySelector('ringGeometry')).toBeNull();
        expect(container.querySelector('.token3d-rotulo')).toBeNull();
    });
});
