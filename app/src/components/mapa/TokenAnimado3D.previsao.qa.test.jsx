import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import TokenAnimado3D from './TokenAnimado3D';

const h = vi.hoisted(() => ({ frame: null }));
vi.mock('@react-three/fiber', () => ({ useFrame: (fn) => { h.frame = fn; } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }) => <div data-testid="html">{children}</div> }));

// Sem WebGL: os refs apontam para elementos do DOM com um mínimo de Object3D (mesmo padrão dos outros testes do token).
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
let ultimo;
const montar = (tk = TK, p = {}) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const r = render(el(tk, p));
    ultimo = r.container;
    return { ...r, rerender: (t, q) => r.rerender(el(t, q)) };
};
const quadro = (delta = 0.016) => act(() => { h.frame({ camera: { position: { x: 10, y: 10, z: 10 } } }, delta); });
const quadros = (n, delta = 0.016) => { for (let i = 0; i < n; i++) quadro(delta); };
const pos = () => { const p = ultimo.querySelector('group').position; return [p.x, p.y, p.z]; };
const passo = (extra = {}) => ({ seq: 1, nome: 'Bruno', x: 3, y: 0, alt: 0, ritmo: 0.25, ...extra });

describe('TokenAnimado3D - previsão do teclado', () => {
    it('sem previsão, parado na casa das props', () => {
        montar(TK, { previsao: { current: null } });
        quadros(5);
        expect(pos()[0]).toBeCloseTo(2.5); expect(pos()[2]).toBeCloseTo(0.5);
    });
    it('com a previsão publicada, sai andando no quadro seguinte sem mudar as props', () => {
        const previsao = { current: null };
        montar(TK, { previsao });
        quadro();
        previsao.current = passo();
        quadros(3, 0.05);
        const [x, , z] = pos();
        expect(x).toBeGreaterThan(2.6); expect(x).toBeLessThan(3.5);
        expect(z).toBeCloseTo(0.5);
    });
    it('chega no centro da casa prevista depois do ritmo, em velocidade constante', () => {
        const previsao = { current: null };
        montar(TK, { previsao });
        quadro();
        previsao.current = passo({ x: 4, ritmo: 0.4 });
        quadro(0.1); // começa
        const x0 = pos()[0];
        quadro(0.1);
        const x1 = pos()[0];
        quadro(0.1);
        const x2 = pos()[0];
        expect(x1).toBeGreaterThan(x0);
        expect(x2 - x1).toBeCloseTo(x1 - x0, 1);
        quadros(5, 0.1);
        expect(pos()[0]).toBeCloseTo(4.5);
    });
    it('previsão de outro personagem (nome diferente) é ignorada', () => {
        const previsao = { current: null };
        montar(TK, { previsao });
        quadro();
        previsao.current = passo({ nome: 'Outro' });
        quadros(10, 0.05);
        expect(pos()[0]).toBeCloseTo(2.5);
    });
    it('o eco das props igual à previsão não reinicia a trajetória (chega no tempo e fica)', () => {
        const previsao = { current: null };
        const { rerender } = montar(TK, { previsao });
        quadro();
        previsao.current = passo({ ritmo: 0.4 });
        quadro(0.1);
        quadro(0.1);
        const meio = pos()[0];
        expect(meio).toBeGreaterThan(2.5);
        rerender({ ...TK, x: 3 }, { previsao }); // as regras confirmam
        quadro(0.1);
        expect(pos()[0]).toBeGreaterThan(meio); // continua para frente, sem voltar nem parar
        quadro(0.1);
        expect(pos()[0]).toBeCloseTo(3.25); // 0.3 s dos 0.4 s (o quadro que começa conta 0): sem reiniciar
        quadro(0.1);
        expect(pos()[0]).toBeCloseTo(3.5);
        quadros(5, 0.1);
        expect(pos()[0]).toBeCloseTo(3.5);
    });
    it('eco que chega ANTES do quadro que consome a previsão também é ignorado', () => {
        const previsao = { current: null };
        const { rerender } = montar(TK, { previsao });
        quadro();
        previsao.current = passo({ ritmo: 0.4 });
        rerender({ ...TK, x: 3 }, { previsao });
        quadro(0.1); quadro(0.1);
        expect(pos()[0]).toBeGreaterThan(2.5);
        expect(pos()[0]).toBeLessThan(3.5);
        quadros(5, 0.1);
        expect(pos()[0]).toBeCloseTo(3.5);
    });
    it('passos encadeados: segundo passo sai do fim do primeiro, sem recuar', () => {
        const previsao = { current: null };
        montar(TK, { previsao });
        quadro();
        previsao.current = passo({ x: 3, ritmo: 0.2 });
        quadro(0.1);
        previsao.current = passo({ seq: 2, x: 4, ritmo: 0.2 });
        let anterior = pos()[0];
        for (let i = 0; i < 6; i++) { quadro(0.05); expect(pos()[0]).toBeGreaterThanOrEqual(anterior - 1e-9); anterior = pos()[0]; }
        quadros(5, 0.1);
        expect(pos()[0]).toBeCloseTo(4.5);
    });
    it('previsão não confirmada em 4 s volta para a posição das regras', () => {
        const previsao = { current: null };
        montar(TK, { previsao });
        quadro();
        previsao.current = passo({ x: 5 });
        quadros(5, 0.1);
        expect(pos()[0]).toBeCloseTo(5.5);
        quadros(30, 0.1); // 3 s: ainda dentro do prazo
        expect(pos()[0]).toBeCloseTo(5.5);
        quadros(20, 0.1); // passou de 4 s
        quadros(60, 0.1); // tempo de andar de volta
        expect(pos()[0]).toBeCloseTo(2.5);
        expect(pos()[2]).toBeCloseTo(0.5);
    });
    it('previsão confirmada pelas regras NÃO volta depois de 4 s', () => {
        const previsao = { current: null };
        const { rerender } = montar(TK, { previsao });
        quadro();
        previsao.current = passo();
        quadros(4, 0.1);
        rerender({ ...TK, x: 3 }, { previsao });
        quadros(100, 0.1);
        expect(pos()[0]).toBeCloseTo(3.5);
    });
    it('sendo arremessado: a previsão é ignorada (e não é desenhada depois)', () => {
        const previsao = { current: null };
        const arremesso = { id: 'ef1', nome: 'Bruno', destino: [8, 0, 0], impacto: null, quebradas: [], rota: [] };
        montar(TK, { previsao, arremesso });
        quadro();
        previsao.current = passo();
        quadros(5, 0.05);
        expect(pos()[0]).toBeCloseTo(2.5);
    });
    it('previsão com altitude: sobe junto', () => {
        const previsao = { current: null };
        montar(TK, { previsao });
        quadro();
        previsao.current = passo({ x: 2, alt: 2, ritmo: 0.2 });
        quadros(6, 0.1);
        expect(pos()[1]).toBeGreaterThan(1.9);
    });
    it('sem a prop previsao nada quebra', () => {
        montar(TK);
        expect(() => quadros(3)).not.toThrow();
    });
});
