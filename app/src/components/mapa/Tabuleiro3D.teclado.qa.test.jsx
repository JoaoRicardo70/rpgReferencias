import React from 'react';
import { render, cleanup, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import Tabuleiro3D from './Tabuleiro3D';
import useStore from '../../stores/useStore';

const h = vi.hoisted(() => ({ teclado: [] }));
vi.mock('./Relevo3D', () => ({ default: () => null }));
vi.mock('./ControleDeCamera3D', () => ({ default: (p) => <div data-testid="controle" data-modo={p.modo} data-alturas={p.alturas instanceof Map ? 'mapa' : 'x'} /> }));
vi.mock('./EfeitosArremesso3D', () => ({ default: () => null }));
vi.mock('./MovimentoPorTeclado3D', () => ({ default: (p) => { h.teclado.push(p); return <div data-testid="teclado" data-ativo={String(p.ativo)} />; } }));
vi.mock('@react-three/fiber', () => ({ Canvas: ({ children, className }) => <div data-testid="canvas" className={className}>{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Sky: () => null, Html: ({ children }) => <div>{children}</div> }));

// As teclas do 3D só valem com o Mapa na tela (core/navegacao.js > mapaEstaNaTela).
beforeEach(() => { useStore.setState({ abaAtiva: 'aba-mapa' }); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); h.teclado.length = 0; });

const TOKENS = [{ nome: 'Alice', x: 1, y: 1, z: 0, cor: '#0f0' }, { nome: 'Bruno', x: 3, y: 3, z: 0, cor: '#f00' }];
const mover = vi.fn();
const montar = (props = {}) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const el = (p) => (
        <div>
            <button data-testid="fora" type="button">fora</button>
            <Tabuleiro3D mapSize={30} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={TOKENS} focoNome="Alice" moverPorTeclado={mover} {...p} />
        </div>
    );
    const r = render(el(props));
    return { ...r, rerender: (p = {}) => r.rerender(el({ ...props, ...p })) };
};
const botao = (re) => screen.getByRole('button', { name: re });
const dica = (c) => c.querySelector('.camera3d-dica');
const ativo = () => screen.getByTestId('teclado').getAttribute('data-ativo');
const ultimo = () => h.teclado.at(-1);
const TXT_SEGUIR = 'WASD anda · Espaço sobe · Shift desce · para onde a câmera olha';
const TXT_PRIMEIRA = 'WASD anda · Espaço sobe · Shift desce · clique no tabuleiro para olhar com o mouse · Esc volta';
const TXT_CLIQUE = 'Clique no tabuleiro para andar com WASD';

describe('Tabuleiro3D - teclado: ativo só com o tabuleiro em uso', () => {
    it('Livre: inativo, sem dica', () => {
        const { container } = montar();
        expect(ativo()).toBe('false');
        expect(dica(container)).toBeNull();
    });
    it('clicar em Seguir marca em uso: ativo + dica do Seguir', () => {
        const { container } = montar();
        fireEvent.click(botao(/Seguir/));
        expect(ativo()).toBe('true');
        expect(dica(container).textContent).toBe(TXT_SEGUIR);
    });
    it('clicar em 1ª pessoa marca em uso: ativo + dica da 1ª pessoa', () => {
        const { container } = montar();
        fireEvent.click(botao(/1ª pessoa/));
        expect(ativo()).toBe('true');
        expect(dica(container).textContent).toBe(TXT_PRIMEIRA);
    });
    it('pointerdown fora do tabuleiro desativa e mostra "Clique no tabuleiro"', () => {
        const { container } = montar();
        fireEvent.click(botao(/Seguir/));
        fireEvent.pointerDown(screen.getByTestId('fora'));
        expect(ativo()).toBe('false');
        expect(dica(container).textContent).toBe(TXT_CLIQUE);
        fireEvent.pointerDown(document.body);
        expect(ativo()).toBe('false');
    });
    it('em 1ª pessoa, fora do tabuleiro também mostra "Clique no tabuleiro"', () => {
        const { container } = montar();
        fireEvent.click(botao(/1ª pessoa/));
        fireEvent.pointerDown(document.body);
        expect(dica(container).textContent).toBe(TXT_CLIQUE);
        expect(ativo()).toBe('false');
    });
    it('pointerdown dentro do tabuleiro (cena, barra) reativa', () => {
        const { container } = montar();
        fireEvent.click(botao(/Seguir/));
        fireEvent.pointerDown(document.body);
        expect(ativo()).toBe('false');
        fireEvent.pointerDown(screen.getByTestId('canvas'));
        expect(ativo()).toBe('true');
        expect(dica(container).textContent).toBe(TXT_SEGUIR);
        fireEvent.pointerDown(document.body);
        fireEvent.pointerDown(screen.getByRole('group', { name: 'Câmera do 3D' }));
        expect(ativo()).toBe('true');
    });
    it('clicar no botão de câmera depois de ter clicado fora marca em uso de novo', () => {
        montar();
        fireEvent.click(botao(/Seguir/));
        fireEvent.pointerDown(document.body);
        expect(ativo()).toBe('false');
        fireEvent.click(botao(/1ª pessoa/));
        expect(ativo()).toBe('true');
    });
    it('voltar a Livre desativa o teclado e some com a dica', () => {
        const { container } = montar();
        fireEvent.click(botao(/Seguir/));
        fireEvent.click(botao(/Livre/));
        expect(ativo()).toBe('false');
        expect(dica(container)).toBeNull();
    });
    it('sem moverPorTeclado: nunca ativo; Seguir sem dica; 1ª pessoa com a dica antiga (sem WASD)', () => {
        const { container } = montar({ moverPorTeclado: null });
        fireEvent.click(botao(/Seguir/));
        expect(ativo()).toBe('false');
        expect(dica(container)).toBeNull();
        fireEvent.click(botao(/1ª pessoa/));
        expect(ativo()).toBe('false');
        expect(dica(container).textContent).toBe('clique no tabuleiro para olhar com o mouse · Esc volta');
        fireEvent.pointerDown(document.body);
        expect(dica(container).textContent).toBe('clique no tabuleiro para olhar com o mouse · Esc volta');
    });
    it('personagem some do Mapa: volta a Livre e o teclado desliga', () => {
        const { rerender, container } = montar();
        fireEvent.click(botao(/Seguir/));
        expect(ativo()).toBe('true');
        rerender({ tokens: [TOKENS[1]] });
        expect(ativo()).toBe('false');
        expect(screen.getByTestId('controle').getAttribute('data-modo')).toBe('livre');
        expect(dica(container)).toBeNull();
    });
    it('foco fora do Mapa: botões desabilitados, teclado inativo', () => {
        montar({ focoNome: 'Fantasma' });
        expect(botao(/Seguir/).disabled).toBe(true);
        expect(ativo()).toBe('false');
    });
});

describe('Tabuleiro3D - teclado: props repassadas', () => {
    it('foco = o token do personagem; aoMover = moverPorTeclado; mapSize/escala/alturas', () => {
        montar({ intervaloDoTeclado: 0.5 });
        const p = ultimo();
        expect(p.foco).toBe(TOKENS[0]);
        expect(p.aoMover).toBe(mover);
        expect(p.mapSize).toBe(30);
        expect(p.intervalo).toBe(0.5);
        expect(p.alturas).toBeInstanceOf(Map);
        expect(p.escala).toBeGreaterThan(0);
    });
    it('sem intervaloDoTeclado, repassa undefined (o hook usa o padrão)', () => {
        montar();
        expect(ultimo().intervalo).toBeUndefined();
    });
    it('mesmo mapa de alturas vai para a câmera', () => {
        montar();
        expect(screen.getByTestId('controle').getAttribute('data-alturas')).toBe('mapa');
    });
    it('a escala da cena (metros por casa) é repassada', () => {
        montar({ cena: { escala: 2.5, unidade: 'm' } });
        expect(ultimo().escala).toBe(2.5);
    });
});

describe('Tabuleiro3D - teclado: foco do botão', () => {
    it('clique com mouse (detail>0) tira o foco do botão, para o Espaço não apertá-lo de novo', () => {
        montar();
        const b = botao(/Seguir/);
        b.focus();
        expect(document.activeElement).toBe(b);
        fireEvent.click(b, { detail: 1 });
        expect(document.activeElement).not.toBe(b);
    });
    it('ativação pelo teclado (detail 0) mantém o foco', () => {
        montar();
        const b = botao(/Seguir/);
        b.focus();
        fireEvent.click(b, { detail: 0 });
        expect(document.activeElement).toBe(b);
    });
});

describe('Tabuleiro3D - teclado: listener de documento', () => {
    it('registra pointerdown em captura e remove ao desmontar', () => {
        const add = vi.spyOn(document, 'addEventListener');
        const rem = vi.spyOn(document, 'removeEventListener');
        const { unmount } = montar();
        expect(add.mock.calls.some((c) => c[0] === 'pointerdown' && c[2] === true)).toBe(true);
        unmount();
        expect(rem.mock.calls.some((c) => c[0] === 'pointerdown' && c[2] === true)).toBe(true);
    });
    it('depois de desmontar, pointerdown não quebra', () => {
        const { unmount } = montar();
        unmount();
        expect(() => fireEvent.pointerDown(document.body)).not.toThrow();
    });
});
