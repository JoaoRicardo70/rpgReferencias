import React from 'react';
import { render, screen, fireEvent, cleanup, act, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const ctxMock = { valor: null };
vi.mock('../combate/AtaqueFormContext', () => ({ useAtaqueForm: () => ctxMock.valor }));
vi.mock('../shared/useCegueira', () => ({ useNomeNaTela: () => (n) => `«${n}»` }));

import useStore from '../../stores/useStore';
import MapaHotbar3D, { BarraDeAcoes3D } from './MapaHotbar3D';
import { ID_LUGAR_HOTBAR } from '../../core/hotbar3D';

const fichaCom = (extra = {}) => ({
    ataquesElementais: [{ id: 'm1', nome: 'Bola de Fogo', elemento: 'Fogo', equipado: true, custoValor: 4, alcanceQuad: 2 }],
    inventario: [{ id: 'w1', tipo: 'arma', nome: 'Espada', dadosQtd: 1, dadosFaces: 8 }],
    ataqueConfig: { ataquesSalvos: [{ id: 's1', nome: 'Golpe Duplo', config: { poderesIds: [], magiasIds: [], armaStatusUsados: ['forca'] } }], formulasSalvas: [] },
    ...extra,
});
const muitos = (n) => Array.from({ length: n }, (_, i) => ({ id: 'm' + i, nome: 'Tec ' + i, equipado: true }));
const ctx = (ficha, extra = {}) => ({ minhaFicha: ficha, poderesAtivos: [], magiasOfensivas: [], armaEquipada: null, alvoAtaque: null, ...extra });
const slotsBotoes = () => within(document.getElementById('mapa-3d-hotbar-slots')).queryAllByRole('button');

beforeEach(() => {
    ctxMock.valor = ctx(fichaCom());
    act(() => { useStore.setState({ telaCheia3D: true, atorCombate: null }); });
});
afterEach(() => { cleanup(); document.body.innerHTML = ''; act(() => { useStore.setState({ telaCheia3D: false }); }); });

const comLugar = () => {
    const d = document.createElement('div'); d.id = ID_LUGAR_HOTBAR; document.body.appendChild(d); return d;
};

describe('MapaHotbar3D - portal', () => {
    it('nada fora da tela cheia, mesmo com o lugar existindo', () => {
        const lugar = comLugar();
        act(() => { useStore.setState({ telaCheia3D: false }); });
        render(<MapaHotbar3D />);
        expect(lugar.innerHTML).toBe('');
    });
    it('nada se o lugar nao existe', () => {
        const { container } = render(<MapaHotbar3D />);
        expect(container.innerHTML).toBe('');
        expect(document.querySelector('.mapa-3d-hotbar')).toBeNull();
    });
    it('renderiza dentro do lugar quando existe', () => {
        const lugar = comLugar();
        render(<MapaHotbar3D />);
        expect(lugar.querySelector('.mapa-3d-hotbar')).toBeTruthy();
    });
    it('aparece quando o lugar e criado depois (MutationObserver)', async () => {
        render(<MapaHotbar3D />);
        expect(document.querySelector('.mapa-3d-hotbar')).toBeNull();
        const lugar = comLugar();
        await waitFor(() => expect(lugar.querySelector('.mapa-3d-hotbar')).toBeTruthy());
    });
    it('some ao sair da tela cheia', async () => {
        const lugar = comLugar();
        render(<MapaHotbar3D />);
        expect(lugar.querySelector('.mapa-3d-hotbar')).toBeTruthy();
        act(() => { useStore.setState({ telaCheia3D: false }); });
        await waitFor(() => expect(lugar.querySelector('.mapa-3d-hotbar')).toBeNull());
    });
});

describe('BarraDeAcoes3D - conteudo', () => {
    it('nada sem contexto, sem ficha ou sem conteudo', () => {
        ctxMock.valor = null;
        const { container, rerender } = render(<BarraDeAcoes3D />);
        expect(container.innerHTML).toBe('');
        ctxMock.valor = ctx(null);
        rerender(<BarraDeAcoes3D />);
        expect(container.innerHTML).toBe('');
        ctxMock.valor = ctx({});
        rerender(<BarraDeAcoes3D />);
        expect(container.innerHTML).toBe('');
    });
    it('abas com contagens e aria-selected; comeca em Ataques', () => {
        render(<BarraDeAcoes3D />);
        const abas = screen.getAllByRole('tab');
        expect(abas).toHaveLength(5);
        expect(abas[0].textContent).toBe('Ataques 1');
        expect(abas[1].textContent).toBe('Grimório 1');
        expect(abas[3].textContent).toBe('Formas 0');
        expect(abas[0].getAttribute('aria-selected')).toBe('true');
        expect(abas[1].getAttribute('aria-selected')).toBe('false');
    });
    it('abre na primeira aba com conteudo quando Ataques esta vazia', () => {
        ctxMock.valor = ctx(fichaCom({ ataqueConfig: {} }));
        render(<BarraDeAcoes3D />);
        expect(screen.getByRole('tab', { name: /Grimório/ }).getAttribute('aria-selected')).toBe('true');
        expect(screen.getByRole('button', { name: 'Bola de Fogo' })).toBeTruthy();
    });
    it('10 slots com teclas 1..0 e placeholders vazios', () => {
        const { container } = render(<BarraDeAcoes3D />);
        const teclas = [...container.querySelectorAll('.mapa-3d-hotbar-tecla')].map(e => e.textContent);
        expect(teclas).toEqual(['1']);
        expect(container.querySelectorAll('.mapa-3d-hotbar-slot.vazio')).toHaveLength(9);
        expect(container.querySelectorAll('.mapa-3d-hotbar-slot')).toHaveLength(10);
    });
    it('teclas 1..9 e 0 com 10 itens', () => {
        ctxMock.valor = ctx({ ataquesElementais: muitos(10) });
        const { container } = render(<BarraDeAcoes3D />);
        const teclas = [...container.querySelectorAll('.mapa-3d-hotbar-tecla')].map(e => e.textContent);
        expect(teclas).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '0']);
        expect(container.querySelectorAll('.vazio')).toHaveLength(0);
    });
    it('trocar de aba mostra os itens dela, zera pagina e fecha cartao', () => {
        ctxMock.valor = ctx(fichaCom({ ataquesElementais: muitos(15) }));
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('tab', { name: /Grimório/ }));
        fireEvent.click(screen.getByLabelText('Próxima página'));
        expect(screen.getByText('Página 2 de 2')).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Tec 10' }));
        expect(screen.getByRole('tooltip')).toBeTruthy();
        fireEvent.click(screen.getByRole('tab', { name: /Armas/ }));
        expect(screen.queryByRole('tooltip')).toBeNull();
        expect(screen.queryByText(/Página/)).toBeNull();
        expect(screen.getByRole('button', { name: 'Espada' })).toBeTruthy();
        fireEvent.click(screen.getByRole('tab', { name: /Grimório/ }));
        expect(screen.getByText('Página 1 de 2')).toBeTruthy();
        expect(screen.getByRole('tab', { name: /Grimório/ }).getAttribute('aria-selected')).toBe('true');
    });
});

describe('BarraDeAcoes3D - cartao', () => {
    it('hover mostra o cartao com role tooltip e aria-describedby; sair esconde', () => {
        render(<BarraDeAcoes3D />);
        const slot = screen.getByRole('button', { name: 'Golpe Duplo' });
        expect(slot.getAttribute('aria-describedby')).toBeNull();
        fireEvent.mouseEnter(slot);
        const tip = screen.getByRole('tooltip');
        expect(tip.textContent).toContain('Golpe Duplo');
        expect(tip.textContent).toContain('Ataque salvo');
        expect(slot.getAttribute('aria-describedby')).toBe(tip.id);
        fireEvent.mouseLeave(slot);
        expect(screen.queryByRole('tooltip')).toBeNull();
    });
    it('foco abre e blur fecha', () => {
        render(<BarraDeAcoes3D />);
        const slot = screen.getByRole('button', { name: 'Golpe Duplo' });
        fireEvent.focus(slot);
        expect(screen.getByRole('tooltip')).toBeTruthy();
        fireEvent.blur(slot);
        expect(screen.queryByRole('tooltip')).toBeNull();
    });
    it('clique fixa (aria-pressed) e o cartao permanece apos sair; segundo clique desfixa', () => {
        render(<BarraDeAcoes3D />);
        const slot = screen.getByRole('button', { name: 'Golpe Duplo' });
        expect(slot.getAttribute('aria-pressed')).toBe('false');
        fireEvent.mouseEnter(slot);
        fireEvent.click(slot);
        expect(slot.getAttribute('aria-pressed')).toBe('true');
        expect(slot.className).toContain('fixado');
        fireEvent.mouseLeave(slot);
        expect(screen.getByRole('tooltip')).toBeTruthy();
        fireEvent.click(slot);
        expect(slot.getAttribute('aria-pressed')).toBe('false');
        expect(screen.queryByRole('tooltip')).toBeNull();
    });
    it('mostrar o cartao de outro slot por hover tem prioridade sobre o fixado', () => {
        ctxMock.valor = ctx({ ataquesElementais: muitos(2) });
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Tec 0' }));
        fireEvent.mouseEnter(screen.getByRole('button', { name: 'Tec 1' }));
        expect(screen.getByRole('tooltip').textContent).toContain('Tec 1');
    });
    it('linha de alvo: com alvo (nome mascarado) e sem alvo', () => {
        ctxMock.valor = ctx(fichaCom(), { alvoAtaque: { nome: 'Goblin' } });
        const { rerender } = render(<BarraDeAcoes3D />);
        fireEvent.mouseEnter(screen.getByRole('button', { name: 'Golpe Duplo' }));
        expect(screen.getByRole('tooltip').textContent).toContain('Alvo: «Goblin»');
        ctxMock.valor = ctx(fichaCom(), { alvoAtaque: null });
        rerender(<BarraDeAcoes3D />);
        expect(screen.getByRole('tooltip').textContent).toContain('Sem alvo escolhido');
    });
    it('tecnica tambem mostra alvo; arma nao', () => {
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('tab', { name: /Grimório/ }));
        fireEvent.mouseEnter(screen.getByRole('button', { name: 'Bola de Fogo' }));
        expect(screen.getByRole('tooltip').textContent).toContain('Sem alvo escolhido');
        expect(screen.getByRole('tooltip').textContent).toContain('ligada');
        fireEvent.click(screen.getByRole('tab', { name: /Armas/ }));
        fireEvent.mouseEnter(screen.getByRole('button', { name: 'Espada' }));
        expect(screen.getByRole('tooltip').textContent).not.toContain('alvo');
        expect(screen.getByRole('tooltip').textContent).toContain('Dano 1d8');
    });
    it('aviso aparece no cartao e marcador ! no slot', () => {
        ctxMock.valor = ctx(fichaCom({ ataquesElementais: [{ id: 'z', nome: 'Solta' }] }));
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('tab', { name: /Grimório/ }));
        const slot = screen.getByRole('button', { name: 'Solta' });
        expect(slot.textContent).toContain('!');
        fireEvent.mouseEnter(slot);
        expect(screen.getByRole('tooltip').textContent).toContain('Não memorizada');
    });
});

describe('BarraDeAcoes3D - paginas', () => {
    it('sem botoes de pagina com ate 10 itens', () => {
        render(<BarraDeAcoes3D />);
        expect(screen.queryByLabelText('Próxima página')).toBeNull();
        expect(screen.queryByText(/Página \d/)).toBeNull();
    });
    it('com 23 itens: navega, desabilita nos limites e mostra Pagina X de Y', () => {
        ctxMock.valor = ctx({ ataquesElementais: muitos(23) });
        render(<BarraDeAcoes3D />);
        const ant = screen.getByLabelText('Página anterior');
        const prox = screen.getByLabelText('Próxima página');
        expect(screen.getByText('Página 1 de 3')).toBeTruthy();
        expect(ant.disabled).toBe(true);
        expect(prox.disabled).toBe(false);
        expect(slotsBotoes()).toHaveLength(10);
        fireEvent.click(prox);
        expect(screen.getByText('Página 2 de 3')).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Tec 10' })).toBeTruthy();
        fireEvent.click(prox);
        expect(screen.getByText('Página 3 de 3')).toBeTruthy();
        expect(prox.disabled).toBe(true);
        expect(slotsBotoes()).toHaveLength(3);
        expect(document.querySelectorAll('.mapa-3d-hotbar-slot.vazio')).toHaveLength(7);
        fireEvent.click(ant);
        expect(screen.getByText('Página 2 de 3')).toBeTruthy();
    });
    it('se itens diminuem, a pagina e corrigida', () => {
        ctxMock.valor = ctx({ ataquesElementais: muitos(15) });
        const { rerender } = render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByLabelText('Próxima página'));
        ctxMock.valor = ctx({ ataquesElementais: muitos(4) });
        rerender(<BarraDeAcoes3D />);
        expect(screen.queryByText(/Página \d/)).toBeNull();
        expect(screen.getByRole('button', { name: 'Tec 0' })).toBeTruthy();
    });
});

describe('BarraDeAcoes3D - paginas limpam o cartao', () => {
    it('mudar de pagina limpa o cartao do hover e o fixado', () => {
        ctxMock.valor = ctx({ ataquesElementais: muitos(15) });
        render(<BarraDeAcoes3D />);
        const s0 = screen.getByRole('button', { name: 'Tec 0' });
        fireEvent.click(s0);
        fireEvent.mouseEnter(s0);
        expect(screen.getByRole('tooltip')).toBeTruthy();
        fireEvent.click(screen.getByLabelText('Próxima página'));
        expect(screen.queryByRole('tooltip')).toBeNull();
        fireEvent.click(screen.getByLabelText('Página anterior'));
        expect(screen.queryByRole('tooltip')).toBeNull();
        expect(screen.getByRole('button', { name: 'Tec 0' }).getAttribute('aria-pressed')).toBe('false');
    });
    it('hover em slot da pagina 1 sem fixar tambem some ao paginar', () => {
        ctxMock.valor = ctx({ ataquesElementais: muitos(15) });
        render(<BarraDeAcoes3D />);
        fireEvent.mouseEnter(screen.getByRole('button', { name: 'Tec 3' }));
        fireEvent.click(screen.getByLabelText('Próxima página'));
        expect(screen.queryByRole('tooltip')).toBeNull();
    });
});

describe('BarraDeAcoes3D - abas por teclado', () => {
    const abas = () => screen.getAllByRole('tab');
    const fichaCheia = () => fichaCom({ poderes: [{ id: 'p1', nome: 'Forma X', categoria: 'forma' }], combos: [{ id: 'c1', nome: 'Combo', iniciador: { nome: 'Soco' }, passos: [] }] });
    beforeEach(() => { ctxMock.valor = ctx(fichaCheia()); });
    it('so a aba selecionada tem tabIndex 0', () => {
        render(<BarraDeAcoes3D />);
        expect(abas().map(a => a.tabIndex)).toEqual([0, -1, -1, -1, -1]);
    });
    it('ArrowRight/ArrowLeft com wrap, movendo foco e selecao', () => {
        render(<BarraDeAcoes3D />);
        fireEvent.keyDown(abas()[0], { key: 'ArrowRight' });
        expect(abas()[1].getAttribute('aria-selected')).toBe('true');
        expect(document.activeElement).toBe(abas()[1]);
        expect(abas().map(a => a.tabIndex)).toEqual([-1, 0, -1, -1, -1]);
        fireEvent.keyDown(abas()[1], { key: 'ArrowLeft' });
        expect(document.activeElement).toBe(abas()[0]);
        fireEvent.keyDown(abas()[0], { key: 'ArrowLeft' });
        expect(abas()[4].getAttribute('aria-selected')).toBe('true');
        expect(document.activeElement).toBe(abas()[4]);
        fireEvent.keyDown(abas()[4], { key: 'ArrowRight' });
        expect(abas()[0].getAttribute('aria-selected')).toBe('true');
        expect(document.activeElement).toBe(abas()[0]);
    });
    it('Home e End', () => {
        render(<BarraDeAcoes3D />);
        fireEvent.keyDown(abas()[0], { key: 'End' });
        expect(document.activeElement).toBe(abas()[4]);
        expect(abas()[4].getAttribute('aria-selected')).toBe('true');
        fireEvent.keyDown(abas()[4], { key: 'Home' });
        expect(document.activeElement).toBe(abas()[0]);
        expect(abas()[0].getAttribute('aria-selected')).toBe('true');
    });
    it('outras teclas nao fazem nada e setas nao deixam o evento sem preventDefault', () => {
        render(<BarraDeAcoes3D />);
        expect(fireEvent.keyDown(abas()[0], { key: 'a' })).toBe(true);
        expect(abas()[0].getAttribute('aria-selected')).toBe('true');
        expect(fireEvent.keyDown(abas()[0], { key: 'ArrowRight' })).toBe(false);
    });
    it('aba vazia escolhida fica aberta (selecionada e com foco), mostrando so lugares vazios', () => {
        ctxMock.valor = ctx(fichaCom());
        const { container } = render(<BarraDeAcoes3D />);
        fireEvent.keyDown(abas()[0], { key: 'End' });
        expect(abas()[4].getAttribute('aria-selected')).toBe('true');
        expect(abas()[4].tabIndex).toBe(0);
        expect(document.activeElement).toBe(abas()[4]);
        expect(abas()[0].tabIndex).toBe(-1);
        expect(container.querySelectorAll('.mapa-3d-hotbar-slot.vazio').length).toBe(10);
    });
    it('sem escolha, abre a primeira aba com conteudo', () => {
        ctxMock.valor = ctx({ ...fichaCom(), ataqueConfig: {}, ataquesElementais: muitos(2) });
        render(<BarraDeAcoes3D />);
        expect(screen.getByRole('tab', { name: /Grimório/ }).getAttribute('aria-selected')).toBe('true');
    });
    it('trocar de aba pelo teclado reseta pagina e cartao fixado', () => {
        ctxMock.valor = ctx(fichaCom({ ataquesElementais: muitos(15) }));
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('tab', { name: /Grimório/ }));
        fireEvent.click(screen.getByLabelText('Próxima página'));
        fireEvent.click(screen.getByRole('button', { name: 'Tec 10' }));
        fireEvent.keyDown(abas()[1], { key: 'ArrowRight' });
        expect(screen.queryByRole('tooltip')).toBeNull();
        fireEvent.keyDown(abas()[2], { key: 'ArrowLeft' });
        expect(screen.getByText('Página 1 de 2')).toBeTruthy();
    });
});

describe('BarraDeAcoes3D - Esc', () => {
    it('com slot fixado, Esc solta e chama preventDefault', () => {
        render(<BarraDeAcoes3D />);
        const slot = screen.getByRole('button', { name: 'Golpe Duplo' });
        fireEvent.click(slot);
        expect(slot.getAttribute('aria-pressed')).toBe('true');
        const naoCancelado = fireEvent.keyDown(document.body, { key: 'Escape' });
        expect(naoCancelado).toBe(false);
        expect(slot.getAttribute('aria-pressed')).toBe('false');
        expect(slot.className).not.toContain('fixado');
    });
    it('sem fixado, o hotbar nao mexe no Esc', () => {
        render(<BarraDeAcoes3D />);
        const slot = screen.getByRole('button', { name: 'Golpe Duplo' });
        fireEvent.mouseEnter(slot);
        expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true);
        expect(screen.getByRole('tooltip')).toBeTruthy();
    });
    it('Esc ja tratado (defaultPrevented) por outro nao solta o fixado; outras teclas tambem nao', () => {
        render(<BarraDeAcoes3D />);
        const slot = screen.getByRole('button', { name: 'Golpe Duplo' });
        fireEvent.click(slot);
        fireEvent.keyDown(document.body, { key: 'Enter' });
        expect(slot.getAttribute('aria-pressed')).toBe('true');
        const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        ev.preventDefault();
        document.body.dispatchEvent(ev);
        expect(slot.getAttribute('aria-pressed')).toBe('true');
    });
    it('remove o listener ao desmontar', () => {
        const { unmount } = render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Golpe Duplo' }));
        unmount();
        expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true);
    });
});

describe('MapaHotbar3D - atorCombate', () => {
    it('trocar o ator recomeca aba, pagina e cartao fixado', () => {
        comLugar();
        ctxMock.valor = ctx(fichaCom({ ataquesElementais: muitos(15) }));
        render(<MapaHotbar3D />);
        fireEvent.click(screen.getByRole('tab', { name: /Grimório/ }));
        fireEvent.click(screen.getByLabelText('Próxima página'));
        fireEvent.click(screen.getByRole('button', { name: 'Tec 10' }));
        expect(screen.getByRole('tooltip')).toBeTruthy();
        act(() => { useStore.setState({ atorCombate: { nome: 'Goblin' } }); });
        expect(screen.getByRole('tab', { name: /Ataques/ }).getAttribute('aria-selected')).toBe('true');
        expect(screen.queryByRole('tooltip')).toBeNull();
        expect(screen.queryByText(/Página \d/)).toBeNull();
    });
    it('trocar de volta (n:Goblin para eu) tambem recomeca; mesmo ator nao recomeca', () => {
        comLugar();
        act(() => { useStore.setState({ atorCombate: { nome: 'Goblin' } }); });
        render(<MapaHotbar3D />);
        fireEvent.click(screen.getByRole('tab', { name: /Armas/ }));
        act(() => { useStore.setState({ atorCombate: { nome: 'Goblin' } }); });
        expect(screen.getByRole('tab', { name: /Armas/ }).getAttribute('aria-selected')).toBe('true');
        act(() => { useStore.setState({ atorCombate: null }); });
        expect(screen.getByRole('tab', { name: /Ataques/ }).getAttribute('aria-selected')).toBe('true');
    });
});
