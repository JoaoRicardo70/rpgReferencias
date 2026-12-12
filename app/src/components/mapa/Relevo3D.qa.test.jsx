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
    it('forma com 2 partes gera 2 instancedMesh', () => {
        const { container } = montar({ blocos: [{ x: 0, y: 0, altura: 2, metros: 3, tipo: 'duro', forma: 'casa', nome: 'c' }] });
        expect(container.querySelectorAll('instancedmesh')).toHaveLength(2);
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
});
