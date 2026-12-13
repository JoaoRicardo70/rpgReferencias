import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({ useMapaForm: () => ctxMock.valor }));
vi.mock('../../core/altitudeNoMapa', () => ({ textoDoBotaoDeVoo: (v) => `Voar ${v.para}` }));

import useStore from '../../stores/useStore';
import MapaPalco3D, { BarraTelaCheia3D } from './MapaPalco3D';

const montar = (props = {}) => render(
    <MapaPalco3D avisos={<div data-testid="aviso">aviso</div>} {...props}>
        <div data-testid="tabuleiro">tab</div>
    </MapaPalco3D>
);
const esc = (alvo = document.body, init = {}) => fireEvent.keyDown(alvo, { key: 'Escape', ...init });

beforeEach(() => {
    useStore.setState({ telaCheia3D: false, abaAtiva: 'aba-mapa' });
    ctxMock.valor = { cenaAtual: { nome: 'Floresta' }, altitudeInput: '5', setAltitudeInput: vi.fn(), vooAqui: null, voarAqui: null, setModo3D: vi.fn(), nomeMovimento: '', meuNome: 'Ana' };
});
afterEach(() => { cleanup(); document.body.innerHTML = ''; document.body.className = ''; });

describe('MapaPalco3D - na pagina', () => {
    it('renderiza palco, tabuleiro, avisos e botao de tela cheia; sem portal nem classe no body', () => {
        const { container } = montar();
        expect(container.querySelector('.mapa-3d-palco')).toBeTruthy();
        expect(container.querySelector('[data-testid="tabuleiro"]')).toBeTruthy();
        expect(screen.getByTestId('aviso')).toBeTruthy();
        expect(screen.getByText(/Tela cheia/)).toBeTruthy();
        expect(document.querySelector('.mapa-3d-tela-cheia')).toBeNull();
        expect(document.body.classList.contains('tela-cheia-3d-ativa')).toBe(false);
    });
    it('Esc na pagina nao faz nada', () => {
        montar();
        esc();
        expect(useStore.getState().telaCheia3D).toBe(false);
    });
});

describe('MapaPalco3D - tela cheia', () => {
    it('o botao entra: portal no body, barra, avisos e classe no body', () => {
        const { container } = montar();
        fireEvent.click(screen.getByText(/Tela cheia/));
        expect(useStore.getState().telaCheia3D).toBe(true);
        const camada = document.body.querySelector(':scope > .mapa-3d-tela-cheia');
        expect(camada).toBeTruthy();
        expect(container.querySelector('.mapa-3d-palco')).toBeNull();
        expect(camada.querySelector('[data-testid="tabuleiro"]')).toBeTruthy();
        expect(camada.querySelector('.mapa-3d-barra')).toBeTruthy();
        expect(camada.querySelector('.mapa-3d-avisos [data-testid="aviso"]')).toBeTruthy();
        expect(document.body.classList.contains('tela-cheia-3d-ativa')).toBe(true);
    });
    it('o botao Sair volta para a pagina e tira a classe do body', () => {
        montar();
        fireEvent.click(screen.getByText(/Tela cheia/));
        fireEvent.click(screen.getByLabelText('Sair da tela cheia'));
        expect(useStore.getState().telaCheia3D).toBe(false);
        expect(document.querySelector('.mapa-3d-tela-cheia')).toBeNull();
        expect(document.querySelector('.mapa-3d-palco')).toBeTruthy();
        expect(document.body.classList.contains('tela-cheia-3d-ativa')).toBe(false);
    });
    it('alternar nao desmonta o palco: o flag continua true (o efeito de desmontagem nao dispara)', () => {
        montar();
        fireEvent.click(screen.getByText(/Tela cheia/));
        // se o cleanup de unmount tivesse rodado na troca, o flag teria voltado a false
        expect(useStore.getState().telaCheia3D).toBe(true);
        expect(document.querySelector('.mapa-3d-tela-cheia')).toBeTruthy();
    });
    it('desmontar o palco (saiu do 3D) zera o flag e a classe do body', () => {
        const { unmount } = montar();
        fireEvent.click(screen.getByText(/Tela cheia/));
        unmount();
        expect(useStore.getState().telaCheia3D).toBe(false);
        expect(document.body.classList.contains('tela-cheia-3d-ativa')).toBe(false);
        expect(document.querySelector('.mapa-3d-tela-cheia')).toBeNull();
    });
    it('sair da aba do Mapa encerra a tela cheia (o Mapa fica montado escondido)', () => {
        montar();
        fireEvent.click(screen.getByText(/Tela cheia/));
        act(() => { useStore.setState({ abaAtiva: 'aba-ficha' }); });
        expect(useStore.getState().telaCheia3D).toBe(false);
        expect(document.querySelector('.mapa-3d-tela-cheia')).toBeNull();
        expect(document.body.classList.contains('tela-cheia-3d-ativa')).toBe(false);
    });
    it('flag antigo true fora da aba do Mapa nao abre portal e e zerado', () => {
        useStore.setState({ telaCheia3D: true, abaAtiva: 'aba-ficha' });
        montar();
        expect(document.querySelector('.mapa-3d-tela-cheia')).toBeNull();
        expect(useStore.getState().telaCheia3D).toBe(false);
    });
});

describe('MapaPalco3D - Esc', () => {
    const entrar = () => { montar(); fireEvent.click(screen.getByText(/Tela cheia/)); };

    it('Esc sai da tela cheia', () => {
        entrar();
        esc();
        expect(useStore.getState().telaCheia3D).toBe(false);
        expect(document.querySelector('.mapa-3d-tela-cheia')).toBeNull();
    });
    it('ignora outras teclas', () => {
        entrar();
        fireEvent.keyDown(document.body, { key: 'Enter' });
        expect(useStore.getState().telaCheia3D).toBe(true);
    });
    it('ignora Esc com campo de texto focado (input da barra)', () => {
        entrar();
        const z = screen.getByLabelText('Altitude em metros');
        z.focus();
        esc(z);
        expect(useStore.getState().telaCheia3D).toBe(true);
    });
    it('ignora Esc vindo de textarea e select', () => {
        entrar();
        const ta = document.createElement('textarea'); document.body.appendChild(ta);
        const sel = document.createElement('select'); document.body.appendChild(sel);
        esc(ta); esc(sel);
        expect(useStore.getState().telaCheia3D).toBe(true);
    });
    it('ignora Esc ja tratado (defaultPrevented)', () => {
        entrar();
        const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        ev.preventDefault();
        document.body.dispatchEvent(ev);
        expect(useStore.getState().telaCheia3D).toBe(true);
    });
    it('ignora Esc com um dialogo modal, o Livro, a gaveta da Sexta aberta ou a barra de confirmacao', () => {
        const casos = [
            () => { const d = document.createElement('div'); d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); return d; },
            () => { const d = document.createElement('div'); d.className = 'livro-entidade-fundo'; return d; },
            () => { const d = document.createElement('aside'); d.className = 'sexta-gaveta'; return d; },
        ];
        for (const criar of casos) {
            cleanup(); document.body.innerHTML = '';
            useStore.setState({ telaCheia3D: false });
            entrar();
            const el = criar(); document.body.appendChild(el);
            esc();
            expect(useStore.getState().telaCheia3D).toBe(true);
            el.remove();
            esc();
            expect(useStore.getState().telaCheia3D).toBe(false);
        }
    });
    it('na 1a pessoa o Esc e da camera; nas outras cameras sai da tela cheia', () => {
        entrar();
        const barra = document.createElement('div'); barra.className = 'camera3d-barra'; barra.dataset.modo = 'primeira';
        document.querySelector('.mapa-3d-tela-cheia').appendChild(barra);
        esc();
        expect(useStore.getState().telaCheia3D).toBe(true);
        barra.dataset.modo = 'seguir';
        esc();
        expect(useStore.getState().telaCheia3D).toBe(false);
    });
    it('uma janela da Sexta aberta fica com o Esc', () => {
        entrar();
        const d = document.createElement('div'); d.className = 'sexta-modal-fundo'; document.body.appendChild(d);
        esc();
        expect(useStore.getState().telaCheia3D).toBe(true);
    });
    it('gaveta da Sexta escondida (hidden) nao bloqueia o Esc', () => {
        entrar();
        const d = document.createElement('aside'); d.className = 'sexta-gaveta'; d.hidden = true; document.body.appendChild(d);
        esc();
        expect(useStore.getState().telaCheia3D).toBe(false);
    });
    it('ignora Esc com a barra de confirmacao de movimento (alertdialog) dentro da camada', () => {
        montar({ avisos: <div role="alertdialog" aria-label="Confirmar movimento">ok?</div> });
        fireEvent.click(screen.getByText(/Tela cheia/));
        esc();
        expect(useStore.getState().telaCheia3D).toBe(true);
    });
});

describe('BarraTelaCheia3D', () => {
    it('mostra a cena, o Z e chama setAltitudeInput; Enter voa quando ha voarAqui', () => {
        const voarAqui = vi.fn();
        ctxMock.valor = { ...ctxMock.valor, voarAqui, vooAqui: { de: 0, para: 5 }, nomeMovimento: 'Orc' };
        render(<BarraTelaCheia3D aoSair={vi.fn()} />);
        expect(screen.getByText(/Floresta/)).toBeTruthy();
        const z = screen.getByLabelText('Altitude em metros');
        fireEvent.change(z, { target: { value: '9' } });
        expect(ctxMock.valor.setAltitudeInput).toHaveBeenCalledWith('9');
        fireEvent.keyDown(z, { key: 'Enter' });
        expect(voarAqui).toHaveBeenCalledTimes(1);
        fireEvent.click(screen.getByText('Voar 5'));
        expect(voarAqui).toHaveBeenCalledTimes(2);
    });
    it('sem vooAqui nao ha botao de voo; sem cena usa "Cena"', () => {
        ctxMock.valor = { ...ctxMock.valor, cenaAtual: null };
        render(<BarraTelaCheia3D aoSair={vi.fn()} />);
        expect(screen.getByText(/Cena/)).toBeTruthy();
        expect(screen.queryByText(/Voar/)).toBeNull();
    });
    it('Enter sem voarAqui nao quebra', () => {
        render(<BarraTelaCheia3D aoSair={vi.fn()} />);
        expect(() => fireEvent.keyDown(screen.getByLabelText('Altitude em metros'), { key: 'Enter' })).not.toThrow();
    });
    it('botao 2D sai da tela cheia e chama setModo3D(false)', () => {
        const aoSair = vi.fn();
        render(<BarraTelaCheia3D aoSair={aoSair} />);
        fireEvent.click(screen.getByText(/2D/));
        expect(aoSair).toHaveBeenCalledTimes(1);
        expect(ctxMock.valor.setModo3D).toHaveBeenCalledWith(false);
    });
    it('sem setModo3D nao ha botao 2D; Sair chama aoSair', () => {
        const aoSair = vi.fn();
        ctxMock.valor = { ...ctxMock.valor, setModo3D: undefined };
        render(<BarraTelaCheia3D aoSair={aoSair} />);
        expect(screen.queryByText(/2D/)).toBeNull();
        fireEvent.click(screen.getByLabelText('Sair da tela cheia'));
        expect(aoSair).toHaveBeenCalledTimes(1);
    });
    it('sem contexto renderiza nada', () => {
        ctxMock.valor = null;
        const { container } = render(<BarraTelaCheia3D aoSair={vi.fn()} />);
        expect(container.firstChild).toBeNull();
    });
});

describe('MapaPalco3D - lugar da barra de acoes (HUD 3D c)', () => {
    it('o div do lugar so existe na tela cheia', () => {
        montar();
        expect(document.getElementById('mapa-3d-hud-baixo')).toBeNull();
        fireEvent.click(screen.getByText(/Tela cheia/));
        const lugar = document.getElementById('mapa-3d-hud-baixo');
        expect(lugar).toBeTruthy();
        expect(lugar.classList.contains('mapa-3d-hud-baixo')).toBe(true);
        expect(lugar.closest('.mapa-3d-tela-cheia')).toBeTruthy();
        expect(lugar.innerHTML).toBe('');
        fireEvent.click(screen.getByLabelText('Sair da tela cheia'));
        expect(document.getElementById('mapa-3d-hud-baixo')).toBeNull();
    });
});

describe('MapaPalco3D - Esc com slot da barra de acoes fixado', () => {
    it('nao sai da tela cheia enquanto ha .mapa-3d-hotbar-slot.fixado; sai depois que some', () => {
        montar();
        fireEvent.click(screen.getByText(/Tela cheia/));
        const fixado = document.createElement('button');
        fixado.className = 'mapa-3d-hotbar-slot fixado';
        document.body.appendChild(fixado);
        esc();
        expect(useStore.getState().telaCheia3D).toBe(true);
        fixado.remove();
        esc();
        expect(useStore.getState().telaCheia3D).toBe(false);
    });
    it('slot sem .fixado nao segura o Esc', () => {
        montar();
        fireEvent.click(screen.getByText(/Tela cheia/));
        const slot = document.createElement('button');
        slot.className = 'mapa-3d-hotbar-slot';
        document.body.appendChild(slot);
        esc();
        expect(useStore.getState().telaCheia3D).toBe(false);
    });
});

describe('MapaPalco3D - Esc com painel de opcoes da barra de acoes aberto', () => {
    it('nao sai da tela cheia enquanto ha .mapa-3d-hotbar-opcoes; sai depois que some', () => {
        montar();
        fireEvent.click(screen.getByText(/Tela cheia/));
        const opcoes = document.createElement('div');
        opcoes.className = 'mapa-3d-hotbar-opcoes';
        document.body.appendChild(opcoes);
        esc();
        expect(useStore.getState().telaCheia3D).toBe(true);
        opcoes.remove();
        esc();
        expect(useStore.getState().telaCheia3D).toBe(false);
    });
});
