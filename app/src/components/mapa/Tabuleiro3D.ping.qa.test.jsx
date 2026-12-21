import React from 'react';
import { render, cleanup, fireEvent, screen, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';
import useStore from '../../stores/useStore';

const h = vi.hoisted(() => ({ relevo: [], tokens: [], pings: [] }));
vi.mock('./Relevo3D', () => ({ default: (p) => { if (!p.escala) return null; h.relevo.push(p); return null; } }));
vi.mock('./Pings3D', () => ({ default: (p) => { h.pings.push(p); return <div data-testid="pings3d" />; } }));
vi.mock('./TokenAnimado3D', () => ({ default: (p) => { h.tokens.push(p); return null; } }));
vi.mock('./ControleDeCamera3D', () => ({ default: () => null }));
vi.mock('./EfeitosArremesso3D', () => ({ default: () => null }));
vi.mock('./MovimentoPorTeclado3D', () => ({ default: () => null }));
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }) => <div data-testid="canvas">{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div>, Line: () => null }));

// As teclas do 3D só valem com o Mapa na tela (core/navegacao.js > mapaEstaNaTela).
beforeEach(() => { useStore.setState({ abaAtiva: 'aba-mapa' }); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); h.relevo.length = 0; h.tokens.length = 0; h.pings.length = 0; });

const TOKENS = [{ nome: 'Alice', x: 1, y: 1, z: 0, cor: '#0f0' }, { nome: 'Bruno', x: 5, y: 1, z: 3, cor: '#f00' }];
const mover = vi.fn(); const inspecionar = vi.fn(); const pingar = vi.fn();
const montar = (props = {}) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mover.mockClear(); inspecionar.mockClear(); pingar.mockClear();
    return render(
        <div>
            <input data-testid="campo" />
            <Tabuleiro3D mapSize={30} moverJogador={mover} mapUrl="" inspecionarToken={inspecionar} tokens={TOKENS} focoNome="Alice" aoPingar={pingar} cenaId="c1" {...props} />
        </div>
    );
};
const botao = () => screen.getByRole('button', { name: /Olhem aqui/ });
const propsReact = (el) => el[Object.keys(el).find(k => k.startsWith('__reactProps$'))];
const chao = (c) => [...c.querySelectorAll('mesh')].map(propsReact).find(p => p && p.onPointerMove && p.onClick);
const ev = (x, z, extra = {}) => ({ stopPropagation() {}, point: { x, z }, delta: 0, ...extra });
const G = (alvo = window, extra = {}) => fireEvent.keyDown(alvo, { code: 'KeyG', key: 'g', ...extra });
const usar = () => fireEvent.pointerDown(screen.getByTestId('canvas'));

describe('Tabuleiro3D - Olhem aqui', () => {
    it('botão só existe com aoPingar; começa desarmado e alterna', () => {
        const { unmount } = montar({ aoPingar: null });
        expect(screen.queryByRole('button', { name: /Olhem aqui/ })).toBeNull();
        unmount();
        montar();
        expect(botao().getAttribute('aria-pressed')).toBe('false');
        fireEvent.click(botao());
        expect(botao().getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(botao());
        expect(botao().getAttribute('aria-pressed')).toBe('false');
    });
    it('armado: clique no chão marca e não move; depois desarma e volta a mover', () => {
        const { container } = montar();
        fireEvent.click(botao());
        act(() => chao(container).onClick(ev(7.5, 3.5)));
        expect(pingar).toHaveBeenCalledWith(7, 3, 0);
        expect(mover).not.toHaveBeenCalled();
        expect(botao().getAttribute('aria-pressed')).toBe('false');
        act(() => chao(container).onClick(ev(8.5, 3.5)));
        expect(mover).toHaveBeenCalledWith(8, 3);
        expect(pingar).toHaveBeenCalledTimes(1);
    });
    it('desarmado: clique normal só move', () => {
        const { container } = montar();
        chao(container).onClick(ev(7.5, 3.5));
        expect(mover).toHaveBeenCalledWith(7, 3);
        expect(pingar).not.toHaveBeenCalled();
    });
    it('Alt+clique no chão marca (altKey no evento e no nativeEvent)', () => {
        const { container } = montar();
        chao(container).onClick(ev(2.5, 2.5, { altKey: true }));
        expect(pingar).toHaveBeenLastCalledWith(2, 2, 0);
        chao(container).onClick(ev(4.5, 2.5, { nativeEvent: { altKey: true } }));
        expect(pingar).toHaveBeenLastCalledWith(4, 2, 0);
        expect(mover).not.toHaveBeenCalled();
    });
    it('arrastar (delta grande) não marca', () => {
        const { container } = montar();
        fireEvent.click(botao());
        chao(container).onClick(ev(2.5, 2.5, { delta: 50 }));
        expect(pingar).not.toHaveBeenCalled();
        expect(botao().getAttribute('aria-pressed')).toBe('true');
    });
    it('estrutura: armado e Alt+clique marcam; normal move', () => {
        montar();
        act(() => h.relevo.at(-1).aoClicarCasa(2, 4));
        expect(mover).toHaveBeenCalledWith(2, 4);
        mover.mockClear();
        act(() => h.relevo.at(-1).aoClicarCasa(2, 4, { altKey: true }));
        expect(pingar).toHaveBeenLastCalledWith(2, 4, 0);
        expect(mover).not.toHaveBeenCalled();
        fireEvent.click(botao());
        act(() => h.relevo.at(-1).aoClicarCasa(6, 7));
        expect(pingar).toHaveBeenLastCalledWith(6, 7, 0);
        expect(botao().getAttribute('aria-pressed')).toBe('false');
    });
    it('token armado marca a casa do token com o z dele, sem inspecionar; depois desarma', () => {
        montar();
        fireEvent.click(botao());
        act(() => h.tokens.at(-1).aoClicar('Bruno'));
        expect(pingar).toHaveBeenCalledWith(5, 1, 3);
        expect(inspecionar).not.toHaveBeenCalled();
        expect(botao().getAttribute('aria-pressed')).toBe('false');
        act(() => h.tokens.at(-1).aoClicar('Bruno'));
        expect(inspecionar).toHaveBeenCalledWith('Bruno');
        expect(pingar).toHaveBeenCalledTimes(1);
    });
    it('z do ping no chão sobre casa com token usa o z do token', () => {
        const { container } = montar();
        chao(container).onClick(ev(5.5, 1.5, { altKey: true }));
        expect(pingar).toHaveBeenCalledWith(5, 1, 3);
    });
    it('G depois de apontar o chão marca a casa apontada', () => {
        const { container } = montar();
        usar();
        act(() => chao(container).onPointerMove(ev(9.5, 4.5)));
        G();
        expect(pingar).toHaveBeenCalledWith(9, 4, 0);
        act(() => chao(container).onPointerMove(ev(10.5, 4.5)));
        G();
        expect(pingar).toHaveBeenLastCalledWith(10, 4, 0);
    });
    it('G depois de onPointerOut não faz nada; sem apontar também não', () => {
        const { container } = montar();
        usar();
        G();
        expect(pingar).not.toHaveBeenCalled();
        act(() => chao(container).onPointerMove(ev(9.5, 4.5)));
        propsReact([...container.querySelectorAll('mesh')].find(m => propsReact(m)?.onPointerOut)).onPointerOut();
        G();
        expect(pingar).not.toHaveBeenCalled();
    });
    it('G digitando em campo, com Ctrl ou sem usar o tabuleiro: nada', () => {
        const { container } = montar();
        act(() => chao(container).onPointerMove(ev(9.5, 4.5)));
        G(); // tabuleiro ainda não usado
        usar();
        G(screen.getByTestId('campo'));
        G(window, { ctrlKey: true });
        expect(pingar).not.toHaveBeenCalled();
    });
    it('Esc desarma o botão', () => {
        montar();
        fireEvent.click(botao());
        fireEvent.keyDown(window, { code: 'Escape' });
        expect(botao().getAttribute('aria-pressed')).toBe('false');
    });
    it('trocar o modo da câmera desarma', () => {
        montar();
        fireEvent.click(botao());
        fireEvent.click(screen.getByRole('button', { name: /1ª pessoa/ }));
        expect(botao().getAttribute('aria-pressed')).toBe('false');
    });
    it('dica aparece só armado', () => {
        const { container } = montar();
        expect(container.textContent).not.toContain('clique na casa que todos devem olhar');
        fireEvent.click(botao());
        expect(container.textContent).toContain('clique na casa que todos devem olhar');
    });
    it('Pings3D montado com pings/cenaId/corDe; não montado para o cego', () => {
        const corDe = () => '#fff';
        const pings = { a: { id: 'a' } };
        const { unmount } = montar({ pings, corDe });
        expect(screen.getByTestId('pings3d')).toBeTruthy();
        expect(h.pings.at(-1)).toMatchObject({ pings, cenaId: 'c1', corDe });
        unmount();
        montar({ pings, escuro: true });
        expect(screen.queryByTestId('pings3d')).toBeNull();
    });
});
