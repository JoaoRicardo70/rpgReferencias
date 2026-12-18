import { FORMAS_RELEVO } from '../../core/relevo3D';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import Relevo3D from './Relevo3D';
import { relevoDaCena } from '../../core/relevo3D';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const montar = (props) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    return render(<Relevo3D {...props} />);
};

describe('Relevo3D', () => {
    it('renderiza com lista vazia', () => {
        const { container } = montar({ blocos: [] });
        expect(container.querySelectorAll('instancedmesh')).toHaveLength(0);
    });
    it.each([[null], [undefined]])('renderiza com blocos %s', (b) => {
        expect(() => montar({ blocos: b })).not.toThrow();
    });
    it('um instancedMesh por parte de cada forma presente', () => {
        const blocos = relevoDaCena({ obstaculos: { '1_1': { t: 'duro', h: 6 }, '2_2': { t: 'duro', h: 6 }, '3_3': { t: 'leve', h: 6 }, '4_4': { t: 'escombros' } } }, 30);
        const { container } = montar({ blocos });
        expect(container.querySelectorAll('instancedmesh')).toHaveLength(3); // manual_duro (1) + manual_leve (1) + escombros (1)
    });
    it('forma com várias partes gera uma instancedMesh por parte', () => {
        const { container } = montar({ blocos: [{ x: 0, y: 0, altura: 2, metros: 3, tipo: 'duro', forma: 'casa', nome: 'c' }] });
        expect(container.querySelectorAll('instancedmesh')).toHaveLength(FORMAS_RELEVO.casa.length);
    });
    it('ignora tipos desconhecidos', () => {
        const { container } = montar({ blocos: [{ x: 0, y: 0, altura: 1, tipo: 'zzz', forma: 'zzz' }] });
        expect(container.querySelectorAll('instancedmesh')).toHaveLength(0);
    });
    it('rerender com outra quantidade não quebra', () => {
        const a = [{ x: 0, y: 0, altura: 1, metros: 1.5, tipo: 'duro', forma: 'manual_duro', nome: 'a' }];
        const { rerender } = montar({ blocos: a });
        expect(() => rerender(<Relevo3D blocos={[...a, { x: 1, y: 1, altura: 2, metros: 3, tipo: 'duro', forma: 'manual_duro', nome: 'b' }]} />)).not.toThrow();
        expect(() => rerender(<Relevo3D blocos={[]} />)).not.toThrow();
    });
    it('renderiza com e sem escala, com predio, casa e pico', () => {
        const blocos = [
            { x: 0, y: 0, altura: 4, metros: 6, tipo: 'duro', forma: 'predio_0', variante: 0, nome: 'p' },
            { x: 1, y: 0, altura: 4, metros: 6, tipo: 'duro', forma: 'predio_2', variante: 2, nome: 'p' },
            { x: 2, y: 0, altura: 2, metros: 3, tipo: 'duro', forma: 'casa', variante: 1, nome: 'c' },
            { x: 3, y: 0, altura: 8, metros: 12, tipo: 'montanha', forma: 'pico_neve', variante: 0, nome: 'm' },
            { x: 4, y: 0, altura: 3, metros: 4, tipo: 'leve', forma: 'arvore', variante: 0, nome: 'a' },
            { x: 5, y: 0, altura: 1, metros: 2, tipo: 'duro', forma: 'carro', variante: 4, nome: 'k' },
        ];
        [undefined, 1.5, 3, 0, NaN].forEach((escala) => {
            expect(() => { const r = montar({ blocos, escala }); r.unmount(); }).not.toThrow();
        });
        const { container } = montar({ blocos, escala: 3 });
        expect(container.querySelectorAll('instancedmesh').length).toBeGreaterThan(8);
    });
    it('rerender trocando escala não quebra', () => {
        const blocos = [{ x: 0, y: 0, altura: 4, metros: 6, tipo: 'duro', forma: 'predio_1', variante: 1, nome: 'p' }];
        const { rerender } = montar({ blocos, escala: 1.5 });
        expect(() => rerender(<Relevo3D blocos={blocos} escala={3} />)).not.toThrow();
    });
});
