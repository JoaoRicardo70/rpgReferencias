import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import EfeitosArremesso3D from './EfeitosArremesso3D';
import { ESTILHACOS_POR_CASA } from '../../core/arremesso3D';

const h = vi.hoisted(() => ({ frame: null }));
vi.mock('@react-three/fiber', () => ({ useFrame: (fn) => { h.frame = fn; } }));

beforeEach(() => { h.frame = null; vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const montar = (efeito, props = {}) => render(<EfeitosArremesso3D efeito={efeito} {...props} />);

describe('EfeitosArremesso3D', () => {
    it('com impacto: anel e clarão (2 malhas); sem estilhaços', () => {
        const { container } = montar({ id: 'a', impacto: [6, 0], quebradas: [] });
        expect(container.querySelectorAll('mesh')).toHaveLength(2);
        expect(container.querySelector('ringGeometry')).not.toBeNull();
        expect(container.querySelector('sphereGeometry')).not.toBeNull();
        expect(container.querySelector('instancedmesh')).toBeNull();
    });
    it('sem impacto nem quebradas: nada é desenhado', () => {
        const { container } = montar({ id: 'a', impacto: null, quebradas: [] });
        expect(container.querySelectorAll('mesh')).toHaveLength(0);
        expect(container.querySelector('instancedmesh')).toBeNull();
    });
    it('com quebradas e sem impacto: só instancedMesh', () => {
        const { container } = montar({ id: 'a', impacto: null, quebradas: [[4, 0], [5, 0]] });
        expect(container.querySelectorAll('mesh')).toHaveLength(0);
        expect(container.querySelectorAll('instancedmesh')).toHaveLength(1);
        expect(container.querySelector('boxGeometry')).not.toBeNull();
    });
    it('com impacto e quebradas: tudo', () => {
        const { container } = montar({ id: 'a', impacto: [6, 0], quebradas: [[4, 0]] });
        expect(container.querySelectorAll('mesh')).toHaveLength(2);
        expect(container.querySelectorAll('instancedmesh')).toHaveLength(1);
    });
    it('anel posicionado na casa do impacto, na altura final', () => {
        const { container } = montar({ id: 'a', impacto: [6, 2] }, { alturaFinal: 3 });
        const anel = container.querySelector('ringGeometry').parentElement;
        // [x + .5, altura + .06, z + .5]
        expect(anel.getAttribute('position')).toBe('6.5,3.06,2.5');
    });
    it('efeito null/undefined e campos ausentes não quebram', () => {
        [null, undefined, {}, { id: 'x', impacto: 'zz', quebradas: 'zz' }, { id: 'y', quebradas: [null, [1]] }].forEach((e) => {
            expect(() => montar(e).unmount()).not.toThrow();
        });
    });
    it('alturaFinal inválida não quebra', () => {
        expect(() => montar({ id: 'a', impacto: [1, 1] }, { alturaFinal: NaN })).not.toThrow();
        expect(() => montar({ id: 'b', impacto: [1, 1] }, { alturaFinal: -4 })).not.toThrow();
    });
    it('rerender trocando de efeito atualiza o que é desenhado', () => {
        const { container, rerender } = montar({ id: 'a', impacto: [6, 0], quebradas: [] });
        rerender(<EfeitosArremesso3D efeito={{ id: 'b', impacto: null, quebradas: [[1, 1]] }} />);
        expect(container.querySelectorAll('mesh')).toHaveLength(0);
        expect(container.querySelectorAll('instancedmesh')).toHaveLength(1);
        rerender(<EfeitosArremesso3D efeito={{ id: 'c', impacto: null, quebradas: [] }} />);
        expect(container.querySelectorAll('instancedmesh')).toHaveLength(0);
    });
    it('monta e desmonta sem lançar', () => {
        const { unmount } = montar({ id: 'a', impacto: [6, 0], quebradas: [[4, 0], [5, 1]] });
        expect(() => unmount()).not.toThrow();
    });
    it('o instancedMesh recebe uma instância por estilhaço (7 por casa quebrada)', () => {
        const { container } = montar({ id: 'a', quebradas: [[4, 0], [5, 0], [6, 0]] });
        // args={[undefined, undefined, n]}: serializado pelo React no DOM
        const arg = container.querySelector('instancedmesh').getAttribute('args');
        expect(arg.split(',').pop()).toBe(String(3 * ESTILHACOS_POR_CASA));
    });
    it('o quadro anima onda, clarão e estilhaços até sumirem, sem lançar', () => {
        const { container } = montar({ id: 'a', impacto: [6, 0], quebradas: [[4, 0]] });
        // dá aos elementos o mínimo de um Object3D (os refs são nós do DOM em jsdom)
        const fake = () => ({ visible: true, scale: { setScalar: vi.fn() }, material: { opacity: 1 } });
        const [onda, flash] = container.querySelectorAll('mesh');
        Object.assign(onda, fake()); Object.assign(flash, fake());
        const pedras = container.querySelector('instancedmesh');
        Object.assign(pedras, { material: { opacity: 1 }, setMatrixAt: vi.fn(), instanceMatrix: { needsUpdate: false } });
        expect(() => { for (let i = 0; i < 40; i++) h.frame({}, 0.1); }).not.toThrow();
        expect(onda.visible).toBe(false);
        expect(flash.visible).toBe(false);
        expect(pedras.material.opacity).toBe(0);
        expect(pedras.setMatrixAt).toHaveBeenCalled();
        expect(pedras.instanceMatrix.needsUpdate).toBe(true);
    });
    it('delta gigante (aba parada) é limitado: não pula a animação inteira', () => {
        const { container } = montar({ id: 'a', impacto: [6, 0], quebradas: [] });
        const [onda, flash] = container.querySelectorAll('mesh');
        [onda, flash].forEach(m => Object.assign(m, { visible: true, scale: { setScalar: vi.fn() }, material: { opacity: 1 } }));
        h.frame({}, 100);
        expect(onda.visible).toBe(true); // 0,1 s de 0,8 s
    });
});
