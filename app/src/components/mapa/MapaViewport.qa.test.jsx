import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./Tabuleiro3D', () => ({ default: () => null }));
vi.mock('./MapaMundi', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./MapaVoz', () => ({ MapaSessaoRP: () => null }));
vi.mock('../../App', async () => {
    const R = await import('react');
    return { VoiceContext: R.createContext(null) };
});
const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({ MAP_SIZE: 30, urlSeguraParaCss: () => '', useMapaForm: () => ctxMock.valor }));

import MapaViewport from './MapaViewport';
import { MapaVisao } from './MapaGrelha';

// jsdom não tem layout: a área da janela é simulada.
let medida;
const originais = {};
beforeEach(() => {
    localStorage.clear();
    medida = { clientWidth: 900, clientHeight: 600, scrollWidth: 900, scrollHeight: 600 };
    Object.keys(medida).forEach((k) => {
        originais[k] = Object.getOwnPropertyDescriptor(HTMLElement.prototype, k);
        Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get() { return medida[k]; } });
    });
});
afterEach(() => {
    cleanup();
    Object.keys(originais).forEach((k) => {
        if (originais[k]) Object.defineProperty(HTMLElement.prototype, k, originais[k]);
        else delete HTMLElement.prototype[k];
    });
});

const clicado = vi.fn();
function Caixa({ foco, inicial = 35 }) {
    const [t, setT] = useState(inicial);
    return (
        <MapaViewport mapSize={30} tamanhoCelula={t} setTamanhoCelula={setT} foco={foco}>
            <button data-testid="casa" onClick={clicado}>{t}</button>
        </MapaViewport>
    );
}
const celula = () => Number(screen.getByTestId('casa').textContent);
const botao = (nome) => screen.getByRole('button', { name: nome });
const guardado = () => localStorage.getItem('rpg_mapa_zoom');
const janela = () => document.querySelector('.mapa-viewport-janela');
const ponteiro = (alvo, tipo, x, y) => act(() => { alvo.dispatchEvent(new MouseEvent(tipo, { bubbles: true, button: 0, clientX: x, clientY: y })); });

describe('MapaViewport', () => {
    beforeEach(() => clicado.mockClear());

    it('por padrao ajusta o mapa inteiro a area medida', () => {
        render(<Caixa />);
        expect(celula()).toBe(18);
        expect(botao('Ver o mapa inteiro').className).toContain('ativo');
    });
    it('sem medida mantem o tamanho atual', () => {
        medida.clientWidth = 0; medida.clientHeight = 0;
        render(<Caixa />);
        expect(celula()).toBe(35);
    });
    it('aproximar e afastar mudam o tamanho e guardam a escolha', () => {
        render(<Caixa />);
        fireEvent.click(botao('Aproximar'));
        expect(celula()).toBe(22);
        expect(guardado()).toBe('22');
        fireEvent.click(botao('Afastar'));
        expect(celula()).toBe(18);
        expect(guardado()).toBe('ajustar'); // voltou a caber inteiro
    });
    it('preencher a largura e voltar ao mapa inteiro', () => {
        render(<Caixa />);
        fireEvent.click(botao('Preencher a largura'));
        expect(celula()).toBe(28);
        expect(guardado()).toBe('largura');
        fireEvent.click(botao('Ver o mapa inteiro'));
        expect(celula()).toBe(18);
        expect(guardado()).toBe('ajustar');
    });
    it('restaura o zoom guardado', () => {
        localStorage.setItem('rpg_mapa_zoom', '50');
        render(<Caixa />);
        expect(celula()).toBe(50);
    });
    it('Ctrl + roda aproxima; roda sozinha nao', () => {
        render(<Caixa />);
        fireEvent.wheel(janela(), { deltaY: -100 });
        expect(celula()).toBe(18);
        fireEvent.wheel(janela(), { deltaY: -100, ctrlKey: true });
        expect(celula()).toBe(22);
    });
    it('"ir ate o meu personagem" so aparece com foco e aproxima', () => {
        render(<Caixa />);
        expect(screen.queryByRole('button', { name: 'Ir até o meu personagem' })).toBeNull();
        cleanup();
        render(<Caixa foco={{ x: 10, y: 10 }} />);
        fireEvent.click(botao('Ir até o meu personagem'));
        expect(celula()).toBe(40);
        expect(guardado()).toBe('40');
    });
    it('clique normal passa, inclusive com tremida pequena', () => {
        medida.scrollWidth = 2000;
        render(<Caixa />);
        ponteiro(screen.getByTestId('casa'), 'pointerdown', 100, 100);
        ponteiro(window, 'pointermove', 102, 101);
        ponteiro(window, 'pointerup', 102, 101);
        fireEvent.click(screen.getByTestId('casa'));
        expect(clicado).toHaveBeenCalledTimes(1);
    });
    it('o clique que encerra um arrasto e engolido, e o seguinte passa', () => {
        medida.scrollWidth = 2000;
        render(<Caixa />);
        ponteiro(screen.getByTestId('casa'), 'pointerdown', 100, 100);
        ponteiro(window, 'pointermove', 40, 100);
        expect(janela().scrollLeft).toBe(60);
        ponteiro(window, 'pointerup', 40, 100);
        fireEvent.click(screen.getByTestId('casa'));
        expect(clicado).not.toHaveBeenCalled();
        ponteiro(screen.getByTestId('casa'), 'pointerdown', 40, 100);
        ponteiro(window, 'pointerup', 40, 100);
        fireEvent.click(screen.getByTestId('casa'));
        expect(clicado).toHaveBeenCalledTimes(1);
    });
    it('mapa inteiro na tela: mexer o mouse nao engole o clique', () => {
        render(<Caixa />);
        ponteiro(screen.getByTestId('casa'), 'pointerdown', 100, 100);
        ponteiro(window, 'pointermove', 40, 100);
        ponteiro(window, 'pointerup', 40, 100);
        fireEvent.click(screen.getByTestId('casa'));
        expect(clicado).toHaveBeenCalledTimes(1);
    });
});

describe('MapaGrelha dentro da janela com zoom', () => {
    it('clicar numa casa continua chamando pedirMovimento', () => {
        const pedirMovimento = vi.fn();
        ctxMock.valor = {
            modo3D: false, tamanhoCelula: 40, setTamanhoCelula: vi.fn(), cenaAtual: { img: '' },
            cells: [{ x: 0, y: 0 }, { x: 1, y: 0 }], tokenMap: { '0,0': [{ nome: 'Alice', ficha: {} }] },
            cenaRenderId: 'default', tokens3D: [], pedirMovimento, movimentoPendente: null,
            getAvatarInfo: () => ({ img: '' }), meuNome: 'Alice', corDoJogador: () => '#fff',
            overridesCompendio: {}, cenario: {}, isMestre: false, inspecionar: vi.fn(), inspecao: null, alvoSelecionado: null,
        };
        render(<MapaVisao />);
        expect(janela().querySelector('#combat-grid')).not.toBeNull();
        expect(screen.getByRole('button', { name: 'Ir até o meu personagem' })).toBeDefined();
        fireEvent.click(document.querySelector('.map-cell[data-x="1"][data-y="0"]'));
        expect(pedirMovimento).toHaveBeenCalledWith(1, 0);
    });
});
