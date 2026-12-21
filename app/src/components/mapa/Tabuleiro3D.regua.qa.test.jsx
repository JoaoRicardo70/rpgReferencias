import React from 'react';
import { render, cleanup, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';
import useStore from '../../stores/useStore';

const h = vi.hoisted(() => ({ relevo: [], tokens: [], regua: [] }));
vi.mock('./Relevo3D', () => ({ default: (p) => { if (!p.escala) return null; h.relevo.push(p); return null; } }));
vi.mock('./Regua3D', () => ({ default: (p) => { h.regua.push(p); return <div data-testid="regua" data-fixa={String(!!p.fixa)} />; } }));
vi.mock('./TokenAnimado3D', () => ({ default: (p) => { h.tokens.push(p); return null; } }));
vi.mock('./ControleDeCamera3D', () => ({ default: () => null }));
vi.mock('./EfeitosArremesso3D', () => ({ default: () => null }));
vi.mock('./MovimentoPorTeclado3D', () => ({ default: () => null }));
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }) => <div data-testid="canvas">{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div>, Line: () => null }));

// As teclas do 3D só valem com o Mapa na tela (core/navegacao.js > mapaEstaNaTela).
beforeEach(() => { useStore.setState({ abaAtiva: 'aba-mapa' }); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); h.relevo.length = 0; h.tokens.length = 0; h.regua.length = 0; });

const TOKENS = [{ nome: 'Alice', x: 1, y: 1, z: 0, cor: '#0f0' }, { nome: 'Bruno', x: 5, y: 1, z: 3, cor: '#f00' }];
const mover = vi.fn(); const inspecionar = vi.fn();
const montar = (props = {}) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mover.mockClear(); inspecionar.mockClear();
    return render(
        <div>
            <input data-testid="campo" />
            <button data-testid="fora" type="button">fora</button>
            <Tabuleiro3D mapSize={30} moverJogador={mover} mapUrl="" inspecionarToken={inspecionar} tokens={TOKENS} focoNome="Alice" alcanceRegua={4} {...props} />
        </div>
    );
};
const botaoRegua = () => screen.getByRole('button', { name: /Régua/ });
const dica = (c) => c.querySelector('.regua3d-dica');
const propsReact = (el) => el[Object.keys(el).find(k => k.startsWith('__reactProps$'))];
const chao = (c) => [...c.querySelectorAll('mesh')].map(propsReact).find(p => p && p.onPointerMove && p.onClick);
const evChao = (x, z) => ({ stopPropagation() {}, point: { x, z }, delta: 0 });
const clicarChao = (c, x, z) => chao(c).onClick(evChao(x, z));
const moverChao = (c, x, z) => chao(c).onPointerMove(evChao(x, z));
const ultimoToken = (nome) => h.tokens.filter(t => t.tk?.nome === nome || t.nome === nome).at(-1);
const pressionar = (code, alvo = window) => fireEvent.keyDown(alvo, { code, key: code });

const { act } = await import('@testing-library/react');

describe('Tabuleiro3D - botão da régua', () => {
    it('começa desligada, sem dica; clicar liga (aria-pressed) e mostra a dica; de novo desliga', () => {
        const { container } = montar();
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('false');
        expect(dica(container)).toBeNull();
        fireEvent.click(botaoRegua());
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('true');
        expect(dica(container)).not.toBeNull();
        expect(dica(container).textContent).toContain('aponte para medir');
        fireEvent.click(botaoRegua());
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('false');
        expect(dica(container)).toBeNull();
    });
    it('sem meu personagem no mapa a dica pede o clique inicial', () => {
        const { container } = montar({ focoNome: 'Fantasma' });
        fireEvent.click(botaoRegua());
        expect(dica(container).textContent).toContain('clique onde a medida começa');
    });
});

describe('Tabuleiro3D - teclas R e Esc', () => {
    it('R sem ter usado o tabuleiro não faz nada', () => {
        montar();
        pressionar('KeyR');
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('false');
    });
    it('R depois de um pointerdown dentro do tabuleiro liga e desliga', () => {
        montar();
        fireEvent.pointerDown(screen.getByTestId('canvas'));
        pressionar('KeyR');
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('true');
        pressionar('KeyR');
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('false');
    });
    it('R não liga depois de clicar fora', () => {
        montar();
        fireEvent.pointerDown(screen.getByTestId('canvas'));
        fireEvent.pointerDown(screen.getByTestId('fora'));
        pressionar('KeyR');
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('false');
    });
    it('R digitado num input não alterna', () => {
        montar();
        fireEvent.pointerDown(screen.getByTestId('canvas'));
        pressionar('KeyR', screen.getByTestId('campo'));
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('false');
        fireEvent.click(botaoRegua());
        pressionar('KeyR', screen.getByTestId('campo'));
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('true');
    });
    it('Ctrl+R não alterna', () => {
        montar();
        fireEvent.pointerDown(screen.getByTestId('canvas'));
        fireEvent.keyDown(window, { code: 'KeyR', ctrlKey: true });
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('false');
    });
    it('ligada, R desliga mesmo depois de clicar fora', () => {
        montar();
        fireEvent.click(botaoRegua());
        fireEvent.pointerDown(screen.getByTestId('fora'));
        pressionar('KeyR');
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('false');
    });
    it('Esc desliga; fora de campo apenas; ignorado quando desligada', () => {
        montar();
        pressionar('Escape');
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('false');
        fireEvent.click(botaoRegua());
        pressionar('Escape', screen.getByTestId('campo'));
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('true');
        pressionar('Escape');
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('false');
    });
    it('Esc na 1ª pessoa não desliga a régua', () => {
        montar();
        fireEvent.click(screen.getByRole('button', { name: /1ª pessoa/ }));
        fireEvent.click(botaoRegua());
        pressionar('Escape');
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('true');
    });
});

describe('Tabuleiro3D - cliques com a régua', () => {
    it('desligada: chão move, estrutura move, token inspeciona', () => {
        const { container } = montar();
        clicarChao(container, 7.5, 3.5);
        expect(mover).toHaveBeenCalledWith(7, 3);
        mover.mockClear();
        h.relevo.at(-1).aoClicarCasa(2, 4);
        expect(mover).toHaveBeenCalledWith(2, 4);
        h.tokens.at(-1).aoClicar('Bruno');
        expect(inspecionar).toHaveBeenCalledWith('Bruno');
    });
    it('ligada: chão, estrutura e token não movem nem inspecionam', () => {
        const { container } = montar();
        fireEvent.click(botaoRegua());
        mover.mockClear();
        clicarChao(container, 7.5, 3.5);
        h.relevo.at(-1).aoClicarCasa(2, 4);
        h.tokens.at(-1).aoClicar('Bruno');
        expect(mover).not.toHaveBeenCalled();
        expect(inspecionar).not.toHaveBeenCalled();
    });
    it('ligada com foco: passar o mouse mostra a régua; clique fixa; novo clique solta', () => {
        const { container } = montar();
        fireEvent.click(botaoRegua());
        expect(screen.queryByTestId('regua')).toBeNull();
        act(() => moverChao(container, 7.5, 3.5));
        expect(screen.getByTestId('regua')).toBeTruthy();
        expect(h.regua.at(-1).medida).toMatchObject({ casas: 6, alcance: 4, dentro: false });
        act(() => clicarChao(container, 7.5, 3.5));
        expect(screen.getByTestId('regua').getAttribute('data-fixa')).toBe('true');
        expect(dica(container).textContent).toContain('clique de novo para soltar');
        act(() => moverChao(container, 2.5, 1.5)); // fixa: o mouse não muda o fim
        expect(h.regua.at(-1).destino).toMatchObject({ x: 7, y: 3 });
        act(() => clicarChao(container, 2.5, 1.5)); // solta e já mede a nova casa
        expect(screen.getByTestId('regua').getAttribute('data-fixa')).toBe('false');
        expect(mover).not.toHaveBeenCalled();
    });
    it('clicar num token mede até ele com nome e altura; no meu próprio token não mede', () => {
        montar();
        fireEvent.click(botaoRegua());
        act(() => h.tokens.at(-1).aoClicar('Alice'));
        expect(screen.queryByTestId('regua')).toBeNull();
        act(() => h.tokens.at(-1).aoClicar('Bruno'));
        const p = h.regua.at(-1);
        expect(p.destino).toMatchObject({ x: 5, y: 1, z: 3, nome: 'Bruno' });
        expect(p.medida).toMatchObject({ casas: 4, subida: 3, dentro: true });
        expect(inspecionar).not.toHaveBeenCalled();
    });
    it('desligar e religar limpa a medida', () => {
        const { container } = montar();
        fireEvent.click(botaoRegua());
        act(() => moverChao(container, 7.5, 3.5));
        expect(screen.getByTestId('regua')).toBeTruthy();
        fireEvent.click(botaoRegua());
        expect(screen.queryByTestId('regua')).toBeNull();
        fireEvent.click(botaoRegua());
        expect(screen.queryByTestId('regua')).toBeNull();
    });
    it('desligada de novo: cliques voltam ao normal', () => {
        const { container } = montar();
        fireEvent.click(botaoRegua());
        fireEvent.click(botaoRegua());
        clicarChao(container, 7.5, 3.5);
        h.tokens.at(-1).aoClicar('Bruno');
        expect(mover).toHaveBeenCalledWith(7, 3);
        expect(inspecionar).toHaveBeenCalledWith('Bruno');
    });
    it('sem meu personagem: 1º clique começa, 2º fixa, 3º recomeça; sem alcance', () => {
        const { container } = montar({ focoNome: 'Fantasma' });
        fireEvent.click(botaoRegua());
        act(() => clicarChao(container, 2.5, 2.5));
        expect(screen.queryByTestId('regua')).toBeNull();
        expect(dica(container).textContent).toContain('aponte para medir');
        act(() => moverChao(container, 6.5, 2.5));
        expect(h.regua.at(-1).medida).toMatchObject({ casas: 4, alcance: null, dentro: null });
        act(() => clicarChao(container, 6.5, 2.5));
        expect(screen.getByTestId('regua').getAttribute('data-fixa')).toBe('true');
        expect(dica(container).textContent).toContain('clique para começar outra');
        act(() => clicarChao(container, 9.5, 9.5)); // 3º: recomeça
        expect(screen.queryByTestId('regua')).toBeNull();
        expect(mover).not.toHaveBeenCalled();
    });
});
