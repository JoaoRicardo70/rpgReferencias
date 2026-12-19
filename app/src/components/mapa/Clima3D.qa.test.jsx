import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

const frames = [];
const starsProps = [];
vi.mock('@react-three/fiber', () => ({
    useFrame: (fn) => { frames.push(fn); },
    useThree: () => ({ size: { width: 800, height: 600 }, gl: { getPixelRatio: () => 2 }, camera: { fov: 50 } }),
}));
vi.mock('@react-three/drei', () => ({ Stars: (p) => { starsProps.push(p); return <div data-testid="estrelas" />; } }));

import Clima3D from './Clima3D';

afterEach(() => { cleanup(); vi.restoreAllMocks(); frames.length = 0; starsProps.length = 0; });
const montar = (ui) => { vi.spyOn(console, 'error').mockImplementation(() => {}); vi.spyOn(console, 'warn').mockImplementation(() => {}); return render(ui); };
const amb = (extra) => ({ estrelas: false, particulas: null, relampagos: false, ...extra });

describe('Clima3D', () => {
    it('ambiente null: nada', () => {
        const { container } = montar(<Clima3D ambiente={null} mapSize={30} />);
        expect(container.innerHTML).toBe('');
        expect(frames).toHaveLength(0);
    });
    it('sem partículas: sem points/lineSegments nem estrelas; só a luz do relâmpago', () => {
        const { container, queryByTestId } = montar(<Clima3D ambiente={amb()} mapSize={30} />);
        expect(container.querySelector('points')).toBeNull();
        expect(container.querySelector('linesegments')).toBeNull();
        expect(queryByTestId('estrelas')).toBeNull();
        expect(container.querySelector('ambientlight')).not.toBeNull();
    });
    it('neve: renderiza points (e não lineSegments)', () => {
        const { container } = montar(<Clima3D ambiente={amb({ particulas: { tipo: 'neve', quantidade: 300 } })} mapSize={30} />);
        expect(container.querySelector('points')).not.toBeNull();
        expect(container.querySelector('linesegments')).toBeNull();
        expect(container.querySelector('shadermaterial')).not.toBeNull();
    });
    it('chuva: renderiza lineSegments (e não points)', () => {
        const { container } = montar(<Clima3D ambiente={amb({ particulas: { tipo: 'chuva', quantidade: 300 } })} mapSize={30} />);
        expect(container.querySelector('linesegments')).not.toBeNull();
        expect(container.querySelector('points')).toBeNull();
    });
    it('quantidade que vira 0 (fator 0): sem partículas', () => {
        const { container } = montar(<Clima3D ambiente={amb({ particulas: { tipo: 'chuva', quantidade: 300 } })} mapSize={30} fator={0} />);
        expect(container.querySelector('linesegments')).toBeNull();
    });
    it('Stars só com estrelas, com menos estrelas em qualidade menor', () => {
        const { queryByTestId, rerender, unmount } = montar(<Clima3D ambiente={amb({ estrelas: true })} mapSize={30} />);
        expect(queryByTestId('estrelas')).not.toBeNull();
        expect(starsProps.at(-1).count).toBe(4000);
        rerender(<Clima3D ambiente={amb({ estrelas: true })} mapSize={30} fator={0.3} />);
        expect(starsProps.at(-1).count).toBe(1800);
        rerender(<Clima3D ambiente={amb({ estrelas: false })} mapSize={30} />);
        expect(queryByTestId('estrelas')).toBeNull();
        unmount();
    });
    it('trocar chuva por neve troca o objeto; desmontar não quebra (dispose da geometria)', () => {
        const { container, rerender, unmount } = montar(<Clima3D ambiente={amb({ particulas: { tipo: 'chuva', quantidade: 200 } })} mapSize={30} />);
        rerender(<Clima3D ambiente={amb({ particulas: { tipo: 'neve', quantidade: 200 } })} mapSize={30} />);
        expect(container.querySelector('points')).not.toBeNull();
        expect(container.querySelector('linesegments')).toBeNull();
        expect(() => unmount()).not.toThrow();
    });
    it('os callbacks de useFrame rodam sem erro (relâmpago ligado e desligado)', () => {
        montar(<Clima3D ambiente={amb({ relampagos: true, particulas: { tipo: 'chuva', quantidade: 100 } })} mapSize={30} />);
        expect(frames.length).toBeGreaterThan(0);
        expect(() => { for (let i = 0; i < 300; i++) frames.forEach(f => f({}, 0.05)); }).not.toThrow();
    });
});
