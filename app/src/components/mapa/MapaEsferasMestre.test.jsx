import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const ctxMock = { valor: null };
const pedidosMock = { n: 0 };
vi.mock('./MapaFormContext', () => ({ useMapaForm: () => ctxMock.valor }));
vi.mock('./MapaFerramentasMestre', () => ({
    MapaMestreGavetaTokens: () => <div data-testid="gaveta" />,
    MapaMestreGerenciadorZonas: () => <div data-testid="zonas" />,
    MapaMestreGerenciadorCenas: () => <div data-testid="gerenciador-cenas" />,
    MapaMestreCenaVisualizada: () => <div data-testid="cena-visualizada" />,
    MapaMestreRPToggle: () => <div data-testid="rp-toggle" />,
    MapaMestreDanoRapido: () => <div data-testid="dano-rapido" />,
}));
vi.mock('./MapaAcessoFichas', () => ({ MapaPainelFichas: () => <div data-testid="fichas" /> }));
vi.mock('./FerramentasEstruturas', () => ({
    PainelEstruturas3D: () => <div data-testid="estruturas" />,
    pedidosParaOMestre: () => Array.from({ length: pedidosMock.n }, (_, i) => ({ id: i })),
}));
vi.mock('../feed/FeedCombate', () => ({ default: () => <div data-testid="feed-combate" /> }));
vi.mock('../../services/empurrao', () => ({ gravarNoCenario: vi.fn() }));

import useStore from '../../stores/useStore';
import { gravarNoCenario } from '../../services/empurrao';
import MapaEsferasMestre3D, { VisibilidadeDosTokens, CombateDoMestre } from './MapaEsferasMestre';
import { ESFERAS_MESTRE } from '../../core/esferasMestre';

const base = (extra = {}) => ({
    isMestre: true, isModoRP: false, mestreVendoRP: false, cenaRenderId: 'c1',
    jogadores: { Zeca: { posicoes: { c1: {} } }, Ana: { posicoes: { c1: {} } }, Fora: { posicoes: { c2: {} } } },
    combateAtivo: false, rodadaAtual: 1, ordemIniciativa: [], iniciarCombate: vi.fn(), encerrarCombate: vi.fn(), avancarTurno: vi.fn(), jogadorDaVez: null,
    ...extra,
});
const orb = (nome) => screen.getByRole('button', { name: new RegExp(`^${nome}`) });

beforeEach(() => {
    vi.clearAllMocks();
    pedidosMock.n = 0;
    ctxMock.valor = base();
    act(() => { useStore.setState({ cenario: { ativa: 'c1' } }); });
});
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

describe('MapaEsferasMestre3D', () => {
    it('nao renderiza para nao-Mestre nem sem contexto', () => {
        ctxMock.valor = base({ isMestre: false });
        const { container, rerender } = render(<MapaEsferasMestre3D />);
        expect(container.innerHTML).toBe('');
        ctxMock.valor = null;
        rerender(<MapaEsferasMestre3D />);
        expect(container.innerHTML).toBe('');
    });
    it('Mestre ve 7 esferas com aria-label, fechadas', () => {
        render(<MapaEsferasMestre3D />);
        ESFERAS_MESTRE.forEach(e => {
            const b = screen.getByRole('button', { name: e.nome });
            expect(b.getAttribute('aria-expanded')).toBe('false');
            expect(b.hasAttribute('aria-controls')).toBe(false);
        });
        expect(document.querySelector('.mapa-3d-esfera-painel')).toBeNull();
    });
    it('clicar abre o painel, aria-controls so na aberta, foco no fechar', () => {
        render(<MapaEsferasMestre3D />);
        fireEvent.click(orb('NPCs'));
        const b = orb('NPCs');
        expect(b.getAttribute('aria-expanded')).toBe('true');
        expect(b.getAttribute('aria-controls')).toBe('mapa-3d-esfera-painel');
        expect(document.getElementById('mapa-3d-esfera-painel')).toBeTruthy();
        expect(screen.getAllByRole('button').filter(x => x.hasAttribute('aria-controls'))).toHaveLength(1);
        expect(document.activeElement).toBe(screen.getByLabelText('Fechar NPCs e monstros'));
        expect(screen.getByTestId('gaveta')).toBeTruthy();
        expect(screen.getByTestId('fichas')).toBeTruthy();
    });
    it('clicar na mesma fecha e devolve o foco a esfera', () => {
        render(<MapaEsferasMestre3D />);
        fireEvent.click(orb('Cenas'));
        fireEvent.click(orb('Cenas'));
        expect(document.querySelector('.mapa-3d-esfera-painel')).toBeNull();
        expect(orb('Cenas').getAttribute('aria-expanded')).toBe('false');
    });
    it('botao fechar fecha e devolve o foco a esfera', () => {
        render(<MapaEsferasMestre3D />);
        fireEvent.click(orb('Cenas'));
        fireEvent.click(screen.getByLabelText('Fechar Cenas'));
        expect(document.querySelector('.mapa-3d-esfera-painel')).toBeNull();
        expect(document.activeElement).toBe(orb('Cenas'));
    });
    it('clicar em outra esfera troca o painel', () => {
        render(<MapaEsferasMestre3D />);
        fireEvent.click(orb('NPCs'));
        fireEvent.click(orb('Efeitos'));
        expect(screen.getByTestId('zonas')).toBeTruthy();
        expect(screen.queryByTestId('gaveta')).toBeNull();
        expect(orb('NPCs').getAttribute('aria-expanded')).toBe('false');
    });
    it('cada esfera mostra seu conteudo', () => {
        render(<MapaEsferasMestre3D />);
        fireEvent.click(orb('Estruturas')); expect(screen.getByTestId('estruturas')).toBeTruthy();
        fireEvent.click(orb('Cenas')); expect(screen.getByTestId('cena-visualizada')).toBeTruthy(); expect(screen.getByTestId('gerenciador-cenas')).toBeTruthy();
        fireEvent.click(orb('Visibilidade')); expect(screen.getByTestId('rp-toggle')).toBeTruthy();
        fireEvent.click(orb('Combate')); expect(screen.getByTestId('dano-rapido')).toBeTruthy();
    });

    it('esfera Feed de combate mostra o FeedCombate', () => {
        render(<MapaEsferasMestre3D />);
        fireEvent.click(orb('Feed de combate'));
        expect(screen.getByTestId('feed-combate')).toBeTruthy();
        expect(document.querySelector('.mapa-3d-feed-corpo')).toBeTruthy();
        expect(screen.queryByTestId('gaveta')).toBeNull();
    });

    describe('Esc', () => {
        const aberto = () => { render(<MapaEsferasMestre3D />); fireEvent.click(orb('NPCs')); };
        it('fecha o painel e chama preventDefault', () => {
            aberto();
            const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
            act(() => { document.body.dispatchEvent(ev); });
            expect(ev.defaultPrevented).toBe(true);
            expect(document.querySelector('.mapa-3d-esfera-painel')).toBeNull();
            expect(document.activeElement).toBe(orb('NPCs'));
        });
        it('outras teclas nao fecham', () => {
            aberto();
            fireEvent.keyDown(document.body, { key: 'Enter' });
            expect(document.querySelector('.mapa-3d-esfera-painel')).toBeTruthy();
        });
        it('ignora com dialog modal aberto', () => {
            aberto();
            const d = document.createElement('div'); d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); document.body.appendChild(d);
            const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
            act(() => { document.body.dispatchEvent(ev); });
            expect(ev.defaultPrevented).toBe(false);
            expect(document.querySelector('.mapa-3d-esfera-painel')).toBeTruthy();
        });
        it('ignora com o painel de opcoes da barra de acoes (.mapa-3d-hotbar-opcoes) aberto', () => {
            aberto();
            const d = document.createElement('div'); d.className = 'mapa-3d-hotbar-opcoes'; document.body.appendChild(d);
            const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
            act(() => { document.body.dispatchEvent(ev); });
            expect(ev.defaultPrevented).toBe(false);
            expect(document.querySelector('.mapa-3d-esfera-painel')).toBeTruthy();
            d.remove();
            fireEvent.keyDown(document.body, { key: 'Escape' });
            expect(document.querySelector('.mapa-3d-esfera-painel')).toBeNull();
        });
        it('ignora com slot fixado da barra de acoes; slot sem .fixado nao bloqueia', () => {
            aberto();
            const d = document.createElement('button'); d.className = 'mapa-3d-hotbar-slot'; document.body.appendChild(d);
            d.className = 'mapa-3d-hotbar-slot fixado';
            fireEvent.keyDown(document.body, { key: 'Escape' });
            expect(document.querySelector('.mapa-3d-esfera-painel')).toBeTruthy();
            d.className = 'mapa-3d-hotbar-slot';
            fireEvent.keyDown(document.body, { key: 'Escape' });
            expect(document.querySelector('.mapa-3d-esfera-painel')).toBeNull();
        });
        it('dialog sem aria-modal nao bloqueia', () => {
            aberto();
            const d = document.createElement('div'); d.setAttribute('role', 'dialog'); document.body.appendChild(d);
            fireEvent.keyDown(document.body, { key: 'Escape' });
            expect(document.querySelector('.mapa-3d-esfera-painel')).toBeNull();
        });
        it('ignora com alertdialog dentro da tela cheia', () => {
            aberto();
            const tela = document.createElement('div'); tela.className = 'mapa-3d-tela-cheia';
            const a = document.createElement('div'); a.setAttribute('role', 'alertdialog'); tela.appendChild(a); document.body.appendChild(tela);
            fireEvent.keyDown(document.body, { key: 'Escape' });
            expect(document.querySelector('.mapa-3d-esfera-painel')).toBeTruthy();
        });
        it('alertdialog fora da tela cheia nao bloqueia', () => {
            aberto();
            const a = document.createElement('div'); a.setAttribute('role', 'alertdialog'); document.body.appendChild(a);
            fireEvent.keyDown(document.body, { key: 'Escape' });
            expect(document.querySelector('.mapa-3d-esfera-painel')).toBeNull();
        });
        it('ignora quando o alvo e input/textarea/select', () => {
            aberto();
            for (const tag of ['input', 'textarea', 'select']) {
                const el = document.createElement(tag); document.body.appendChild(el);
                fireEvent.keyDown(el, { key: 'Escape' });
                expect(document.querySelector('.mapa-3d-esfera-painel')).toBeTruthy();
            }
        });
        it('sem painel aberto nao mexe no evento', () => {
            render(<MapaEsferasMestre3D />);
            const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
            document.body.dispatchEvent(ev);
            expect(ev.defaultPrevented).toBe(false);
        });
        it('remove o listener ao desmontar', () => {
            const { unmount } = render(<MapaEsferasMestre3D />);
            fireEvent.click(orb('NPCs'));
            unmount();
            const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
            document.body.dispatchEvent(ev);
            expect(ev.defaultPrevented).toBe(false);
        });
    });

    describe('aviso de empurroes', () => {
        it('sem pedidos nao ha badge', () => {
            render(<MapaEsferasMestre3D />);
            expect(document.querySelector('.mapa-3d-esfera-aviso')).toBeNull();
        });
        it('badge com a contagem so na esfera Estruturas', () => {
            pedidosMock.n = 3;
            render(<MapaEsferasMestre3D />);
            const avisos = document.querySelectorAll('.mapa-3d-esfera-aviso');
            expect(avisos).toHaveLength(1);
            expect(avisos[0].textContent).toBe('3');
            expect(avisos[0].closest('button').getAttribute('aria-label')).toContain('3 empurrão(ões) esperando');
            expect(avisos[0].closest('button').className).toContain('esfera-estruturas');
        });
    });

    describe('modo Taverna', () => {
        beforeEach(() => { ctxMock.valor = base({ isModoRP: true, mestreVendoRP: false }); });
        it('Visibilidade mostra so o toggle de RP', () => {
            render(<MapaEsferasMestre3D />);
            fireEvent.click(orb('Visibilidade'));
            expect(screen.getByTestId('rp-toggle')).toBeTruthy();
            expect(screen.queryByText('Esconder')).toBeNull();
            expect(screen.queryByText('Ninguém nesta cena ainda.')).toBeNull();
        });
        it.each(['NPCs', 'Efeitos', 'Estruturas', 'Cenas', 'Combate'])('%s mostra aviso e nenhuma ferramenta', (nome) => {
            render(<MapaEsferasMestre3D />);
            fireEvent.click(orb(nome));
            expect(document.querySelector('.mapa-3d-esfera-vazio').textContent).toContain('Taverna');
            expect(screen.queryByTestId('rp-toggle')).toBeNull();
            expect(screen.queryByTestId('gaveta')).toBeNull();
            expect(screen.queryByTestId('estruturas')).toBeNull();
            expect(screen.queryByTestId('dano-rapido')).toBeNull();
        });
        it('a esfera do feed mostra o FeedCombate tambem na Taverna', () => {
            render(<MapaEsferasMestre3D />);
            fireEvent.click(orb('Feed de combate'));
            expect(screen.getByTestId('feed-combate')).toBeTruthy();
            expect(document.querySelector('.mapa-3d-esfera-vazio')).toBeNull();
        });
        it('espiando (mestreVendoRP) libera as ferramentas', () => {
            ctxMock.valor = base({ isModoRP: true, mestreVendoRP: true });
            render(<MapaEsferasMestre3D />);
            fireEvent.click(orb('NPCs'));
            expect(screen.getByTestId('gaveta')).toBeTruthy();
        });
    });
});

describe('VisibilidadeDosTokens', () => {
    it('lista so quem esta na cena, em ordem', () => {
        render(<VisibilidadeDosTokens />);
        const itens = screen.getAllByRole('listitem').map(li => li.textContent);
        expect(itens).toHaveLength(2);
        expect(itens[0]).toContain('Ana');
        expect(itens[1]).toContain('Zeca');
    });
    it('nada na cena mostra mensagem', () => {
        ctxMock.valor = base({ jogadores: {} });
        render(<VisibilidadeDosTokens />);
        expect(screen.getByText('Ninguém nesta cena ainda.')).toBeTruthy();
    });
    it('nao-Mestre nao renderiza', () => {
        ctxMock.valor = base({ isMestre: false });
        const { container } = render(<VisibilidadeDosTokens />);
        expect(container.innerHTML).toBe('');
    });
    it('esconder grava a lista com o nome', () => {
        render(<VisibilidadeDosTokens />);
        fireEvent.click(screen.getAllByRole('button', { name: 'Esconder' })[0]);
        expect(gravarNoCenario).toHaveBeenCalledWith({ tokensOcultos: ['Ana'] });
    });
    it('acrescenta aos ja ocultos lendo o estado atual', () => {
        act(() => { useStore.setState({ cenario: { ativa: 'c1', tokensOcultos: ['Zeca'] } }); });
        render(<VisibilidadeDosTokens />);
        fireEvent.click(screen.getByText('Esconder'));
        expect(gravarNoCenario).toHaveBeenCalledWith({ tokensOcultos: ['Zeca', 'Ana'] });
    });
    it('mostrar o ultimo oculto grava null', () => {
        act(() => { useStore.setState({ cenario: { ativa: 'c1', tokensOcultos: ['Zeca'] } }); });
        render(<VisibilidadeDosTokens />);
        const b = screen.getByRole('button', { name: 'Mostrar' });
        expect(b.getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(b);
        expect(gravarNoCenario).toHaveBeenCalledWith({ tokensOcultos: null });
    });
});

describe('CombateDoMestre', () => {
    const passar = () => screen.getByRole('button', { name: 'Passar turno' });
    it('nao-Mestre nao renderiza', () => {
        ctxMock.valor = base({ isMestre: false });
        const { container } = render(<CombateDoMestre />);
        expect(container.innerHTML).toBe('');
    });
    it('desabilitado com combate inativo', () => {
        ctxMock.valor = base({ combateAtivo: false, ordemIniciativa: [{ nome: 'A' }] });
        render(<CombateDoMestre />);
        expect(passar().disabled).toBe(true);
    });
    it('desabilitado com combate ativo e ordem vazia ou ausente', () => {
        ctxMock.valor = base({ combateAtivo: true, ordemIniciativa: [] });
        const { rerender } = render(<CombateDoMestre />);
        expect(passar().disabled).toBe(true);
        ctxMock.valor = base({ combateAtivo: true, ordemIniciativa: undefined });
        rerender(<CombateDoMestre />);
        expect(passar().disabled).toBe(true);
    });
    it('chama avancarTurno quando ativo e com ordem', () => {
        const avancarTurno = vi.fn();
        ctxMock.valor = base({ combateAtivo: true, ordemIniciativa: [{ nome: 'A' }], avancarTurno, jogadorDaVez: { nome: 'Ana' } });
        render(<CombateDoMestre />);
        expect(passar().disabled).toBe(false);
        expect(screen.getByText('Ana')).toBeTruthy();
        fireEvent.click(passar());
        expect(avancarTurno).toHaveBeenCalledTimes(1);
    });
    it('sem jogador da vez mostra Ninguem na vez; iniciar chama iniciarCombate', () => {
        const iniciarCombate = vi.fn();
        ctxMock.valor = base({ ordemIniciativa: [{ nome: 'A' }], iniciarCombate });
        render(<CombateDoMestre />);
        expect(screen.getByText('Ninguém na vez')).toBeTruthy();
        fireEvent.click(screen.getByText(/Iniciar combate/));
        expect(iniciarCombate).toHaveBeenCalled();
    });
});
