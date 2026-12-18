import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MovimentoPorTeclado3D from './MovimentoPorTeclado3D';

const h = vi.hoisted(() => ({ three: {}, frame: null, dir: [0, 0, -1] }));
vi.mock('@react-three/fiber', () => ({
    useThree: () => h.three,
    useFrame: (fn) => { h.frame = fn; },
}));

const FOCO = { nome: 'Alice', x: 5, y: 40, z: 0 };
const quadro = (delta = 0.1) => act(() => { h.frame({}, delta); });
const quadros = (n, delta = 0.1) => { for (let i = 0; i < n; i++) quadro(delta); };
const tecla = (tipo, code) => act(() => { window.dispatchEvent(new KeyboardEvent(tipo, { code, bubbles: true, cancelable: true })); });

let aoMover; let previsao;
const montar = (props = {}) => render(
    <MovimentoPorTeclado3D ativo foco={FOCO} alturas={new Map()} mapSize={60} escala={1.5} intervalo={0.25} aoMover={aoMover} previsao={previsao} {...props} />
);

beforeEach(() => {
    aoMover = vi.fn();
    previsao = { current: null };
    h.dir = [0, 0, -1];
    h.three = { camera: { getWorldDirection: (v) => v.set(...h.dir) } };
    h.frame = null;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('MovimentoPorTeclado3D - previsao', () => {
    it('cada passo aceito incrementa seq e publica x, y, alt (z/escala), ritmo e nome', () => {
        montar();
        tecla('keydown', 'KeyW');
        quadro();
        expect(previsao.current).toEqual({ seq: 1, nome: 'Alice', x: 5, y: 39, alt: 0, ritmo: 0.25 });
        quadros(3); // passa o intervalo
        expect(previsao.current.seq).toBe(2);
        expect(previsao.current).toMatchObject({ x: 5, y: 38 });
    });
    it('alt é a altitude em casas (z metros / escala)', () => {
        montar({ foco: { ...FOCO, z: 3 } });
        tecla('keydown', 'KeyW');
        quadro();
        expect(previsao.current.alt).toBeCloseTo(2); // 3 m / 1,5
        tecla('keydown', 'Space');
        quadros(3);
        expect(previsao.current.alt).toBeCloseTo(5 / 1.5); // 5 m / 1,5 (Espaço sobe 2 m)
    });
    it('ritmo é o intervalo da prop (NPC mais lento)', () => {
        montar({ intervalo: 0.5 });
        tecla('keydown', 'KeyW'); quadro();
        expect(previsao.current.ritmo).toBe(0.5);
    });
    it('aoMover devolve false: não publica, não conta seq e o alvo não avança (próximo passo tenta a mesma casa)', () => {
        aoMover = vi.fn(() => false);
        montar();
        tecla('keydown', 'KeyW');
        quadros(8);
        expect(aoMover.mock.calls.length).toBeGreaterThanOrEqual(2);
        expect(previsao.current).toBeNull();
        // sempre a mesma casa alvo: nunca avançou
        aoMover.mock.calls.forEach(c => expect(c).toEqual([5, 39, 0]));
    });
    it('recusa e depois aceita: publica só o aceito, a partir da mesma posição', () => {
        aoMover = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
        montar();
        tecla('keydown', 'KeyW');
        quadro(); // recusado
        expect(previsao.current).toBeNull();
        quadro(0.1); quadro(0.1);
        expect(previsao.current).toBeNull(); // a recusa também espera um intervalo antes de tentar de novo
        quadro(0.1);
        expect(previsao.current).not.toBeNull();
        expect(previsao.current.seq).toBe(1);
        expect(previsao.current.y).toBe(39);
    });
    it('aoMover que devolve undefined conta como aceito', () => {
        aoMover = vi.fn(() => undefined);
        montar();
        tecla('keydown', 'KeyW'); quadro();
        expect(previsao.current.seq).toBe(1);
    });
    it('sem a ref previsao não quebra', () => {
        montar({ previsao: undefined });
        tecla('keydown', 'KeyW');
        expect(() => quadro()).not.toThrow();
        expect(aoMover).toHaveBeenCalledTimes(1);
    });
    it('continua a numeração a partir do seq existente', () => {
        previsao.current = { seq: 7 };
        montar();
        tecla('keydown', 'KeyW'); quadro();
        expect(previsao.current.seq).toBe(8);
    });
    it('sem passo possível (borda do mapa): não publica', () => {
        montar({ foco: { ...FOCO, y: 0 } });
        tecla('keydown', 'KeyW'); quadros(5);
        expect(previsao.current).toBeNull();
        expect(aoMover).not.toHaveBeenCalled();
    });
});

describe('MovimentoPorTeclado3D - cadência', () => {
    it('quadros de 1/60 s, intervalo 0,25 s, W por 3 s: 12 ou 13 passos', () => {
        montar();
        tecla('keydown', 'KeyW');
        quadros(180, 1 / 60);
        expect(aoMover.mock.calls.length).toBeGreaterThanOrEqual(12);
        expect(aoMover.mock.calls.length).toBeLessThanOrEqual(13);
        expect(previsao.current.seq).toBe(aoMover.mock.calls.length);
    });
    it('sem deriva acumulada: 6 s dá 24 ou 25 passos', () => {
        montar({ mapSize: 60, foco: { ...FOCO, y: 55 } });
        tecla('keydown', 'KeyW');
        quadros(360, 1 / 60);
        expect(aoMover.mock.calls.length).toBeGreaterThanOrEqual(24);
        expect(aoMover.mock.calls.length).toBeLessThanOrEqual(25);
    });
    it('quadros irregulares (jitter) mantêm a média do compasso', () => {
        montar({ foco: { ...FOCO, y: 55 } });
        tecla('keydown', 'KeyW');
        let t = 0; let i = 0;
        while (t < 6) { const d = i++ % 3 === 0 ? 0.03 : 0.012; quadro(d); t += d; }
        expect(aoMover.mock.calls.length).toBeGreaterThanOrEqual(23);
        expect(aoMover.mock.calls.length).toBeLessThanOrEqual(25);
    });
    it('soltar a tecla para os passos', () => {
        montar();
        tecla('keydown', 'KeyW');
        quadros(30, 1 / 60);
        const n = aoMover.mock.calls.length;
        tecla('keyup', 'KeyW');
        quadros(60, 1 / 60);
        expect(aoMover.mock.calls.length).toBe(n);
    });
    it('eco das props (foco acompanha o passo) não ressincroniza nem repete casa', () => {
        const { rerender } = montar();
        tecla('keydown', 'KeyW');
        quadro();
        rerender(<MovimentoPorTeclado3D ativo foco={{ ...FOCO, y: 39 }} alturas={new Map()} mapSize={60} escala={1.5} intervalo={0.25} aoMover={aoMover} previsao={previsao} />);
        quadros(4);
        expect(aoMover.mock.calls.map(c => c[1])).toEqual([39, 38]);
    });
    it('movimento de fora (props mudam para casa desconhecida) ressincroniza', () => {
        const { rerender } = montar();
        tecla('keydown', 'KeyW');
        quadro();
        rerender(<MovimentoPorTeclado3D ativo foco={{ ...FOCO, x: 20, y: 20 }} alturas={new Map()} mapSize={60} escala={1.5} intervalo={0.25} aoMover={aoMover} previsao={previsao} />);
        quadros(4);
        expect(aoMover.mock.calls.at(-1)).toEqual([20, 19, 0]);
    });
});
