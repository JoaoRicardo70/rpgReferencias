import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import TokenAnimado3D from './TokenAnimado3D';

const h = vi.hoisted(() => ({ frame: null }));
vi.mock('@react-three/fiber', () => ({ useFrame: (fn) => { h.frame = fn; } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }) => <div data-testid="html">{children}</div> }));

// Os refs apontam para elementos do DOM (não há WebGL): dá a eles o mínimo de um Object3D para o useFrame rodar.
const props3d = ['position', 'scale', 'rotation', 'material', 'geometry'];
const falsos = {
    material: () => ({ opacity: 1 }),
    geometry: () => ({ index: { count: 96 }, setDrawRange() {} }),
};
beforeEach(() => {
    h.frame = null;
    props3d.forEach((p) => Object.defineProperty(HTMLElement.prototype, p, {
        configurable: true,
        get() { if (!this[`_${p}`]) this[`_${p}`] = falsos[p] ? falsos[p]() : { x: 0, y: 0, z: 0, set(a, b, c) { this.x = a; this.y = b; this.z = c; }, setScalar() {} }; return this[`_${p}`]; },
    }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); props3d.forEach(p => delete HTMLElement.prototype[p]); });

const TK = { nome: 'Bruno', x: 2, y: 0, z: 0, cor: '#0f0' };
const el = (tk, p = {}) => <TokenAnimado3D tk={tk} altitude={tk.z || 0} alturas={new Map()} mapSize={20} {...p} />;
const montar = (tk = TK, p = {}) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = render(el(tk, p));
    return { ...r, rerender: (t, q) => r.rerender(el(t, q)) };
};
const quadro = (delta = 0.016, camera = { position: { x: 10, y: 10, z: 10 } }) => act(() => { h.frame({ camera }, delta); });
const efeito = (extra = {}) => ({ id: 'ef1', nome: 'Bruno', destino: [8, 0, 0], impacto: null, quebradas: [], rota: [], ...extra });

describe('TokenAnimado3D - escondido', () => {
    it('não mostra o rótulo (nem o nome, nem altitude)', () => {
        const { container } = montar({ ...TK, z: 9 }, { escondido: true });
        expect(container.querySelector('.token3d-rotulo')).toBeNull();
        expect(container.textContent).not.toContain('Bruno');
        expect(container.textContent).not.toContain('☁️');
    });
    it('sem escondido o rótulo aparece', () => {
        const { container } = montar(TK, { escondido: false });
        expect(container.querySelector('.token3d-rotulo').textContent).toBe('Bruno');
    });
    it('cliques na base e na placa não chamam aoClicar', () => {
        const aoClicar = vi.fn();
        const { container } = montar(TK, { aoClicar, escondido: true });
        fireEvent.click(container.querySelector('planeGeometry').parentElement);
        fireEvent.click(container.querySelector('cylinderGeometry').parentElement);
        expect(aoClicar).not.toHaveBeenCalled();
    });
    it('alternar escondido liga e desliga os cliques e o rótulo', () => {
        const aoClicar = vi.fn();
        const { container, rerender } = montar(TK, { aoClicar, escondido: true });
        rerender(TK, { aoClicar, escondido: false });
        fireEvent.click(container.querySelector('planeGeometry').parentElement);
        expect(aoClicar).toHaveBeenCalledWith('Bruno');
        expect(container.querySelector('.token3d-rotulo')).not.toBeNull();
        rerender(TK, { aoClicar, escondido: true });
        fireEvent.click(container.querySelector('planeGeometry').parentElement);
        expect(aoClicar).toHaveBeenCalledTimes(1);
        expect(container.querySelector('.token3d-rotulo')).toBeNull();
    });
    it('sombra e linha de altura: invisíveis no quadro enquanto escondido; visíveis no ar quando não', () => {
        const filhos = (c) => [...c.children].filter(n => n.tagName === 'MESH'); // [sombra, linha] fora do grupo
        const esc = montar({ ...TK, z: 6 }, { escondido: true });
        quadro();
        const [sombraE, linhaE] = filhos(esc.container);
        expect(sombraE.visible).toBe(false); expect(linhaE.visible).toBe(false);
        cleanup();
        const vis = montar({ ...TK, z: 6 }, { escondido: false });
        quadro();
        const [sombraV, linhaV] = filhos(vis.container);
        expect(sombraV.visible).toBe(true); expect(linhaV.visible).toBe(true);
    });
});

describe('TokenAnimado3D - registro de posições', () => {
    it('escreve a posição desenhada a cada quadro, reaproveitando o mesmo vetor', () => {
        const registro = { current: new Map() };
        montar(TK, { registro });
        quadro();
        const v = registro.current.get('Bruno');
        expect(v).toBeDefined();
        expect(v[0]).toBeCloseTo(2.5); expect(v[2]).toBeCloseTo(0.5);
        quadro();
        expect(registro.current.get('Bruno')).toBe(v); // mesmo objeto
    });
    it('remove a entrada ao desmontar', () => {
        const registro = { current: new Map() };
        const { unmount } = montar(TK, { registro });
        quadro();
        expect(registro.current.has('Bruno')).toBe(true);
        unmount();
        expect(registro.current.has('Bruno')).toBe(false);
    });
    it('remove só a própria entrada', () => {
        const registro = { current: new Map([['Outro', [1, 0, 1]]]) };
        const { unmount } = montar(TK, { registro });
        quadro();
        unmount();
        expect(registro.current.get('Outro')).toEqual([1, 0, 1]);
    });
    it('sem registro (padrão), registro null ou sem Map: não quebra', () => {
        const { unmount } = montar(TK);
        expect(() => quadro()).not.toThrow();
        expect(() => unmount()).not.toThrow();
        cleanup();
        const r2 = montar(TK, { registro: { current: null } });
        expect(() => quadro()).not.toThrow();
        expect(() => r2.unmount()).not.toThrow();
        cleanup();
        const r3 = montar(TK, { registro: { current: {} } });
        expect(() => quadro()).not.toThrow();
        expect(() => r3.unmount()).not.toThrow();
    });
    it('troca de nome: sai com o nome antigo', () => {
        const registro = { current: new Map() };
        const { rerender } = montar(TK, { registro });
        quadro();
        rerender({ ...TK, nome: 'Carla' }, { registro });
        expect(registro.current.has('Bruno')).toBe(false);
    });
});

describe('TokenAnimado3D - arremesso', () => {
    it('voa até o destino: sem erro (cria o TubeGeometry), com rastro desenhado', () => {
        const { container, rerender } = montar(TK, { arremesso: null });
        expect(container.querySelector('tubeGeometry, mesh[geometry]')).toBeNull();
        expect(() => rerender({ ...TK, x: 8 }, { arremesso: efeito() })).not.toThrow();
        expect(container.querySelectorAll('mesh').length).toBeGreaterThanOrEqual(5); // + o rastro
    });
    it('o token termina no destino depois da duração do voo', () => {
        const registro = { current: new Map() };
        const { rerender } = montar(TK, { registro });
        quadro(0.016);
        rerender({ ...TK, x: 8 }, { registro, arremesso: efeito() });
        for (let i = 0; i < 40; i++) quadro(0.1); // > 1,6 s
        const v = registro.current.get('Bruno');
        expect(v[0]).toBeCloseTo(8.5, 5);
        expect(v[2]).toBeCloseTo(0.5, 5);
    });
    it('durante o voo o token está entre origem e destino (não contorna: linha reta)', () => {
        const registro = { current: new Map() };
        const { rerender } = montar(TK, { registro });
        quadro(0.016);
        rerender({ ...TK, x: 8 }, { registro, arremesso: efeito() });
        quadro(0.1);
        const v = registro.current.get('Bruno');
        expect(v[0]).toBeGreaterThan(2.5); expect(v[0]).toBeLessThan(8.5);
        expect(v[2]).toBeCloseTo(0.5);
    });
    it('efeito chega depois da posição: ainda vira arremesso sem lançar', () => {
        const { rerender } = montar(TK);
        quadro();
        expect(() => rerender({ ...TK, x: 8 }, { arremesso: null })).not.toThrow();
        quadro(0.05);
        expect(() => rerender({ ...TK, x: 8 }, { arremesso: efeito() })).not.toThrow();
        expect(() => quadro(0.05)).not.toThrow();
    });
    it('efeito para a mesma posição em que já está (sem voo) não quebra', () => {
        const { rerender } = montar(TK);
        expect(() => rerender(TK, { arremesso: efeito({ destino: [2, 0, 0] }) })).not.toThrow();
        expect(() => quadro()).not.toThrow();
    });
    it('com impacto vizinho faz o tranco e termina na casa final', () => {
        const registro = { current: new Map() };
        const { rerender } = montar(TK, { registro });
        quadro();
        rerender({ ...TK, x: 8 }, { registro, arremesso: efeito({ impacto: [9, 0] }) });
        for (let i = 0; i < 40; i++) quadro(0.1);
        expect(registro.current.get('Bruno')[0]).toBeCloseTo(8.5, 5);
    });
    it('altitude do destino (token voando) e efeito com impacto inválido não quebram', () => {
        const { rerender } = montar(TK);
        expect(() => rerender({ ...TK, x: 8, z: 4 }, { arremesso: efeito({ impacto: ['a'] }) })).not.toThrow();
        for (let i = 0; i < 30; i++) quadro(0.1);
    });
    it('dois arremessos em sequência (ids diferentes) e depois desmontar não lançam', () => {
        const { rerender, unmount } = montar(TK);
        rerender({ ...TK, x: 8 }, { arremesso: efeito() });
        quadro(0.2);
        rerender({ ...TK, x: 3, y: 5 }, { arremesso: efeito({ id: 'ef2', destino: [3, 5, 0] }) });
        quadro(0.2);
        for (let i = 0; i < 40; i++) quadro(0.1);
        expect(() => unmount()).not.toThrow();
    });
    it('mesmo id com nova posição (movimento normal depois) volta a andar normalmente', () => {
        const { rerender } = montar(TK);
        rerender({ ...TK, x: 8 }, { arremesso: efeito() });
        expect(() => rerender({ ...TK, x: 8 }, { arremesso: null })).not.toThrow();
        expect(() => rerender({ ...TK, x: 12, y: 3 }, { arremesso: null })).not.toThrow();
        expect(() => quadro(0.1)).not.toThrow();
    });
    it('placa tomba no meio do voo (rotation.z > 0) e se endireita ao parar', () => {
        const { container, rerender } = montar(TK);
        quadro();
        rerender({ ...TK, x: 20 }, { arremesso: efeito({ destino: [20, 0, 0] }) });
        const placa = container.querySelector('planeGeometry').parentElement.parentElement; // grupo da placa
        let maior = 0;
        for (let i = 0; i < 6; i++) { quadro(0.1); maior = Math.max(maior, placa.rotation.z || 0); }
        expect(maior).toBeGreaterThan(0.1);
        for (let i = 0; i < 30; i++) quadro(0.1);
        expect(Math.abs(placa.rotation.z)).toBeLessThan(0.01);
    });
});
