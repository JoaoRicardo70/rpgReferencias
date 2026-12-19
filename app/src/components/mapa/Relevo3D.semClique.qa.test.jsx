import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import Relevo3D from './Relevo3D';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const BLOCOS = [{ x: -2, y: 3, altura: 2, metros: 3, tipo: 'enfeite', forma: 'manual_duro', nome: 'a' }];
const propsReact = (el) => el[Object.keys(el).find(k => k.startsWith('__reactProps$'))];
const props = (aoClicarCasa) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { container } = render(<Relevo3D blocos={BLOCOS} aoClicarCasa={aoClicarCasa} escala={1.5} />);
    return propsReact(container.querySelector('instancedmesh'));
};

describe('Relevo3D - clique só com aoClicarCasa', () => {
    it('sem aoClicarCasa: nenhum onClick (o enfeite não entra no raycast)', () => {
        expect(props(undefined).onClick).toBeUndefined();
        cleanup();
        expect(props(null).onClick).toBeUndefined();
    });
    it('com aoClicarCasa: onClick registrado e chama a casa', () => {
        const mover = vi.fn();
        const p = props(mover);
        expect(typeof p.onClick).toBe('function');
        p.onClick({ stopPropagation: vi.fn(), instanceId: 0, delta: 0 });
        expect(mover).toHaveBeenCalledWith(-2, 3, expect.anything()); // o evento vai junto (Alt+clique = Olhem aqui)
    });
    it('continua projetando e recebendo sombra', () => {
        const p = props(undefined);
        expect(p.castShadow).toBe(true); expect(p.receiveShadow).toBe(true);
    });
    it('lista vazia não quebra', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(() => render(<Relevo3D blocos={[]} escala={1.5} />)).not.toThrow();
    });
});
