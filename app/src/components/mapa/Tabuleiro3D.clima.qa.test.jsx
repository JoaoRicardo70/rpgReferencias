import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';

const climas = [];
vi.mock('./Clima3D', () => ({
    default: (props) => { climas.push(props); return <div data-testid="clima3d" />; },
}));
vi.mock('./Relevo3D', () => ({ default: () => null }));
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }) => <div>{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div> }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); climas.length = 0; });
const montar = (props) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    return render(<Tabuleiro3D mapSize={30} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={[]} {...props} />);
};

describe('Tabuleiro3D - hora e clima', () => {
    it('noite + chuva: Clima3D recebe partículas de chuva, sem estrelas e o mapSize', () => {
        const { getByTestId } = montar({ cena: { hora: 'noite', clima: 'chuva' } });
        expect(getByTestId('clima3d')).toBeTruthy();
        const p = climas.at(-1);
        expect(p.ambiente.particulas.tipo).toBe('chuva');
        expect(p.ambiente.estrelas).toBe(false);
        expect(p.mapSize).toBe(30);
        expect(typeof p.fator).toBe('number');
    });
    it('noite limpa: estrelas e sem partículas', () => {
        montar({ cena: { hora: 'noite' } });
        const p = climas.at(-1);
        expect(p.ambiente.estrelas).toBe(true);
        expect(p.ambiente.particulas).toBeNull();
    });
    it('tempestade: relâmpagos', () => {
        montar({ cena: { clima: 'tempestade' } });
        expect(climas.at(-1).ambiente.relampagos).toBe(true);
    });
    it('cena sem hora/clima ou sem cena: Clima3D montado com ambiente neutro', () => {
        montar({ cena: { nome: 'x' } });
        expect(climas.at(-1).ambiente.particulas).toBeNull();
        expect(climas.at(-1).ambiente.estrelas).toBe(false);
        cleanup(); climas.length = 0;
        montar({});
        expect(climas.at(-1).ambiente.particulas).toBeNull();
    });
    it('cego (escuro): não renderiza Clima3D', () => {
        const { queryByTestId } = montar({ cena: { hora: 'noite', clima: 'chuva' }, escuro: true });
        expect(queryByTestId('clima3d')).toBeNull();
        expect(climas).toHaveLength(0);
    });
    it('mudar o clima da cena atualiza o ambiente', () => {
        const { rerender } = montar({ cena: { clima: 'chuva' } });
        expect(climas.at(-1).ambiente.particulas.tipo).toBe('chuva');
        rerender(<Tabuleiro3D mapSize={30} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={[]} cena={{ clima: 'neve' }} />);
        expect(climas.at(-1).ambiente.particulas.tipo).toBe('neve');
    });
});
