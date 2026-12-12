import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';

vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }) => <div>{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Html: ({ children }) => <div>{children}</div> }));

vi.mock('./CeuGradiente', () => ({ default: () => <div data-testid="ceu" /> }));

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const montar = (props) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    return render(<Tabuleiro3D mapSize={10} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={[]} {...props} />);
};

describe('Tabuleiro3D - Cego', () => {
    it('vulto é rotulado só com "?"', () => {
        const { container, queryByTestId } = montar({ escuro: true, tokens: [{ nome: 'Bruno', x: 1, y: 1, z: 0, cor: '#444444', vulto: true }] });
        expect(container.textContent).toContain('?');
        expect(container.textContent).not.toContain('Bruno');
        expect(queryByTestId('ceu')).toBeNull();
    });
    it('token normal mantém nome e altitude, e o céu', () => {
        const { container, queryByTestId } = montar({ tokens: [{ nome: 'Alice', x: 1, y: 1, z: 3, cor: '#0f0' }] });
        expect(container.textContent).toContain('Alice');
        expect(container.textContent).toContain('3m');
        expect(queryByTestId('ceu')).toBeTruthy();
    });
});
