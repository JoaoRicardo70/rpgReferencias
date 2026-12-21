import React from 'react';
import { render, cleanup, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';
import useStore from '../../stores/useStore';

const h = vi.hoisted(() => ({ canvas: [], montagens: 0 }));
vi.mock('./Relevo3D', () => ({ default: () => null }));
vi.mock('./ControleDeCamera3D', () => ({ default: () => null }));
vi.mock('./EfeitosArremesso3D', () => ({ default: () => null }));
vi.mock('./CeuGradiente', () => ({ default: () => null }));
vi.mock('@react-three/fiber', () => ({
    Canvas: (p) => {
        if (p) h.canvas.push(p);
        React.useEffect(() => { h.montagens += 1; }, []);
        return <div data-testid="canvas" data-frameloop={String(p.frameloop)}>{p.children}</div>;
    },
    useFrame: () => {}, useThree: () => ({}),
}));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div> }));

let inicial;
beforeEach(() => { inicial = { abaAtiva: useStore.getState().abaAtiva, modoNavegacao: useStore.getState().modoNavegacao }; });
afterEach(() => {
    cleanup(); vi.restoreAllMocks();
    useStore.setState(inicial);
    h.canvas.length = 0; h.montagens = 0;
});

const TOKENS = [{ nome: 'Heroi', x: 1, y: 1, z: 0, cor: '#0f0' }];
const montar = (estado) => {
    useStore.setState(estado);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    return render(<Tabuleiro3D mapSize={30} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={TOKENS} focoNome="Heroi" />);
};
const loop = () => screen.getByTestId('canvas').getAttribute('data-frameloop');

describe('Tabuleiro3D - frameloop conforme o Mapa está à vista', () => {
    it("aba-mapa ativa: 'always'", () => {
        montar({ abaAtiva: 'aba-mapa', modoNavegacao: 'barra' });
        expect(h.canvas.filter(Boolean).at(-1).frameloop).toBe('always');
        expect(loop()).toBe('always');
    });
    it("outra aba no modo barra: 'never'", () => {
        montar({ abaAtiva: 'aba-log', modoNavegacao: 'barra' });
        expect(h.canvas.filter(Boolean).at(-1).frameloop).toBe('never');
    });
    it("outra aba no modo mesa: 'always'", () => {
        montar({ abaAtiva: 'aba-log', modoNavegacao: 'mesa' });
        expect(h.canvas.filter(Boolean).at(-1).frameloop).toBe('always');
    });
    it("hub e orbe com outra aba: 'never'", () => {
        montar({ abaAtiva: 'aba-hub', modoNavegacao: 'hub' });
        expect(loop()).toBe('never');
        act(() => { useStore.setState({ abaAtiva: 'aba-log', modoNavegacao: 'orbe' }); });
        expect(loop()).toBe('never');
    });
    it('troca ao mudar a store, sem remontar o Canvas', () => {
        montar({ abaAtiva: 'aba-log', modoNavegacao: 'barra' });
        const no = screen.getByTestId('canvas');
        expect(loop()).toBe('never');
        expect(h.montagens).toBe(1);

        act(() => { useStore.setState({ abaAtiva: 'aba-mapa' }); });
        expect(loop()).toBe('always');
        act(() => { useStore.setState({ abaAtiva: 'aba-log' }); });
        expect(loop()).toBe('never');
        act(() => { useStore.setState({ modoNavegacao: 'mesa' }); });
        expect(loop()).toBe('always');
        act(() => { useStore.setState({ modoNavegacao: 'barra' }); });
        expect(loop()).toBe('never');

        expect(h.montagens).toBe(1);
        expect(screen.getByTestId('canvas')).toBe(no);
    });
});
