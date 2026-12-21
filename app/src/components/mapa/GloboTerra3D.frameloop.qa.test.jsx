import React from 'react';
import { render, cleanup, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import GloboTerra3D from './GloboTerra3D';
import useStore from '../../stores/useStore';

const h = vi.hoisted(() => ({ montagens: 0 }));
vi.mock('@react-three/fiber', () => ({
    Canvas: (p) => {
        React.useEffect(() => { h.montagens += 1; }, []);
        return <div data-testid="canvas" data-frameloop={String(p.frameloop)} />;
    },
    useFrame: () => {},
}));

let inicial;
beforeEach(() => { inicial = { abaAtiva: useStore.getState().abaAtiva, modoNavegacao: useStore.getState().modoNavegacao }; });
afterEach(() => { cleanup(); useStore.setState(inicial); h.montagens = 0; });
const loop = () => screen.getByTestId('canvas').getAttribute('data-frameloop');

describe('GloboTerra3D - frameloop', () => {
    it("aba-mapa: 'always'", () => {
        useStore.setState({ abaAtiva: 'aba-mapa', modoNavegacao: 'barra' });
        render(<GloboTerra3D />);
        expect(loop()).toBe('always');
    });
    it("outra aba em barra: 'never'; em mesa: 'always'", () => {
        useStore.setState({ abaAtiva: 'aba-log', modoNavegacao: 'barra' });
        render(<GloboTerra3D />);
        expect(loop()).toBe('never');
        act(() => { useStore.setState({ modoNavegacao: 'mesa' }); });
        expect(loop()).toBe('always');
    });
    it('alterna sem remontar o Canvas', () => {
        useStore.setState({ abaAtiva: 'aba-log', modoNavegacao: 'barra' });
        render(<GloboTerra3D />);
        const no = screen.getByTestId('canvas');
        act(() => { useStore.setState({ abaAtiva: 'aba-mapa' }); });
        expect(loop()).toBe('always');
        act(() => { useStore.setState({ abaAtiva: 'aba-log' }); });
        expect(loop()).toBe('never');
        expect(h.montagens).toBe(1);
        expect(screen.getByTestId('canvas')).toBe(no);
    });
});
