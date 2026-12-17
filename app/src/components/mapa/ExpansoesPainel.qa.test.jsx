import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import useStore from '../../stores/useStore';
import ExpansoesPainel from './ExpansoesPainel';
import * as acoes from '../../services/expansaoAcoes';

vi.mock('../../services/expansaoAcoes', () => ({
    tentarAtravessar: vi.fn(() => ({ sucesso: false })),
    golpearABarreira: vi.fn(() => Promise.resolve(true)),
    liberarNaExpansao: vi.fn(() => Promise.resolve({ ok: true })),
    desfazerExpansao: vi.fn(() => Promise.resolve(true)),
    pedirTentativa: vi.fn(() => Promise.resolve(true)),
    resolverTentativa: vi.fn(() => Promise.resolve(null)),
    apagarTentativa: vi.fn(() => Promise.resolve(true)),
}));

const barreira = (inv = false) => ({ dentro: { max: inv ? 500 : 1000, atual: inv ? 500 : 1000 }, fora: { max: inv ? 1000 : 500, atual: inv ? 1000 : 500 }, invertida: inv });
const expansao = (tipo = 'fechada', extra = {}, item = {}) => ({
    id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansao: { tipo },
    expansaoAtiva: { cenaId: 'c1', x: 10, y: 10, z: 0, raio: 5, em: 1, liberados: [], ...(tipo === 'fechada' ? { barreira: barreira() } : {}), ...extra },
    ...item,
});
const ficha = (x, y, extra = {}) => ({ bio: {}, poderes: [], posicoes: { c1: { x, y, z: 0 } }, ...extra });
const chefe = (tipo, extra, item) => ficha(10, 10, { isNPC: true, poderes: [expansao(tipo, extra, item)] });

function preparar({ nome = 'Aliado', minha, personagens = {}, isMestre = false, atorCombate = null, tentativas } = {}) {
    useStore.setState({
        meuNome: nome, minhaFicha: minha || ficha(14, 10), personagens, isMestre, atorCombate,
        cenario: { ativa: 'c1', ...(tentativas ? { expansaoTentativas: tentativas } : {}) },
    });
}

beforeEach(() => { vi.clearAllMocks(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('ExpansoesPainel: visibilidade', () => {
    it('nada sem Expansoes abertas', () => {
        preparar();
        const { container } = render(<ExpansoesPainel />);
        expect(container.innerHTML).toBe("");
    });
    it('nada se a Expansao esta em outra cena', () => {
        preparar({ personagens: { Chefe: chefe('fechada', { cenaId: 'c2' }) } });
        const { container } = render(<ExpansoesPainel />);
        expect(container.innerHTML).toBe("");
    });
    it('nada se o item esta desligado', () => {
        preparar({ personagens: { Chefe: chefe('fechada', {}, { ativa: false }) } });
        const { container } = render(<ExpansoesPainel />);
        expect(container.innerHTML).toBe("");
    });
    it('lista a Expansao com nome, dono, tipo e raio', () => {
        preparar({ personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        expect(screen.getByText(/Expansões de Domínio na cena/)).toBeTruthy();
        expect(screen.getByText('Dominio')).toBeTruthy();
        expect(screen.getByText(/de Chefe/)).toBeTruthy();
        expect(screen.getByText(/5 casas/)).toBeTruthy();
    });
});

describe('ExpansoesPainel: jogador na borda', () => {
    it('Fechada, dentro e a 1 casa da borda: Tentar sair + Golpear a barreira', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        expect(screen.getByRole('button', { name: /Tentar sair/ })).toBeTruthy();
        expect(screen.getByRole('button', { name: /Golpear a barreira/ })).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Tentar entrar/ })).toBeNull();
    });
    it('na borda exata tambem aparece', () => {
        preparar({ minha: ficha(15, 10), personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        expect(screen.getByRole('button', { name: /Tentar sair/ })).toBeTruthy();
    });
    it('Fechada, fora e a 1 casa da borda: Tentar entrar + Golpear', () => {
        preparar({ minha: ficha(16, 10), personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        expect(screen.getByRole('button', { name: /Tentar entrar/ })).toBeTruthy();
        expect(screen.getByRole('button', { name: /Golpear a barreira/ })).toBeTruthy();
    });
    it('longe da borda (no meio ou bem fora): nada', () => {
        preparar({ minha: ficha(12, 10), personagens: { Chefe: chefe('fechada') } });
        const r = render(<ExpansoesPainel />);
        expect(screen.queryByRole('button', { name: /Tentar/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /Golpear/ })).toBeNull();
        act(() => { useStore.setState({ minhaFicha: ficha(30, 10) }); });
        expect(screen.queryByRole('button', { name: /Tentar/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /Golpear/ })).toBeNull();
        r.unmount();
    });
    it('2 casas da borda ja nao mostra', () => {
        preparar({ minha: ficha(13, 10), personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        expect(screen.queryByRole('button', { name: /Tentar/ })).toBeNull();
    });
    it('Aberta: dentro na borda tem Tentar sair, sem Golpear', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('aberta') } });
        render(<ExpansoesPainel />);
        expect(screen.getByRole('button', { name: /Tentar sair/ })).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Golpear/ })).toBeNull();
    });
    it('Aberta: fora na borda nao tem nada (entrar e livre)', () => {
        preparar({ minha: ficha(16, 10), personagens: { Chefe: chefe('aberta') } });
        render(<ExpansoesPainel />);
        expect(screen.queryByRole('button', { name: /Tentar/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /Golpear/ })).toBeNull();
    });
    it('Especial: nada', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('especial') } });
        render(<ExpansoesPainel />);
        expect(screen.queryByRole('button', { name: /Tentar|Golpear/ })).toBeNull();
    });
    it('o dono nao ve acoes na propria Expansao', () => {
        preparar({ nome: 'Heroi', minha: ficha(14, 10, { poderes: [expansao('fechada')] }) });
        render(<ExpansoesPainel />);
        expect(screen.getByText('Dominio')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Tentar|Golpear/ })).toBeNull();
    });
    it('liberado nao ve Tentar (Fechada)', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada', { liberados: ['Aliado'] }) } });
        render(<ExpansoesPainel />);
        expect(screen.queryByRole('button', { name: /Tentar/ })).toBeNull();
    });
    it('liberado (Aberta) dentro: nada', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('aberta', { liberados: ['Aliado'] }) } });
        render(<ExpansoesPainel />);
        expect(screen.queryByRole('button', { name: /Tentar|Golpear/ })).toBeNull();
    });
    it('sem posicao na cena: nada', () => {
        preparar({ minha: { bio: {}, poderes: [], posicoes: {} }, personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        expect(screen.queryByRole('button', { name: /Tentar|Golpear/ })).toBeNull();
    });
    it('Fechada sem barreira gravada: nao mostra Golpear', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada', { barreira: undefined }) } });
        render(<ExpansoesPainel />);
        expect(screen.queryByRole('button', { name: /Golpear/ })).toBeNull();
        expect(screen.getByRole('button', { name: /Tentar sair/ })).toBeTruthy();
    });
    it('liberado de Fechada: ainda pode golpear a barreira (comportamento atual)', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada', { liberados: ['Aliado'] }) } });
        render(<ExpansoesPainel />);
        expect(screen.getByRole('button', { name: /Golpear a barreira/ })).toBeTruthy();
    });
});

describe('ExpansoesPainel: jogador nunca ve numeros da barreira', () => {
    it('sem "Dentro/Fora", sem x/y, sem invertida e sem Liberar/Desfazer', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada', { barreira: barreira(true) }) } });
        const { container } = render(<ExpansoesPainel />);
        const t = container.textContent;
        expect(t).not.toMatch(/Dentro/);
        expect(t).not.toMatch(/Fora\s*\d/);
        expect(t).not.toMatch(/\d+\s*\/\s*\d+/);
        expect(t).not.toMatch(/invertida/i);
        expect(t).not.toMatch(/1\.?000|500/);
        expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
        expect(screen.queryByLabelText('Personagem a liberar')).toBeNull();
    });
    it('nem sabe do Totem da Aberta', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('aberta', { totem: 'Totem de Chefe (Dominio)' }) } });
        const { container } = render(<ExpansoesPainel />);
        expect(container.textContent).not.toMatch(/Totem/);
    });
    it('nem os pedidos de outros jogadores', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada') }, tentativas: { p1: { nome: 'Vilao', dono: 'Chefe', poderId: 'e1', sentido: 'sair', texto: 'segredo' } } });
        const { container } = render(<ExpansoesPainel />);
        expect(container.textContent).not.toMatch(/segredo/);
    });
});

describe('ExpansoesPainel: acoes do jogador', () => {
    it('Tentar sair chama tentarAtravessar com sentido e personagem', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        fireEvent.click(screen.getByRole('button', { name: /Tentar sair/ }));
        expect(acoes.tentarAtravessar).toHaveBeenCalledTimes(1);
        expect(acoes.tentarAtravessar.mock.calls[0][0]).toMatchObject({ nomeMover: 'Aliado', sentido: 'sair' });
        expect(acoes.tentarAtravessar.mock.calls[0][0].exp.dono).toBe('Chefe');
    });
    it('Tentar entrar usa sentido entrar', () => {
        preparar({ minha: ficha(16, 10), personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        fireEvent.click(screen.getByRole('button', { name: /Tentar entrar/ }));
        expect(acoes.tentarAtravessar.mock.calls[0][0].sentido).toBe('entrar');
    });
    it('falha abre o campo de tentativa descrita; enviar chama pedirTentativa e confirma', async () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        expect(screen.queryByLabelText('Como você tenta atravessar')).toBeNull();
        fireEvent.click(screen.getByRole('button', { name: /Tentar sair/ }));
        const area = screen.getByLabelText('Como você tenta atravessar');
        const enviar = screen.getByRole('button', { name: /Enviar ao Mestre/ });
        expect((enviar).disabled).toBe(true);
        fireEvent.change(area, { target: { value: '   ' } });
        expect((enviar).disabled).toBe(true);
        fireEvent.change(area, { target: { value: 'chuto a parede' } });
        expect((enviar).disabled).toBe(false);
        await act(async () => { fireEvent.click(enviar); });
        expect(acoes.pedirTentativa).toHaveBeenCalledWith(expect.objectContaining({ nomeMover: 'Aliado', sentido: 'sair', texto: 'chuto a parede' }));
        expect(screen.getByText(/Tentativa enviada ao Mestre/)).toBeTruthy();
        expect(screen.queryByLabelText('Como você tenta atravessar')).toBeNull();
    });
    it('sucesso nao abre o campo de tentativa', () => {
        acoes.tentarAtravessar.mockReturnValueOnce({ sucesso: true });
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        fireEvent.click(screen.getByRole('button', { name: /Tentar sair/ }));
        expect(screen.queryByLabelText('Como você tenta atravessar')).toBeNull();
    });
    it('pedirTentativa falhando mantem o campo', async () => {
        acoes.pedirTentativa.mockResolvedValueOnce(false);
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        fireEvent.click(screen.getByRole('button', { name: /Tentar sair/ }));
        fireEvent.change(screen.getByLabelText('Como você tenta atravessar'), { target: { value: 'x' } });
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Enviar ao Mestre/ })); });
        expect(screen.queryByText(/Tentativa enviada/)).toBeNull();
        expect(screen.getByLabelText('Como você tenta atravessar')).toBeTruthy();
    });
    it('Golpear: desabilitado ate ter dano > 0; chama golpearABarreira com o lado certo e limpa o campo', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        const botao = screen.getByRole('button', { name: /Golpear a barreira/ });
        const campo = screen.getByLabelText('Dano do golpe na barreira');
        expect((botao).disabled).toBe(true);
        fireEvent.change(campo, { target: { value: '0' } });
        expect((botao).disabled).toBe(true);
        fireEvent.change(campo, { target: { value: '-5' } });
        expect((botao).disabled).toBe(true);
        fireEvent.change(campo, { target: { value: '1,6' } });
        fireEvent.change(campo, { target: { value: '250' } });
        fireEvent.click(botao);
        expect(acoes.golpearABarreira).toHaveBeenCalledWith(expect.objectContaining({ nomeAtacante: 'Aliado', lado: 'dentro', dano: 250 }));
        expect(campo.value).toBe('');
    });
    it('Golpear de fora usa o lado fora', () => {
        preparar({ minha: ficha(16, 10), personagens: { Chefe: chefe('fechada') } });
        render(<ExpansoesPainel />);
        fireEvent.change(screen.getByLabelText('Dano do golpe na barreira'), { target: { value: '40' } });
        fireEvent.click(screen.getByRole('button', { name: /Golpear a barreira/ }));
        expect(acoes.golpearABarreira.mock.calls[0][0]).toMatchObject({ lado: 'fora', dano: 40 });
    });
});

describe('ExpansoesPainel: Mestre', () => {
    const mestre = (extra = {}) => ({ nome: 'Mestre', minha: ficha(30, 30), isMestre: true, ...extra });
    it('ve Dentro x/y · Fora x/y', () => {
        preparar(mestre({ personagens: { Chefe: chefe('fechada') } }));
        const { container } = render(<ExpansoesPainel />);
        expect(container.textContent).toMatch(/Dentro 1\.000\/1\.000 · Fora 500\/500/);
        expect(container.textContent).not.toMatch(/invertida/);
    });
    it('mostra a etiqueta invertida e os lados trocados', () => {
        preparar(mestre({ personagens: { Chefe: chefe('fechada', { barreira: barreira(true) }) } }));
        const { container } = render(<ExpansoesPainel />);
        expect(container.textContent).toMatch(/Dentro 500\/500 · Fora 1\.000\/1\.000 · invertida \(segredo\)/);
    });
    it('numeros refletem o desgaste', () => {
        const b = barreira(); b.dentro.atual = 0;
        preparar(mestre({ personagens: { Chefe: chefe('fechada', { barreira: b }) } }));
        const { container } = render(<ExpansoesPainel />);
        expect(container.textContent).toMatch(/Dentro 0\/1\.000/);
    });
    it('Aberta: mostra o Totem (no Mapa / ainda nao apareceu)', () => {
        preparar(mestre({ personagens: { Chefe: chefe('aberta', { totem: 'Totem de Chefe (Dominio)' }) } }));
        const r = render(<ExpansoesPainel />);
        expect(r.container.textContent).toMatch(/ainda não apareceu/);
        act(() => { useStore.setState({ personagens: { Chefe: chefe('aberta', { totem: 'Totem de Chefe (Dominio)' }), 'Totem de Chefe (Dominio)': ficha(10, 10, { isNPC: true }) } }); });
        expect(r.container.textContent).toMatch(/no Mapa/);
        expect(r.container.textContent).not.toMatch(/Dentro/);
    });
    it('Liberar: botao so com alguem escolhido; chama liberarNaExpansao; Totens e o dono nao entram na lista', () => {
        preparar(mestre({ personagens: { Chefe: chefe('fechada'), Vilao: ficha(1, 1, { isNPC: true }), 'Totem X': ficha(1, 1, { isNPC: true, totemDe: { dono: 'Chefe' } }) } }));
        render(<ExpansoesPainel />);
        const sel = screen.getByLabelText('Personagem a liberar');
        const opcoes = within(sel).getAllByRole('option').map(o => o.textContent);
        expect(opcoes).toContain('Vilao');
        expect(opcoes).not.toContain('Chefe');
        expect(opcoes.some(o => /Totem X/.test(o))).toBe(false);
        const botao = screen.getByRole('button', { name: 'Liberar' });
        expect((botao).disabled).toBe(true);
        fireEvent.change(sel, { target: { value: 'Vilao' } });
        expect((botao).disabled).toBe(false);
        fireEvent.click(botao);
        expect(acoes.liberarNaExpansao).toHaveBeenCalledWith(expect.objectContaining({ dono: 'Chefe' }), 'Vilao', true);
        expect(sel.value).toBe('');
    });
    it('quem ja esta liberado aparece marcado e o botao vira "Prender de novo"', () => {
        preparar(mestre({ personagens: { Chefe: chefe('fechada', { liberados: ['Vilao'] }), Vilao: ficha(1, 1, { isNPC: true }) } }));
        render(<ExpansoesPainel />);
        const sel = screen.getByLabelText('Personagem a liberar');
        expect(within(sel).getByRole('option', { name: '✓ Vilao' })).toBeTruthy();
        fireEvent.change(sel, { target: { value: 'Vilao' } });
        fireEvent.click(screen.getByRole('button', { name: 'Prender de novo' }));
        expect(acoes.liberarNaExpansao).toHaveBeenCalledWith(expect.anything(), 'Vilao', false);
    });
    it('Desfazer pede confirmacao', () => {
        preparar(mestre({ personagens: { Chefe: chefe('fechada') } }));
        render(<ExpansoesPainel />);
        window.confirm.mockReturnValueOnce(false);
        fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
        expect(acoes.desfazerExpansao).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
        expect(acoes.desfazerExpansao).toHaveBeenCalledTimes(1);
        expect(acoes.desfazerExpansao.mock.calls[0][0].dono).toBe('Chefe');
    });
    it('pedidos de tentativa: 4 botoes; desabilitam apos um clique e chamam resolverTentativa uma vez', () => {
        const pedido = { nome: 'Vilao', dono: 'Chefe', poderId: 'e1', sentido: 'sair', texto: 'forco a porta' };
        preparar(mestre({ personagens: { Chefe: chefe('fechada'), Vilao: ficha(1, 1, { isNPC: true }) }, tentativas: { p1: pedido } }));
        render(<ExpansoesPainel />);
        expect(screen.getByText(/forco a porta/)).toBeTruthy();
        for (const rotulo of ['Recusar', 'Dar vantagem', 'Facilitar muito', 'Sucesso automático']) {
            expect((screen.getByRole('button', { name: rotulo })).disabled).toBe(false);
        }
        const botao = screen.getByRole('button', { name: 'Dar vantagem' });
        fireEvent.click(botao);
        fireEvent.click(botao);
        expect(acoes.resolverTentativa).toHaveBeenCalledTimes(1);
        expect(acoes.resolverTentativa).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1', ajuda: 'vantagem', pedido }));
        for (const rotulo of ['Recusar', 'Dar vantagem', 'Facilitar muito', 'Sucesso automático']) {
            expect((screen.getByRole('button', { name: rotulo })).disabled).toBe(true);
        }
    });
    it('pedidos de outra Expansao nao aparecem aqui', () => {
        preparar(mestre({ personagens: { Chefe: chefe('fechada') }, tentativas: { p1: { nome: 'Vilao', dono: 'Chefe', poderId: 'outra', sentido: 'sair', texto: 'nao me mostre' } } }));
        const { container } = render(<ExpansoesPainel />);
        expect(container.textContent).not.toMatch(/nao me mostre/);
    });
    it('pedidos orfaos: botao de limpar so para o Mestre e apaga cada um', () => {
        preparar(mestre({ personagens: { Chefe: chefe('fechada') }, tentativas: { p1: { nome: 'V', dono: 'Fantasma', poderId: 'e1', sentido: 'sair', texto: 'a' }, p2: { nome: 'V', dono: 'Chefe', poderId: 'e1', sentido: 'sair', texto: 'b' } } }));
        render(<ExpansoesPainel />);
        fireEvent.click(screen.getByRole('button', { name: /Limpar pedidos/ }));
        expect(acoes.apagarTentativa).toHaveBeenCalledTimes(1);
        expect(acoes.apagarTentativa).toHaveBeenCalledWith('p1');
    });
    it('jogador nao ve o botao de limpar orfaos', () => {
        preparar({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada') }, tentativas: { p1: { nome: 'V', dono: 'Fantasma', poderId: 'e1', sentido: 'sair', texto: 'a' } } });
        render(<ExpansoesPainel />);
        expect(screen.queryByRole('button', { name: /Limpar pedidos/ })).toBeNull();
    });
    it('Mestre sozinho (sem ator) na borda tambem ve Tentar; sem ficha nao quebra', () => {
        preparar(mestre({ minha: ficha(14, 10), personagens: { Chefe: chefe('fechada') } }));
        render(<ExpansoesPainel />);
        expect(screen.getByRole('button', { name: /Tentar sair/ })).toBeTruthy();
    });
    it('Mestre atuando como NPC: as acoes sao do NPC e nao tem textarea de tentativa', () => {
        preparar(mestre({ minha: ficha(30, 30), atorCombate: { nome: 'Vilao' }, personagens: { Chefe: chefe('fechada'), Vilao: ficha(16, 10, { isNPC: true }) } }));
        render(<ExpansoesPainel />);
        fireEvent.click(screen.getByRole('button', { name: /Tentar entrar/ }));
        expect(acoes.tentarAtravessar.mock.calls[0][0]).toMatchObject({ nomeMover: 'Vilao', sentido: 'entrar' });
        expect(screen.queryByLabelText('Como você tenta atravessar')).toBeNull();
    });
    it('Mestre como NPC dono da Expansao: sem acoes de atravessar', () => {
        preparar(mestre({ atorCombate: { nome: 'Chefe' }, personagens: { Chefe: chefe('fechada') } }));
        render(<ExpansoesPainel />);
        expect(screen.queryByRole('button', { name: /Tentar|Golpear/ })).toBeNull();
    });
});
