import React from 'react';
import { render, cleanup, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';
import useStore from '../../stores/useStore';
import { VERSAO_DA_AJUDA } from '../../core/ajuda3D';

const h = vi.hoisted(() => ({ relevo: [], tokens: [], regua: [] }));
vi.mock('./Relevo3D', () => ({ default: (p) => { if (!p.escala) return null; h.relevo.push(p); return null; } }));
vi.mock('./Regua3D', () => ({ default: (p) => { h.regua.push(p); return <div data-testid="regua" data-fixa={String(!!p.fixa)} />; } }));
vi.mock('./TokenAnimado3D', () => ({ default: (p) => { h.tokens.push(p); return null; } }));
vi.mock('./ControleDeCamera3D', () => ({ default: () => null }));
vi.mock('./EfeitosArremesso3D', () => ({ default: () => null }));
vi.mock('./MovimentoPorTeclado3D', () => ({ default: () => null }));
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }) => <div data-testid="canvas">{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div>, Line: () => null }));

beforeEach(() => { localStorage.clear(); });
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


const botaoAjuda = () => screen.getByRole('button', { name: 'Controles do mapa 3D' });
const cartao = () => screen.queryByRole('region', { name: 'Controles do mapa 3D' });
const visto = () => localStorage.getItem('rpgAjuda3D_vista');

describe('Tabuleiro3D - dica de controles', () => {
    it('abre sozinha com localStorage vazio e ainda não marca como vista', () => {
        montar();
        expect(cartao()).not.toBeNull();
        expect(botaoAjuda().getAttribute('aria-pressed')).toBe('true');
        expect(visto()).toBeNull();
    });
    it('não abre quando a versão guardada confere', () => {
        localStorage.setItem('rpgAjuda3D_vista', VERSAO_DA_AJUDA);
        montar();
        expect(cartao()).toBeNull();
        expect(botaoAjuda().getAttribute('aria-pressed')).toBe('false');
    });
    it('versão antiga abre de novo', () => {
        localStorage.setItem('rpgAjuda3D_vista', '0');
        montar();
        expect(cartao()).not.toBeNull();
    });
    it('❔ aberta fecha e marca como vista; fechada abre sem marcar', () => {
        montar();
        fireEvent.click(botaoAjuda());
        expect(cartao()).toBeNull();
        expect(visto()).toBe(VERSAO_DA_AJUDA);
        fireEvent.click(botaoAjuda());
        expect(cartao()).not.toBeNull();
        expect(botaoAjuda().getAttribute('aria-pressed')).toBe('true');
    });
    it('Entendi fecha e marca como vista', () => {
        montar();
        fireEvent.click(screen.getByRole('button', { name: 'Entendi' }));
        expect(cartao()).toBeNull();
        expect(visto()).toBe(VERSAO_DA_AJUDA);
    });
    it('Esc fecha o cartão e marca como vista', () => {
        montar();
        pressionar('Escape');
        expect(cartao()).toBeNull();
        expect(visto()).toBe(VERSAO_DA_AJUDA);
    });
    it('sem personagem (focoNome inexistente) o cartão não tem "Andar e voar"', () => {
        montar({ focoNome: 'Fantasma' });
        expect(cartao()).not.toBeNull();
        expect(screen.queryByText(/Andar e voar/)).toBeNull();
    });
    it('com o cartão aberto, R ainda liga a régua depois de pointerdown no tabuleiro', () => {
        montar();
        expect(cartao()).not.toBeNull();
        fireEvent.pointerDown(screen.getByTestId('canvas'));
        pressionar('KeyR');
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('true');
        expect(cartao()).not.toBeNull();
        pressionar('KeyR');
        expect(botaoRegua().getAttribute('aria-pressed')).toBe('false');
    });
    it('localStorage lançando erro não quebra e não abre', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('x'); });
        montar();
        expect(cartao()).toBeNull();
    });
});
