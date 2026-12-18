import React from 'react';
import { render, screen, fireEvent, cleanup, act, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const ctxMock = { valor: null };
vi.mock('../combate/AtaqueFormContext', () => ({ useAtaqueForm: () => ctxMock.valor }));
const elemMock = { valor: null };
const arsenalMock = { valor: null };
const alternarMock = { fn: null };
vi.mock('../arsenal/ElementosFormContext', () => ({ useElementosForm: () => elemMock.valor }));
vi.mock('../arsenal/ArsenalFormContext', () => ({ useArsenalForm: () => arsenalMock.valor }));
vi.mock('./MapaCombate', () => ({ useAlternarTecnica: () => alternarMock.fn }));
vi.mock('./MapaOpcoesGolpe', () => ({
    default: ({ tipo, nome, aoConfirmar, aoCancelar }) => (
        <div data-testid="opcoes-golpe" data-tipo={tipo}>
            <span>{nome}</span>
            <button type="button" onClick={() => aoConfirmar(tipo === 'formula' ? { energiaTipo: 'ki', energiaCusto: 7 } : { energia: 'ki', debitar: true, comoPoder: 'padrao' })}>confirmar-opcoes</button>
            <button type="button" onClick={aoCancelar}>cancelar-opcoes</button>
        </div>
    )
}));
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
const combos = (n) => Array.from({ length: n }, (_, i) => ({ id: 'c' + i, nome: 'Combo ' + i, iniciador: { nome: 'Soco' }, passos: [] }));
const fichaSoCombos = (n = 2) => ({ combos: combos(n) });
const muitos = (n) => Array.from({ length: n }, (_, i) => ({ id: 'm' + i, nome: 'Tec ' + i, equipado: true }));
const ctx = (ficha, extra = {}) => ({ minhaFicha: ficha, poderesAtivos: [], magiasOfensivas: [], armaEquipada: null, alvoAtaque: null, ...extra });
const slotsBotoes = () => within(document.getElementById('mapa-3d-hotbar-slots')).queryAllByRole('button');

beforeEach(() => {
    ctxMock.valor = ctx(fichaCom());
    elemMock.valor = { toggleEquiparElem: vi.fn() };
    arsenalMock.valor = { toggleEquiparItem: vi.fn() };
    alternarMock.fn = vi.fn();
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
        expect(screen.getByRole('group', { name: 'Página 2 de 2' })).toBeTruthy();
        fireEvent.mouseEnter(screen.getByRole('button', { name: 'Tec 10' }));
        expect(screen.getByRole('tooltip')).toBeTruthy();
        fireEvent.click(screen.getByRole('tab', { name: /Armas/ }));
        expect(screen.queryByRole('tooltip')).toBeNull();
        expect(screen.queryByRole('group', { name: /Página/ })).toBeNull();
        expect(screen.getByRole('button', { name: 'Espada' })).toBeTruthy();
        fireEvent.click(screen.getByRole('tab', { name: /Grimório/ }));
        expect(screen.getByRole('group', { name: 'Página 1 de 2' })).toBeTruthy();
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
    it('clique em combo fixa (aria-pressed) e o cartao permanece apos sair; segundo clique desfixa', () => {
        ctxMock.valor = ctx(fichaSoCombos());
        render(<BarraDeAcoes3D />);
        const slot = screen.getByRole('button', { name: 'Combo 0' });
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
        ctxMock.valor = ctx(fichaSoCombos());
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Combo 0' }));
        fireEvent.mouseEnter(screen.getByRole('button', { name: 'Combo 1' }));
        expect(screen.getByRole('tooltip').textContent).toContain('Combo 1');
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
        expect(screen.queryByRole('group', { name: /Página \d/ })).toBeNull();
    });
    it('com 23 itens: navega, desabilita nos limites e mostra Pagina X de Y', () => {
        ctxMock.valor = ctx({ ataquesElementais: muitos(23) });
        render(<BarraDeAcoes3D />);
        const ant = screen.getByLabelText('Página anterior');
        const prox = screen.getByLabelText('Próxima página');
        expect(screen.getByRole('group', { name: 'Página 1 de 3' })).toBeTruthy();
        expect(ant.disabled).toBe(true);
        expect(prox.disabled).toBe(false);
        expect(slotsBotoes()).toHaveLength(10);
        fireEvent.click(prox);
        expect(screen.getByRole('group', { name: 'Página 2 de 3' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Tec 10' })).toBeTruthy();
        fireEvent.click(prox);
        expect(screen.getByRole('group', { name: 'Página 3 de 3' })).toBeTruthy();
        expect(prox.disabled).toBe(true);
        expect(slotsBotoes()).toHaveLength(3);
        expect(document.querySelectorAll('.mapa-3d-hotbar-slot.vazio')).toHaveLength(7);
        fireEvent.click(ant);
        expect(screen.getByRole('group', { name: 'Página 2 de 3' })).toBeTruthy();
    });
    it('se itens diminuem, a pagina e corrigida', () => {
        ctxMock.valor = ctx({ ataquesElementais: muitos(15) });
        const { rerender } = render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByLabelText('Próxima página'));
        ctxMock.valor = ctx({ ataquesElementais: muitos(4) });
        rerender(<BarraDeAcoes3D />);
        expect(screen.queryByRole('group', { name: /Página \d/ })).toBeNull();
        expect(screen.getByRole('button', { name: 'Tec 0' })).toBeTruthy();
    });
});

describe('BarraDeAcoes3D - paginas limpam o cartao', () => {
    it('mudar de pagina limpa o cartao do hover e o fixado', () => {
        ctxMock.valor = ctx({ combos: combos(15) });
        render(<BarraDeAcoes3D />);
        const s0 = screen.getByRole('button', { name: 'Combo 0' });
        fireEvent.click(s0);
        fireEvent.mouseEnter(s0);
        expect(screen.getByRole('tooltip')).toBeTruthy();
        fireEvent.click(screen.getByLabelText('Próxima página'));
        expect(screen.queryByRole('tooltip')).toBeNull();
        fireEvent.click(screen.getByLabelText('Página anterior'));
        expect(screen.queryByRole('tooltip')).toBeNull();
        expect(screen.getByRole('button', { name: 'Combo 0' }).getAttribute('aria-pressed')).toBe('false');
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
        fireEvent.mouseEnter(screen.getByRole('button', { name: 'Tec 10' }));
        fireEvent.keyDown(abas()[1], { key: 'ArrowRight' });
        expect(screen.queryByRole('tooltip')).toBeNull();
        fireEvent.keyDown(abas()[2], { key: 'ArrowLeft' });
        expect(screen.getByRole('group', { name: 'Página 1 de 2' })).toBeTruthy();
    });
});

describe('BarraDeAcoes3D - Esc', () => {
    it('com slot fixado, Esc solta e chama preventDefault', () => {
        ctxMock.valor = ctx(fichaSoCombos());
        render(<BarraDeAcoes3D />);
        const slot = screen.getByRole('button', { name: 'Combo 0' });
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
        ctxMock.valor = ctx(fichaSoCombos());
        render(<BarraDeAcoes3D />);
        const slot = screen.getByRole('button', { name: 'Combo 0' });
        fireEvent.click(slot);
        fireEvent.keyDown(document.body, { key: 'Enter' });
        expect(slot.getAttribute('aria-pressed')).toBe('true');
        const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        ev.preventDefault();
        document.body.dispatchEvent(ev);
        expect(slot.getAttribute('aria-pressed')).toBe('true');
    });
    it('remove o listener ao desmontar', () => {
        ctxMock.valor = ctx(fichaSoCombos());
        const { unmount } = render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Combo 0' }));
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
        fireEvent.mouseEnter(screen.getByRole('button', { name: 'Tec 10' }));
        expect(screen.getByRole('tooltip')).toBeTruthy();
        act(() => { useStore.setState({ atorCombate: { nome: 'Goblin' } }); });
        expect(screen.getByRole('tab', { name: /Ataques/ }).getAttribute('aria-selected')).toBe('true');
        expect(screen.queryByRole('tooltip')).toBeNull();
        expect(screen.queryByRole('group', { name: /Página \d/ })).toBeNull();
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

// ---------- HUD 3D (d): executar slots ----------
const fichaExec = () => ({
    ataquesElementais: [{ id: 'm1', nome: 'Bola de Fogo', elemento: 'Fogo', equipado: false }],
    inventario: [{ id: 'w1', tipo: 'arma', nome: 'Espada', equipado: false }, { id: 'w2', tipo: 'arma', nome: 'Machado', equipado: true }],
    poderes: [{ id: 'p1', nome: 'Forma X', categoria: 'forma', ativa: false }, { id: 'p2', nome: 'Forma Y', categoria: 'forma', ativa: true }],
    combos: combos(1),
    ataqueConfig: {
        ataquesSalvos: [{ id: 's1', nome: 'Golpe Duplo', config: { poderesIds: [], magiasIds: [], armaStatusUsados: ['forca'] } }],
        formulasSalvas: [{ id: 'f1', nome: 'Rajada', formula: '2d6+3', letalidade: 'letal', energiaTipo: 'ki', energiaCusto: 3, versao: 2 }],
    },
});
const ctxExec = (extra = {}) => ctx(fichaExec(), { podeRolarDano: true, ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), rolarAtaqueSalvo: vi.fn(), rolarDanoCustomizado: vi.fn(), rolarDano: vi.fn(), ...extra });
const irParaAba = (re) => fireEvent.click(screen.getByRole('tab', { name: re }));

describe('BarraDeAcoes3D - executar: ataques', () => {
    it('bloqueado sem Acerto e sem ignorar trava: aria-disabled e nada chamado', () => {
        ctxMock.valor = ctxExec({ podeRolarDano: false });
        render(<BarraDeAcoes3D />);
        const salvo = screen.getByRole('button', { name: 'Golpe Duplo' });
        const formula = screen.getByRole('button', { name: 'Rajada' });
        expect(salvo.getAttribute('aria-disabled')).toBe('true');
        expect(salvo.className).toContain('travado');
        fireEvent.click(salvo);
        fireEvent.click(formula, { shiftKey: true });
        expect(screen.queryByTestId('opcoes-golpe')).toBeNull();
        expect(ctxMock.valor.rolarAtaqueSalvo).not.toHaveBeenCalled();
        expect(ctxMock.valor.rolarDanoCustomizado).not.toHaveBeenCalled();
    });
    it('liberado: sem aria-disabled', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        expect(screen.getByRole('button', { name: 'Golpe Duplo' }).getAttribute('aria-disabled')).toBeNull();
    });
    it('ignorar trava libera mesmo sem podeRolarDano', () => {
        ctxMock.valor = ctxExec({ podeRolarDano: false, ignorarTravaAcerto: true });
        render(<BarraDeAcoes3D />);
        const salvo = screen.getByRole('button', { name: 'Golpe Duplo' });
        expect(salvo.getAttribute('aria-disabled')).toBeNull();
        fireEvent.click(salvo);
        expect(screen.getByTestId('opcoes-golpe').getAttribute('data-tipo')).toBe('salvo');
    });
    it('clique abre as opcoes (salvo) e confirmar chama rolarAtaqueSalvo(item, opcoes) e fecha', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Golpe Duplo' }));
        expect(screen.getByTestId('opcoes-golpe').getAttribute('data-tipo')).toBe('salvo');
        expect(document.querySelector('.mapa-3d-hotbar-opcoes')).toBeTruthy();
        expect(ctxMock.valor.rolarAtaqueSalvo).not.toHaveBeenCalled();
        fireEvent.click(screen.getByText('confirmar-opcoes'));
        const opcoes = { energia: 'ki', debitar: true, comoPoder: 'padrao' };
        expect(ctxMock.valor.rolarAtaqueSalvo).toHaveBeenCalledWith(fichaExec().ataqueConfig.ataquesSalvos[0], opcoes);
        expect(screen.queryByTestId('opcoes-golpe')).toBeNull();
    });
    it('formula: confirmar chama rolarDanoCustomizado com energia das opcoes', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Rajada' }));
        expect(screen.getByTestId('opcoes-golpe').getAttribute('data-tipo')).toBe('formula');
        fireEvent.click(screen.getByText('confirmar-opcoes'));
        expect(ctxMock.valor.rolarDanoCustomizado).toHaveBeenCalledWith('2d6+3', 'letal', 'ki', 7);
        expect(ctxMock.valor.rolarAtaqueSalvo).not.toHaveBeenCalled();
    });
    it('cancelar fecha sem rolar', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Golpe Duplo' }));
        fireEvent.click(screen.getByText('cancelar-opcoes'));
        expect(screen.queryByTestId('opcoes-golpe')).toBeNull();
        expect(ctxMock.valor.rolarAtaqueSalvo).not.toHaveBeenCalled();
    });
    it('Shift+clique rola direto com opcoes null (salvo) e com os padroes da formula', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Golpe Duplo' }), { shiftKey: true });
        expect(ctxMock.valor.rolarAtaqueSalvo).toHaveBeenCalledWith(fichaExec().ataqueConfig.ataquesSalvos[0], null);
        fireEvent.click(screen.getByRole('button', { name: 'Rajada' }), { shiftKey: true });
        expect(ctxMock.valor.rolarDanoCustomizado).toHaveBeenCalledWith('2d6+3', 'letal', 'ki', 3);
        expect(screen.queryByTestId('opcoes-golpe')).toBeNull();
    });
    it('Esc fecha o painel de opcoes com preventDefault e nao fixa nada', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Golpe Duplo' }));
        expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(false);
        expect(screen.queryByTestId('opcoes-golpe')).toBeNull();
        expect(fireEvent.keyDown(document.body, { key: 'Escape' })).toBe(true);
    });
    it('trocar de aba ou pagina fecha o painel de opcoes', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Golpe Duplo' }));
        irParaAba(/Grimório/);
        expect(screen.queryByTestId('opcoes-golpe')).toBeNull();
    });
    it('com o painel aberto, o cartao nao aparece', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        const slot = screen.getByRole('button', { name: 'Golpe Duplo' });
        fireEvent.mouseEnter(slot);
        expect(screen.getByRole('tooltip')).toBeTruthy();
        fireEvent.click(slot);
        expect(screen.queryByRole('tooltip')).toBeNull();
    });
});

describe('BarraDeAcoes3D - executar: grimorio, armas, formas, combos', () => {
    it('tecnica: clique chama toggleEquiparElem(id); aria-pressed reflete ativo', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        irParaAba(/Grimório/);
        const slot = screen.getByRole('button', { name: 'Bola de Fogo' });
        expect(slot.getAttribute('aria-pressed')).toBe('false');
        expect(slot.getAttribute('aria-disabled')).toBeNull();
        fireEvent.click(slot);
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenCalledWith('m1');
    });
    it('tecnica equipada: aria-pressed true', () => {
        ctxMock.valor = ctx({ ataquesElementais: [{ id: 'm1', nome: 'Bola', equipado: true }] });
        render(<BarraDeAcoes3D />);
        expect(screen.getByRole('button', { name: 'Bola' }).getAttribute('aria-pressed')).toBe('true');
    });
    it('tecnica sem ElementosFormContext nao quebra', () => {
        elemMock.valor = null;
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        irParaAba(/Grimório/);
        expect(() => fireEvent.click(screen.getByRole('button', { name: 'Bola de Fogo' }))).not.toThrow();
    });
    it('arma nao equipada: toggleEquiparItem(id), sem rolar dano, mesmo sem Acerto', () => {
        ctxMock.valor = ctxExec({ podeRolarDano: false });
        render(<BarraDeAcoes3D />);
        irParaAba(/Armas/);
        const espada = screen.getByRole('button', { name: 'Espada' });
        expect(espada.getAttribute('aria-pressed')).toBeNull();
        expect(espada.getAttribute('aria-disabled')).toBeNull();
        fireEvent.click(espada);
        expect(arsenalMock.valor.toggleEquiparItem).toHaveBeenCalledWith('w1');
        expect(ctxMock.valor.rolarDano).not.toHaveBeenCalled();
    });
    it('arma equipada: rolarDano so quando liberado', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        irParaAba(/Armas/);
        const machado = screen.getByRole('button', { name: 'Machado (equipada)' });
        expect(machado.getAttribute('aria-pressed')).toBeNull();
        expect(screen.getByRole('button', { name: 'Espada' })).toBeTruthy();
        fireEvent.click(machado);
        expect(ctxMock.valor.rolarDano).toHaveBeenCalledTimes(1);
        expect(arsenalMock.valor.toggleEquiparItem).not.toHaveBeenCalled();
    });
    it('arma equipada bloqueada sem Acerto: nada acontece', () => {
        ctxMock.valor = ctxExec({ podeRolarDano: false });
        render(<BarraDeAcoes3D />);
        irParaAba(/Armas/);
        const machado = screen.getByRole('button', { name: 'Machado (equipada)' });
        expect(machado.getAttribute('aria-disabled')).toBe('true');
        fireEvent.click(machado);
        expect(ctxMock.valor.rolarDano).not.toHaveBeenCalled();
        expect(arsenalMock.valor.toggleEquiparItem).not.toHaveBeenCalled();
    });
    it('Shift+clique na arma equipada desequipa (toggleEquiparItem) sem atacar, com ou sem Acerto', () => {
        ctxMock.valor = ctxExec();
        const { unmount } = render(<BarraDeAcoes3D />);
        irParaAba(/Armas/);
        fireEvent.click(screen.getByRole('button', { name: 'Machado (equipada)' }), { shiftKey: true });
        expect(arsenalMock.valor.toggleEquiparItem).toHaveBeenCalledWith('w2');
        expect(ctxMock.valor.rolarDano).not.toHaveBeenCalled();
        unmount();
        arsenalMock.valor.toggleEquiparItem.mockClear();
        ctxMock.valor = ctxExec({ podeRolarDano: false });
        render(<BarraDeAcoes3D />);
        irParaAba(/Armas/);
        fireEvent.click(screen.getByRole('button', { name: 'Machado (equipada)' }), { shiftKey: true });
        expect(arsenalMock.valor.toggleEquiparItem).toHaveBeenCalledWith('w2');
        expect(ctxMock.valor.rolarDano).not.toHaveBeenCalled();
    });
    it('Shift+clique em arma NAO equipada equipa normalmente; sem ArsenalFormContext nao quebra', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        irParaAba(/Armas/);
        fireEvent.click(screen.getByRole('button', { name: 'Espada' }), { shiftKey: true });
        expect(arsenalMock.valor.toggleEquiparItem).toHaveBeenCalledWith('w1');
        arsenalMock.valor = null;
        expect(() => fireEvent.click(screen.getByRole('button', { name: 'Machado (equipada)' }), { shiftKey: true })).not.toThrow();
    });
    it('poder: usa a funcao de useAlternarTecnica com o item; aria-pressed reflete ativa', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        irParaAba(/Formas/);
        expect(screen.getByRole('button', { name: 'Forma X' }).getAttribute('aria-pressed')).toBe('false');
        expect(screen.getByRole('button', { name: 'Forma Y' }).getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(screen.getByRole('button', { name: 'Forma X' }));
        expect(alternarMock.fn).toHaveBeenCalledWith(fichaExec().poderes[0]);
    });
    it('poder sem PoderesFormProvider (useAlternarTecnica null) nao quebra', () => {
        alternarMock.fn = null;
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        irParaAba(/Formas/);
        expect(() => fireEvent.click(screen.getByRole('button', { name: 'Forma X' }))).not.toThrow();
    });
    it('combo: fixa o cartao e nao executa nada', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        irParaAba(/Combos/);
        const slot = screen.getByRole('button', { name: 'Combo 0' });
        fireEvent.click(slot);
        expect(slot.getAttribute('aria-pressed')).toBe('true');
        expect(slot.className).toContain('fixado');
        expect(screen.getByRole('tooltip')).toBeTruthy();
        for (const fn of [ctxMock.valor.rolarAtaqueSalvo, ctxMock.valor.rolarDanoCustomizado, ctxMock.valor.rolarDano, alternarMock.fn, elemMock.valor.toggleEquiparElem, arsenalMock.valor.toggleEquiparItem]) expect(fn).not.toHaveBeenCalled();
    });
    it('dica da acao aparece no cartao e no title', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        const slot = screen.getByRole('button', { name: 'Golpe Duplo' });
        expect(slot.title).toContain('escolher energia');
        fireEvent.mouseEnter(slot);
        expect(screen.getByRole('tooltip').textContent).toContain('Shift+clique');
    });
});

describe('BarraDeAcoes3D - teclas 1-0', () => {
    const tec = (key, init = {}, alvo = document.body) => fireEvent.keyDown(alvo, { key, ...init });
    beforeEach(() => { ctxMock.valor = ctxExec({ ataquesElementais: undefined }); ctxMock.valor.minhaFicha = { ataquesElementais: muitos(10) }; });

    it("'1' executa o slot 0 e '0' o slot 9, com preventDefault", () => {
        render(<BarraDeAcoes3D />);
        expect(tec('1')).toBe(false);
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenLastCalledWith('m0');
        tec('5');
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenLastCalledWith('m4');
        tec('9');
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenLastCalledWith('m8');
        tec('0');
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenLastCalledWith('m9');
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenCalledTimes(4);
    });
    it('na pagina 2 as teclas usam os slots da pagina aberta', () => {
        ctxMock.valor.minhaFicha = { ataquesElementais: muitos(12) };
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByLabelText('Próxima página'));
        tec('1');
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenCalledWith('m10');
        tec('3');
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenCalledTimes(1);
    });
    it('tecla de slot vazio e outras teclas nao fazem nada e nao dao preventDefault', () => {
        ctxMock.valor.minhaFicha = { ataquesElementais: muitos(2) };
        render(<BarraDeAcoes3D />);
        expect(tec('5')).toBe(true);
        expect(tec('a')).toBe(true);
        expect(tec('Enter')).toBe(true);
        expect(elemMock.valor.toggleEquiparElem).not.toHaveBeenCalled();
    });
    it.each([['ctrlKey'], ['altKey'], ['metaKey']])('ignora com %s', (mod) => {
        render(<BarraDeAcoes3D />);
        tec('1', { [mod]: true });
        expect(elemMock.valor.toggleEquiparElem).not.toHaveBeenCalled();
    });
    it('ignora repeat', () => {
        render(<BarraDeAcoes3D />);
        tec('1', { repeat: true });
        expect(elemMock.valor.toggleEquiparElem).not.toHaveBeenCalled();
    });
    it('ignora quando o alvo e campo de texto, textarea ou select', () => {
        render(<BarraDeAcoes3D />);
        for (const tag of ['input', 'textarea', 'select']) {
            const el = document.body.appendChild(document.createElement(tag));
            tec('1', {}, el);
            el.remove();
        }
        const num = document.body.appendChild(document.createElement('input')); num.type = 'number';
        tec('1', {}, num);
        expect(elemMock.valor.toggleEquiparElem).not.toHaveBeenCalled();
    });
    it('NAO ignora quando o alvo e checkbox (ex.: Ignorar trava de Acerto)', () => {
        render(<BarraDeAcoes3D />);
        const cb = document.body.appendChild(document.createElement('input')); cb.type = 'checkbox';
        tec('1', {}, cb);
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenCalledWith('m0');
    });
    it('ignora com o Livro de entidade, dialogo modal ou gaveta abertos', () => {
        render(<BarraDeAcoes3D />);
        for (const [tag, setup] of [['div', e => e.className = 'livro-entidade-fundo'], ['div', e => { e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); }]]) {
            const el = document.body.appendChild(document.createElement(tag)); setup(el);
            tec('1');
            el.remove();
        }
        expect(elemMock.valor.toggleEquiparElem).not.toHaveBeenCalled();
        tec('1');
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenCalledTimes(1);
    });
    it('dialogo sem aria-modal nao bloqueia', () => {
        render(<BarraDeAcoes3D />);
        const el = document.body.appendChild(document.createElement('div')); el.setAttribute('role', 'dialog');
        tec('1');
        expect(elemMock.valor.toggleEquiparElem).toHaveBeenCalledTimes(1);
    });
    it('ignora com o painel de opcoes aberto', () => {
        ctxMock.valor.minhaFicha = fichaExec();
        render(<BarraDeAcoes3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Golpe Duplo' }));
        tec('1');
        expect(screen.getAllByTestId('opcoes-golpe')).toHaveLength(1);
        expect(ctxMock.valor.rolarAtaqueSalvo).not.toHaveBeenCalled();
    });
    it('tecla abre o painel de opcoes de um ataque', () => {
        ctxMock.valor.minhaFicha = fichaExec();
        render(<BarraDeAcoes3D />);
        tec('1');
        expect(screen.getByTestId('opcoes-golpe')).toBeTruthy();
    });
    it('tecla em slot bloqueado nao executa e NAO da preventDefault', () => {
        ctxMock.valor.minhaFicha = fichaExec();
        ctxMock.valor.podeRolarDano = false;
        render(<BarraDeAcoes3D />);
        expect(tec('1')).toBe(true);
        expect(screen.queryByTestId('opcoes-golpe')).toBeNull();
        expect(ctxMock.valor.rolarAtaqueSalvo).not.toHaveBeenCalled();
    });
    it('tecla em arma equipada bloqueada nao ataca nem da preventDefault; liberada ataca', () => {
        ctxMock.valor.minhaFicha = fichaExec();
        ctxMock.valor.podeRolarDano = false;
        render(<BarraDeAcoes3D />);
        irParaAba(/Armas/);
        expect(tec('2')).toBe(true);
        expect(ctxMock.valor.rolarDano).not.toHaveBeenCalled();
        expect(tec('1')).toBe(false); // Espada (nao equipada) nunca bloqueia
        expect(arsenalMock.valor.toggleEquiparItem).toHaveBeenCalledWith('w1');
    });
    it('tecla em arma equipada liberada ataca', () => {
        ctxMock.valor.minhaFicha = fichaExec();
        render(<BarraDeAcoes3D />);
        irParaAba(/Armas/);
        expect(tec('2')).toBe(false);
        expect(ctxMock.valor.rolarDano).toHaveBeenCalledTimes(1);
    });
    it('ignora quando defaultPrevented', () => {
        render(<BarraDeAcoes3D />);
        const ev = new KeyboardEvent('keydown', { key: '1', bubbles: true, cancelable: true });
        ev.preventDefault();
        document.body.dispatchEvent(ev);
        expect(elemMock.valor.toggleEquiparElem).not.toHaveBeenCalled();
    });
    it('remove o listener ao desmontar', () => {
        const { unmount } = render(<BarraDeAcoes3D />);
        unmount();
        tec('1');
        expect(elemMock.valor.toggleEquiparElem).not.toHaveBeenCalled();
    });
    it('sem ficha (ator sem contexto) a tecla nao faz nada', () => {
        ctxMock.valor = null;
        render(<BarraDeAcoes3D />);
        expect(tec('1')).toBe(true);
    });
});

describe('BarraDeAcoes3D - Ignorar trava de Acerto', () => {
    it('aparece em Ataques e Armas, nao em Grimorio/Formas/Combos', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        expect(screen.getByLabelText(/Ignorar trava de Acerto/)).toBeTruthy();
        irParaAba(/Grimório/); expect(screen.queryByLabelText(/Ignorar trava/)).toBeNull();
        irParaAba(/Armas/); expect(screen.getByLabelText(/Ignorar trava de Acerto/)).toBeTruthy();
        irParaAba(/Formas/); expect(screen.queryByLabelText(/Ignorar trava/)).toBeNull();
        irParaAba(/Combos/); expect(screen.queryByLabelText(/Ignorar trava/)).toBeNull();
    });
    it('reflete checked e chama setIgnorarTravaAcerto(valor)', () => {
        ctxMock.valor = ctxExec();
        const { rerender } = render(<BarraDeAcoes3D />);
        const cb = screen.getByLabelText(/Ignorar trava de Acerto/);
        expect(cb.checked).toBe(false);
        fireEvent.click(cb);
        expect(ctxMock.valor.setIgnorarTravaAcerto).toHaveBeenCalledWith(true);
        ctxMock.valor = ctxExec({ ignorarTravaAcerto: true });
        rerender(<BarraDeAcoes3D />);
        expect(screen.getByLabelText(/Ignorar trava de Acerto/).checked).toBe(true);
        fireEvent.click(screen.getByLabelText(/Ignorar trava de Acerto/));
        expect(ctxMock.valor.setIgnorarTravaAcerto).toHaveBeenCalledWith(false);
    });
    it('marcar a trava e depois apertar 1 ainda usa o slot', () => {
        ctxMock.valor = ctxExec({ podeRolarDano: false, ignorarTravaAcerto: true });
        render(<BarraDeAcoes3D />);
        const cb = screen.getByLabelText(/Ignorar trava de Acerto/);
        fireEvent.keyDown(cb, { key: '1' });
        expect(screen.getByTestId('opcoes-golpe')).toBeTruthy();
    });
});

describe('BarraDeAcoes3D - foco ao fechar o painel de opcoes', () => {
    const abrir = () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        const slot = screen.getByRole('button', { name: 'Golpe Duplo' });
        slot.focus();
        fireEvent.click(slot);
        return slot;
    };
    it('ao abrir, o foco vai para dentro do painel', () => {
        abrir();
        expect(document.querySelector('.mapa-3d-hotbar-opcoes').contains(document.activeElement)).toBe(true);
    });
    it.each([
        ['confirmar', () => fireEvent.click(screen.getByText('confirmar-opcoes'))],
        ['cancelar', () => fireEvent.click(screen.getByText('cancelar-opcoes'))],
        ['Esc', () => fireEvent.keyDown(document.body, { key: 'Escape' })],
    ])('%s devolve o foco ao slot que abriu', (_n, fechar) => {
        const slot = abrir();
        expect(document.activeElement).not.toBe(slot);
        fechar();
        expect(screen.queryByTestId('opcoes-golpe')).toBeNull();
        expect(document.activeElement).toBe(slot);
    });
    it('abrir por tecla devolve o foco ao que estava focado antes', () => {
        ctxMock.valor = ctxExec();
        render(<BarraDeAcoes3D />);
        const aba = screen.getByRole('tab', { name: /Ataques/ });
        aba.focus();
        fireEvent.keyDown(document.body, { key: '1' });
        expect(screen.getByTestId('opcoes-golpe')).toBeTruthy();
        fireEvent.click(screen.getByText('cancelar-opcoes'));
        expect(document.activeElement).toBe(aba);
    });
    it('abrir A, clicar em B com o painel aberto e fechar devolve o foco a A (nao a B)', () => {
        const a = abrir();
        const b = screen.getByRole('button', { name: 'Rajada' });
        b.focus();
        fireEvent.click(b);
        expect(screen.getByTestId('opcoes-golpe').getAttribute('data-tipo')).toBe('formula');
        fireEvent.click(screen.getByText('cancelar-opcoes'));
        expect(screen.queryByTestId('opcoes-golpe')).toBeNull();
        expect(document.activeElement).toBe(a);
    });
    it('se o elemento saiu da tela, nao quebra', () => {
        const slot = abrir();
        const orig = slot.focus.bind(slot);
        const focar = vi.fn(orig);
        slot.focus = focar;
        Object.defineProperty(slot, 'isConnected', { value: false, configurable: true });
        fireEvent.click(screen.getByText('cancelar-opcoes'));
        expect(focar).not.toHaveBeenCalled();
    });
});
