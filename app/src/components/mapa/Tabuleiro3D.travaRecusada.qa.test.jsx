import React from 'react';
import { render, cleanup, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { EVENTO_TRAVA_RECUSADA } from '../../core/camera3D';

vi.mock('./Relevo3D', () => ({ default: () => null }));
vi.mock('./ControleDeCamera3D', () => ({ default: () => null }));
vi.mock('./EfeitosArremesso3D', () => ({ default: () => null }));
vi.mock('@react-three/fiber', () => ({
    Canvas: ({ children, className }) => <div data-testid="canvas" className={className}>{children}</div>,
    events: (store) => ({ marca: store }),
    useFrame: () => {}, useThree: () => ({}),
}));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div> }));

import Tabuleiro3D from './Tabuleiro3D';

afterEach(() => {
    cleanup(); vi.restoreAllMocks();
    Object.defineProperty(document, 'pointerLockElement', { value: null, configurable: true });
});
const TOKENS = [{ nome: 'Alice', x: 1, y: 1, z: 0, cor: '#0f0' }];
const montar = () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    return render(<Tabuleiro3D mapSize={30} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={TOKENS} focoNome="Alice" />);
};
const dica = (c) => c.querySelector('.camera3d-dica');
const recusar = () => act(() => { window.dispatchEvent(new CustomEvent(EVENTO_TRAVA_RECUSADA)); });
const clicar = (nome) => act(() => { screen.getByRole('button', { name: nome }).click(); });
const TEXTO = 'o navegador não deixou travar o mouse: arraste para olhar · Esc volta';

describe('Tabuleiro3D - dica após trava recusada', () => {
    it('na 1ª pessoa, sem recusa: dica normal; após o evento: dica de arrastar', () => {
        const { container } = montar();
        clicar(/1ª pessoa/);
        expect(dica(container).textContent).toContain('clique no tabuleiro para olhar com o mouse');
        recusar();
        expect(dica(container).textContent).toContain(TEXTO);
        expect(dica(container).textContent).not.toContain('clique no tabuleiro para olhar');
    });
    it('evento fora da 1ª pessoa é ignorado (ouvinte não registrado)', () => {
        const { container } = montar();
        recusar();
        clicar(/1ª pessoa/);
        expect(dica(container).textContent).toContain('clique no tabuleiro para olhar com o mouse');
    });
    it('sair da 1ª pessoa zera: ao voltar, dica normal de novo', () => {
        const { container } = montar();
        clicar(/1ª pessoa/);
        recusar();
        expect(dica(container).textContent).toContain(TEXTO);
        clicar(/Seguir/);
        clicar(/1ª pessoa/);
        expect(dica(container).textContent).toContain('clique no tabuleiro para olhar com o mouse');
        expect(dica(container).textContent).not.toContain('arraste para olhar');
    });
    it('mouse travado de verdade tem prioridade sobre a dica de recusa', () => {
        const { container } = montar();
        clicar(/1ª pessoa/);
        recusar();
        const tela = document.createElement('canvas'); container.firstChild.appendChild(tela);
        Object.defineProperty(document, 'pointerLockElement', { value: tela, configurable: true });
        act(() => { document.dispatchEvent(new Event('pointerlockchange')); });
        expect(dica(container).textContent).toContain('Esc solta o mouse');
        expect(dica(container).textContent).not.toContain('arraste para olhar');
    });
    it('evento repetido não quebra e desmontar remove o ouvinte', () => {
        const { container, unmount } = montar();
        clicar(/1ª pessoa/);
        recusar(); recusar();
        expect(dica(container).textContent).toContain(TEXTO);
        unmount();
        const spy = vi.spyOn(console, 'error');
        spy.mockClear();
        expect(() => recusar()).not.toThrow();
        expect(spy).not.toHaveBeenCalled();
    });
});
