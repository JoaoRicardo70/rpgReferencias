import React from 'react';
import { render, cleanup, fireEvent, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';
import useStore from '../../stores/useStore';

const h = vi.hoisted(() => ({ teclado: [] }));
vi.mock('./Relevo3D', () => ({ default: () => null }));
vi.mock('./ControleDeCamera3D', () => ({ default: () => null }));
vi.mock('./EfeitosArremesso3D', () => ({ default: () => null }));
vi.mock('./Pings3D', () => ({ default: () => null }));
vi.mock('./Regua3D', () => ({ default: () => null }));
vi.mock('./TokenAnimado3D', () => ({ default: () => null }));
vi.mock('./MovimentoPorTeclado3D', () => ({ default: (p) => { h.teclado.push(p); return <div data-testid="teclado" data-ativo={String(p.ativo)} />; } }));
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }) => <div data-testid="canvas">{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div>, Line: () => null }));

const ANTES = { abaAtiva: useStore.getState().abaAtiva, modoNavegacao: useStore.getState().modoNavegacao };
beforeEach(() => { useStore.setState({ abaAtiva: 'aba-mapa', modoNavegacao: 'abas' }); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); h.teclado.length = 0; useStore.setState(ANTES); });

const TOKENS = [{ nome: 'Heroi', x: 1, y: 1, z: 0, cor: '#0f0' }, { nome: 'Vilao', x: 5, y: 1, z: 0, cor: '#f00' }];
const pingar = vi.fn();
const montar = () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    pingar.mockClear();
    return render(
        <div>
            <button data-testid="fora" type="button">fora</button>
            <Tabuleiro3D mapSize={30} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={TOKENS} focoNome="Heroi" moverPorTeclado={() => {}} aoPingar={pingar} cenaId="c1" />
        </div>
    );
};
const ativo = () => screen.getByTestId('teclado').getAttribute('data-ativo');
const botaoRegua = () => screen.getByRole('button', { name: /Régua/ });
const regua = () => botaoRegua().getAttribute('aria-pressed');
const usar = () => fireEvent.pointerDown(screen.getByTestId('canvas'));
// O teclado só anda em Seguir/1ª pessoa: entra em Seguir (o clique já marca o tabuleiro como tocado).
const seguir = () => fireEvent.click(screen.getByRole('button', { name: /Seguir/ }));
const propsReact = (el) => el[Object.keys(el).find(k => k.startsWith("__reactProps$"))];
const chao = (c) => [...c.querySelectorAll("mesh")].map(propsReact).find(p => p && p.onPointerMove && p.onClick);
const esconder = () => act(() => { useStore.setState({ abaAtiva: 'aba-ficha' }); });
const mostrar = () => act(() => { useStore.setState({ abaAtiva: 'aba-mapa' }); });
// fireEvent devolve false quando o evento foi cancelado (preventDefault).
const tecla = (code, extra = {}) => fireEvent.keyDown(window, { code, key: code, cancelable: true, ...extra });

describe('Tabuleiro3D - Mapa escondido: movimento', () => {
    it('esconder desliga o teclado e voltar religa sem novo clique', () => {
        montar();
        seguir();
        expect(ativo()).toBe('true');
        esconder();
        expect(ativo()).toBe('false');
        mostrar();
        expect(ativo()).toBe('true');
    });
    it('modoNavegacao mesa com outra aba: teclado continua ativo', () => {
        montar();
        seguir();
        act(() => { useStore.setState({ abaAtiva: 'aba-ficha', modoNavegacao: 'mesa' }); });
        expect(ativo()).toBe('true');
    });
    it('pointerdown fora com o Mapa escondido ainda zera: ao voltar, inativo até clicar dentro', () => {
        montar();
        seguir();
        esconder();
        fireEvent.pointerDown(screen.getByTestId('fora'));
        mostrar();
        expect(ativo()).toBe('false');
        usar();
        expect(ativo()).toBe('true');
    });
});

describe('Tabuleiro3D - Mapa escondido: régua', () => {
    it('R não alterna nem é cancelado enquanto escondido; volta a valer ao mostrar', () => {
        montar();
        usar();
        esconder();
        expect(tecla('KeyR')).toBe(true);
        expect(regua()).toBe('false');
        mostrar();
        expect(tecla('KeyR')).toBe(false);
        expect(regua()).toBe('true');
    });
    it('régua ligada: escondido, R e Esc não fazem nada; ao voltar, Esc desliga', () => {
        montar();
        usar();
        tecla('KeyR');
        expect(regua()).toBe('true');
        esconder();
        expect(tecla('KeyR')).toBe(true);
        expect(regua()).toBe('true');
        expect(tecla('Escape')).toBe(true);
        expect(regua()).toBe('true');
        mostrar();
        tecla('Escape');
        expect(regua()).toBe('false');
    });
    it('modo mesa com outra aba: R continua alternando', () => {
        montar();
        usar();
        act(() => { useStore.setState({ abaAtiva: 'aba-ficha', modoNavegacao: 'mesa' }); });
        expect(tecla('KeyR')).toBe(false);
        expect(regua()).toBe('true');
    });
});

describe('Tabuleiro3D - Mapa escondido: ping (G)', () => {
    const apontar = (c) => act(() => chao(c).onPointerMove({ stopPropagation() {}, point: { x: 9.5, z: 4.5 }, delta: 0 }));
    it('G não marca nem é cancelado enquanto escondido', () => {
        const { container } = montar();
        usar();
        apontar(container);
        esconder();
        expect(tecla('KeyG')).toBe(true);
        expect(pingar).not.toHaveBeenCalled();
    });
    it('G volta a marcar ao mostrar, sem novo clique', () => {
        const { container } = montar();
        usar();
        apontar(container);
        esconder();
        mostrar();
        expect(tecla('KeyG')).toBe(false);
        expect(pingar).toHaveBeenCalledWith(9, 4, 0);
    });
});
