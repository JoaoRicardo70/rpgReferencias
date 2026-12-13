import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Desabamento3D from './Desabamento3D';
import { PEDACOS_MAXIMOS_POR_CASA, POEIRA_POR_CASA, DURACAO_DO_TREMOR } from '../../core/desabamento3D';

const h = vi.hoisted(() => ({ frame: null, camera: null }));
vi.mock('@react-three/fiber', () => ({
    useFrame: (fn) => { h.frame = fn; },
    useThree: () => ({ camera: h.camera }),
}));

const novaCamera = () => {
    const position = { x: 10, y: 8, z: -4, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    return { position };
};
const pos = () => [h.camera.position.x, h.camera.position.y, h.camera.position.z];
const ORIGINAL = [10, 8, -4];
const GRANDE = Array.from({ length: 12 }, (_, i) => [i, 1]); // altura suficiente para tremer
const alto = () => ({ altura: 6, forma: 'predio_1', x: 0, y: 0 });
const montar = (efeito, estruturaDe = alto) => render(<Desabamento3D efeito={efeito} estruturaDe={estruturaDe} />);
const argN = (el) => Number(el.getAttribute('args').split(',').pop());
const rodar = (passos, delta = 0.05) => { for (let i = 0; i < passos; i++) h.frame(null, delta); };

beforeEach(() => { h.frame = null; h.camera = novaCamera(); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Desabamento3D - o que é desenhado', () => {
    it('com quebradas: uma instancedMesh de pedaços (caixas) e uma de poeira (esferas), sem cratera', () => {
        const { container } = montar({ id: 'a', quebradas: [[1, 1]] });
        const malhas = container.querySelectorAll('instancedmesh');
        expect(malhas).toHaveLength(2);
        expect(container.querySelector('boxGeometry')).not.toBeNull();
        expect(container.querySelector('sphereGeometry')).not.toBeNull();
        expect(container.querySelectorAll('mesh')).toHaveLength(0);
        expect(container.querySelector('circleGeometry')).toBeNull();
    });
    it('instâncias: pedaços por altura e POEIRA_POR_CASA por casa', () => {
        const { container } = montar({ id: 'a', quebradas: [[1, 1], [2, 2]] }, () => ({ altura: 500, forma: 'predio_0' }));
        const [pedras, poeira] = container.querySelectorAll('instancedmesh');
        expect(argN(pedras)).toBe(2 * PEDACOS_MAXIMOS_POR_CASA);
        expect(argN(poeira)).toBe(2 * POEIRA_POR_CASA);
    });
    it('só cratera (impacto = destino no chão, sem quebradas): uma malha circular e nenhuma instancedMesh', () => {
        const { container } = montar({ id: 'a', quebradas: [], impacto: [4, 5], destino: [4, 5, 0] });
        expect(container.querySelectorAll('instancedmesh')).toHaveLength(0);
        expect(container.querySelectorAll('mesh')).toHaveLength(1);
        const disco = container.querySelector('circleGeometry').parentElement;
        expect(disco.getAttribute('position')).toBe('4.5,0.025,5.5');
    });
    it('quebradas e cratera juntas: tudo', () => {
        const { container } = montar({ id: 'a', quebradas: [[4, 5]], impacto: [4, 5], destino: [4, 5, 0] });
        expect(container.querySelectorAll('instancedmesh')).toHaveLength(2);
        expect(container.querySelectorAll('mesh')).toHaveLength(1);
    });
    it('destino no ar: sem cratera', () => {
        const { container } = montar({ id: 'a', quebradas: [[4, 5]], impacto: [4, 5], destino: [4, 5, 6] });
        expect(container.querySelector('circleGeometry')).toBeNull();
    });
    it('sem nada (efeito vazio): nada é desenhado', () => {
        const { container } = montar({ id: 'a', quebradas: [] });
        expect(container.querySelectorAll('instancedmesh')).toHaveLength(0);
        expect(container.querySelectorAll('mesh')).toHaveLength(0);
    });
    it('efeito e estruturaDe inválidos não quebram', () => {
        [null, undefined, {}, { quebradas: 'x' }, { quebradas: [null, [1]] }].forEach((e) => {
            expect(() => montar(e, undefined).unmount()).not.toThrow();
        });
    });
    it('estruturaDe é chamado por casa quebrada (e não depende do relevo atual)', () => {
        const estruturaDe = vi.fn(alto);
        montar({ id: 'a', quebradas: [[3, 4], [5, 6]] }, estruturaDe);
        expect(estruturaDe).toHaveBeenCalledWith(3, 4);
        expect(estruturaDe).toHaveBeenCalledWith(5, 6);
    });
    it('rodar quadros em elementos DOM (sem matriz de instância) não lança', () => {
        montar({ id: 'a', quebradas: [[1, 1]], impacto: [1, 1], destino: [1, 1, 0] });
        expect(() => rodar(130)).not.toThrow();
    });
});

describe('Desabamento3D - tremor de câmera', () => {
    it('durante o tremor a câmera sai do lugar; ao terminar volta exatamente ao original', () => {
        montar({ id: 'a', quebradas: GRANDE });
        rodar(6);
        const durante = pos();
        expect(durante).not.toEqual(ORIGINAL);
        rodar(Math.ceil(DURACAO_DO_TREMOR / 0.05) + 3);
        pos().forEach((v, i) => expect(v).toBeCloseTo(ORIGINAL[i], 9));
        rodar(100);
        pos().forEach((v, i) => expect(v).toBeCloseTo(ORIGINAL[i], 9));
    });
    it('o deslocamento não acumula: quadro a quadro fica dentro do máximo', () => {
        montar({ id: 'a', quebradas: GRANDE });
        for (let i = 0; i < 40; i++) {
            h.frame(null, 0.02);
            pos().forEach((v, k) => expect(Math.abs(v - ORIGINAL[k])).toBeLessThanOrEqual(0.35 + 1e-9));
        }
    });
    it('ao desmontar no meio do tremor, a câmera volta exatamente para onde estava', () => {
        const { unmount } = montar({ id: 'a', quebradas: GRANDE });
        rodar(5);
        expect(pos()).not.toEqual(ORIGINAL);
        unmount();
        pos().forEach((v, i) => expect(v).toBeCloseTo(ORIGINAL[i], 9));
    });
    it('desmontar sem nunca ter rodado um quadro não mexe na câmera', () => {
        const { unmount } = montar({ id: 'a', quebradas: GRANDE });
        unmount();
        expect(pos()).toEqual(ORIGINAL);
    });
    it('o movimento da câmera por outro controle no meio do tremor é preservado (só o tremor é removido)', () => {
        const { unmount } = montar({ id: 'a', quebradas: GRANDE });
        rodar(4);
        h.camera.position.x += 5; // o usuário arrastou a câmera
        rodar(40);
        expect(h.camera.position.x).toBeCloseTo(ORIGINAL[0] + 5, 9);
        unmount();
        expect(h.camera.position.x).toBeCloseTo(ORIGINAL[0] + 5, 9);
    });
    it('sem força (cratera só): a câmera nunca é tocada', () => {
        montar({ id: 'a', quebradas: [], impacto: [1, 1], destino: [1, 1, 0] });
        rodar(30);
        expect(pos()).toEqual(ORIGINAL);
    });
    it('passos de tempo enormes são limitados (um quadro travado não pula o tremor inteiro)', () => {
        montar({ id: 'a', quebradas: GRANDE });
        h.frame(null, 10); // limitado a 0.1 s
        expect(pos()).not.toEqual(ORIGINAL);
    });
    it('sem câmera disponível não lança', () => {
        h.camera = undefined;
        const { unmount } = montar({ id: 'a', quebradas: GRANDE });
        expect(() => rodar(10)).not.toThrow();
        expect(() => unmount()).not.toThrow();
    });
    it('duas quedas ao mesmo tempo: ao desmontar as duas, a câmera volta ao original', () => {
        const a = montar({ id: 'a', quebradas: GRANDE });
        const quadroA = h.frame;
        const b = montar({ id: 'b', quebradas: GRANDE });
        const quadroB = h.frame;
        for (let i = 0; i < 6; i++) { quadroA(null, 0.05); quadroB(null, 0.05); }
        a.unmount(); b.unmount();
        pos().forEach((v, i) => expect(v).toBeCloseTo(ORIGINAL[i], 9));
    });
});

describe('Desabamento3D - tremor em primeira pessoa', () => {
    it('a câmera reposta do zero a cada quadro fica exatamente na posição + o tremor deste quadro (não desconta o anterior)', async () => {
        const { tremorNoInstante, forcaDoTremor } = await import('../../core/desabamento3D');
        const forca = forcaDoTremor(GRANDE, alto);
        render(<Desabamento3D efeito={{ id: 'fp', quebradas: GRANDE }} estruturaDe={alto} primeiraPessoa />);
        let t = 0;
        for (let i = 0; i < 6; i++) {
            h.camera.position.set(...ORIGINAL); // o controle da primeira pessoa repõe a câmera nos olhos
            h.frame(null, 0.05); t += 0.05;
            const d = tremorNoInstante(forca, t);
            pos().forEach((v, k) => expect(v).toBeCloseTo(ORIGINAL[k] + d[k], 9));
        }
    });
});
