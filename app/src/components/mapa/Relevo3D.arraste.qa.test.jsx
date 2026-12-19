import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import Relevo3D from './Relevo3D';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const BLOCOS = [
    { x: 1, y: 2, altura: 2, metros: 3, tipo: 'duro', forma: 'manual_duro', nome: 'a' },
    { x: 4, y: 5, altura: 2, metros: 3, tipo: 'duro', forma: 'manual_duro', nome: 'b' },
];
const propsReact = (el) => el[Object.keys(el).find(k => k.startsWith('__reactProps$'))];
const montar = (aoClicarCasa, blocos = BLOCOS) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { container } = render(<Relevo3D blocos={blocos} aoClicarCasa={aoClicarCasa} escala={1.5} />);
    return propsReact(container.querySelector('instancedmesh')).onClick;
};
const ev = (extra) => ({ stopPropagation: vi.fn(), instanceId: 0, ...extra });

describe('Relevo3D - clique x arraste', () => {
    it('clique parado chama a casa do bloco', () => {
        const mover = vi.fn();
        const onClick = montar(mover);
        onClick(ev({ delta: 0 }));
        expect(mover).toHaveBeenCalledWith(1, 2, expect.anything()); // o evento vai junto (Alt+clique = Olhem aqui)
        onClick(ev({ delta: 3, instanceId: 1 }));
        expect(mover).toHaveBeenLastCalledWith(4, 5, expect.anything());
    });
    it('exatamente 6 px ainda é clique; mais que isso (arraste) é ignorado', () => {
        const mover = vi.fn();
        const onClick = montar(mover);
        onClick(ev({ delta: 6 }));
        expect(mover).toHaveBeenCalledTimes(1);
        onClick(ev({ delta: 6.5 }));
        onClick(ev({ delta: 250 }));
        expect(mover).toHaveBeenCalledTimes(1);
    });
    it('arraste ainda para a propagação (não deixa o chão receber)', () => {
        const onClick = montar(vi.fn());
        const e = ev({ delta: 99 });
        onClick(e);
        expect(e.stopPropagation).toHaveBeenCalled();
    });
    it('sem delta no evento conta como clique', () => {
        const mover = vi.fn();
        montar(mover)(ev({}));
        expect(mover).toHaveBeenCalledWith(1, 2, expect.anything()); // o evento vai junto (Alt+clique = Olhem aqui)
    });
    it('instanceId inexistente, sem aoClicarCasa: não quebra', () => {
        const mover = vi.fn();
        expect(() => montar(mover)(ev({ delta: 0, instanceId: 99 }))).not.toThrow();
        expect(mover).not.toHaveBeenCalled();
        // Sem aoClicarCasa (enfeites em volta do tabuleiro) não há clique nenhum: o handler nem é registrado.
        expect(montar(undefined)).toBeUndefined();
    });
});
