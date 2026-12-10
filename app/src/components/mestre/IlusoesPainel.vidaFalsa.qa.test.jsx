import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/ilusoes', () => ({
    adicionarIlusao: vi.fn(), atualizarIlusao: vi.fn(), removerIlusao: vi.fn(),
    adicionarEfeitoMapa: vi.fn(), removerEfeitoMapa: vi.fn(), adicionarMensagemIlusao: vi.fn(), removerMensagemIlusao: vi.fn(),
}));

import IlusoesPainel from './IlusoesPainel';
import useStore from '../../stores/useStore';
import { MARCA_FANTASMA } from '../../core/ilusoes';
import { adicionarEfeitoMapa, removerEfeitoMapa } from '../../services/ilusoes';

const aviso = vi.fn();
const stat = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({ vida: { ...stat(1000), atual: 1000 }, forca: stat(100), poderes: [], inventario: [], passivas: [], combate: {}, ...extra });
const GENJ = { id: 'p1', nome: 'Miragem', ativa: true, maestria: 40, genjutsu: { rank: 5, sentidos: ['visao'] } };
const ilusao = (extra = {}) => ({ id: 'i1', usuario: 'Mestre1', poderId: 'p1', poderNome: 'Miragem', rank: 5, maestria: 40, sentidos: ['visao'], criadoEm: 1, alvos: [{ nome: 'Alice', estado: 'oculta', cd: 12 }], ...extra });
function preparar(il = ilusao()) {
    useStore.setState({
        isMestre: true, adicionarAviso: aviso, divisorPoderMesa: 1,
        personagens: { Mestre1: ficha({ poderes: [GENJ] }), Alice: ficha(), Bruno: ficha(), Carla: ficha() },
        cenario: { ativa: 'cena-x', ilusoes: { i1: il } },
    });
}
const sel = (re) => screen.getByLabelText(re);
const mudar = (r, v) => fireEvent.change(sel(r), { target: { value: v } });
const clicar = (n) => fireEvent.click(screen.getByRole('button', { name: n }));
beforeEach(() => { vi.clearAllMocks(); adicionarEfeitoMapa.mockResolvedValue(true); removerEfeitoMapa.mockResolvedValue(true); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, cenario: {} }); });

describe('IlusoesPainel - Vida falsa', () => {
    it('tipo "Vida falsa" existe, mostra quem + % e nao mostra X/Y nem Escolher no Mapa', () => {
        preparar();
        render(<IlusoesPainel />);
        expect([...sel('Tipo de efeito no Mapa').options].map(o => o.textContent)).toContain('❤️ Vida falsa');
        mudar('Tipo de efeito no Mapa', 'vida');
        expect(sel('Quem é afetado no Mapa')).toBeTruthy();
        expect(sel('Porcentagem de Vida que o enganado vê')).toBeTruthy();
        expect(screen.queryByLabelText('Casa X')).toBeNull();
        expect(screen.queryByLabelText('Casa Y')).toBeNull();
        expect(screen.queryByRole('button', { name: /Escolher no Mapa/ })).toBeNull();
    });
    it('envia efeito vida com pct arredondado/limitado e cena ativa', async () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'vida');
        mudar('Quem é afetado no Mapa', 'Bruno');
        mudar('Porcentagem de Vida que o enganado vê', '250');
        clicar(/\+ Efeito no Mapa/);
        await waitFor(() => expect(adicionarEfeitoMapa).toHaveBeenCalledTimes(1));
        expect(adicionarEfeitoMapa.mock.calls[0][0]).toBe('i1');
        expect(adicionarEfeitoMapa.mock.calls[0][1]).toMatchObject({ tipo: 'vida', quem: 'Bruno', pct: 100, cena: 'cena-x' });
    });
    it('pct 0 e aceito', async () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'vida');
        mudar('Quem é afetado no Mapa', 'Bruno');
        mudar('Porcentagem de Vida que o enganado vê', '0');
        clicar(/\+ Efeito no Mapa/);
        await waitFor(() => expect(adicionarEfeitoMapa).toHaveBeenCalled());
        expect(adicionarEfeitoMapa.mock.calls[0][1].pct).toBe(0);
    });
    it.each([['sem %', 'Bruno', ''], ['sem quem', '', '50'], ['% negativo texto', 'Bruno', 'abc']])('validacao: %s -> aviso e nao grava', async (_n, quem, pct) => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'vida');
        if (quem) mudar('Quem é afetado no Mapa', quem);
        mudar('Porcentagem de Vida que o enganado vê', pct);
        clicar(/\+ Efeito no Mapa/);
        await Promise.resolve();
        expect(adicionarEfeitoMapa).not.toHaveBeenCalled();
        expect(aviso).toHaveBeenCalled();
    });
    it('enganado (Alice) e opcao de quem no tipo vida (a propria Vida)', () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'vida');
        const ops = [...sel('Quem é afetado no Mapa').options].map(o => o.value).filter(Boolean);
        expect(ops).toContain('Alice');
        expect(ops).toEqual(expect.arrayContaining(['Bruno', 'Carla', 'Mestre1']));
    });
    it('a Vida falsa do proprio enganado e gravada', async () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'vida');
        mudar('Quem é afetado no Mapa', 'Alice');
        mudar('Porcentagem de Vida que o enganado vê', '10');
        clicar(/\+ Efeito no Mapa/);
        await Promise.resolve();
        expect(adicionarEfeitoMapa).toHaveBeenCalled();
    });
    it('oferece as figuras falsas da mesma ilusao (valor com marca invisivel) so no tipo vida', async () => {
        const f = { id: 'f1', tipo: 'fantasma', nome: 'Vulto', x: 1, y: 1, cena: 'cena-x', criadoEm: 1 };
        preparar(ilusao({ mapa: { f1: f } }));
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'esconder');
        expect([...sel('Quem é afetado no Mapa').options].map(o => o.value)).not.toContain(`Vulto${MARCA_FANTASMA}`);
        mudar('Tipo de efeito no Mapa', 'vida');
        const op = [...sel('Quem é afetado no Mapa').options].find(o => o.value === `Vulto${MARCA_FANTASMA}`);
        expect(op).toBeTruthy();
        expect(op.textContent).toContain('Vulto');
        mudar('Quem é afetado no Mapa', `Vulto${MARCA_FANTASMA}`);
        mudar('Porcentagem de Vida que o enganado vê', '15');
        clicar(/\+ Efeito no Mapa/);
        await waitFor(() => expect(adicionarEfeitoMapa).toHaveBeenCalled());
        expect(adicionarEfeitoMapa.mock.calls[0][1]).toMatchObject({ tipo: 'vida', quem: `Vulto${MARCA_FANTASMA}`, pct: 15 });
    });
    it('lista: rotulo com a % e sem a marca invisivel, sem "em x,y"', () => {
        const f = { id: 'f1', tipo: 'fantasma', nome: 'Vulto', x: 1, y: 1, cena: 'cena-x', criadoEm: 1 };
        const v = { id: 'v1', tipo: 'vida', quem: `Vulto${MARCA_FANTASMA}`, pct: 15, cena: 'cena-x', criadoEm: 2 };
        const v2 = { id: 'v2', tipo: 'vida', quem: 'Bruno', pct: 80, cena: 'outra', criadoEm: 3 };
        preparar(ilusao({ mapa: { f1: f, v1: v, v2 } }));
        const { container } = render(<IlusoesPainel />);
        const itens = [...container.querySelectorAll('.ilusoes-mapa-item span')].map(s => s.textContent);
        const l1 = itens.find(t => t.includes('15%'));
        expect(l1).toBe('❤️ Vida falsa Vulto com 15% da Vida');
        expect(l1).not.toContain(MARCA_FANTASMA);
        expect(l1).not.toMatch(/ em \d/);
        const l2 = itens.find(t => t.includes('80%'));
        expect(l2).toContain('Bruno');
        expect(l2).toContain('outra cena');
        expect(itens.find(t => t.includes('Figura falsa'))).toContain('"Vulto"');
    });
    it('remover efeito de vida chama o servico', () => {
        preparar(ilusao({ mapa: { v1: { id: 'v1', tipo: 'vida', quem: 'Bruno', pct: 5, cena: 'cena-x', criadoEm: 2 } } }));
        render(<IlusoesPainel />);
        fireEvent.click(screen.getByRole('button', { name: 'Remover efeito do Mapa' }));
        expect(removerEfeitoMapa).toHaveBeenCalledWith('i1', 'v1');
    });
});

describe('IlusoesPainel - outros tipos de efeito (regressao)', () => {
    it('esconder: sem X/Y, sem %, sem Escolher no Mapa; grava', async () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'esconder');
        expect(screen.queryByLabelText('Casa X')).toBeNull();
        expect(screen.queryByLabelText('Porcentagem de Vida que o enganado vê')).toBeNull();
        expect(screen.queryByRole('button', { name: /Escolher no Mapa/ })).toBeNull();
        mudar('Quem é afetado no Mapa', 'Bruno');
        clicar(/\+ Efeito no Mapa/);
        await waitFor(() => expect(adicionarEfeitoMapa).toHaveBeenCalled());
        expect(adicionarEfeitoMapa.mock.calls[0][1]).toMatchObject({ tipo: 'esconder', quem: 'Bruno' });
    });
    it('deslocar: X/Y e Escolher no Mapa presentes, sem %', async () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'deslocar');
        expect(sel('Casa X')).toBeTruthy();
        expect(screen.getByRole('button', { name: /Escolher no Mapa/ })).toBeTruthy();
        expect(screen.queryByLabelText('Porcentagem de Vida que o enganado vê')).toBeNull();
        mudar('Quem é afetado no Mapa', 'Bruno'); mudar('Casa X', '3'); mudar('Casa Y', '4');
        clicar(/\+ Efeito no Mapa/);
        await waitFor(() => expect(adicionarEfeitoMapa).toHaveBeenCalled());
        expect(adicionarEfeitoMapa.mock.calls[0][1]).toMatchObject({ tipo: 'deslocar', quem: 'Bruno', x: 3, y: 4 });
    });
    it('fantasma (tipo padrao): X/Y, nome, sem %; grava', async () => {
        preparar();
        render(<IlusoesPainel />);
        expect(sel('Casa X')).toBeTruthy();
        expect(screen.queryByLabelText('Porcentagem de Vida que o enganado vê')).toBeNull();
        mudar('Nome da figura falsa', 'Vulto'); mudar('Casa X', '1'); mudar('Casa Y', '2');
        clicar(/\+ Efeito no Mapa/);
        await waitFor(() => expect(adicionarEfeitoMapa).toHaveBeenCalled());
        expect(adicionarEfeitoMapa.mock.calls[0][1]).toMatchObject({ tipo: 'fantasma', nome: 'Vulto', x: 1, y: 2 });
    });
    it('lista de esconder/deslocar/fantasma mantem rotulos antigos', () => {
        preparar(ilusao({ mapa: {
            a: { id: 'a', tipo: 'esconder', quem: 'Bruno', cena: 'cena-x', criadoEm: 1 },
            b: { id: 'b', tipo: 'deslocar', quem: 'Carla', x: 2, y: 3, cena: 'cena-x', criadoEm: 2 },
            c: { id: 'c', tipo: 'fantasma', nome: 'Vulto', imitar: 'Bruno', x: 4, y: 5, cena: 'cena-x', criadoEm: 3 },
        } }));
        const { container } = render(<IlusoesPainel />);
        const itens = [...container.querySelectorAll('.ilusoes-mapa-item span')].map(s => s.textContent);
        expect(itens).toContain('🙈 Esconder Bruno');
        expect(itens).toContain('↔️ Deslocar Carla em 2,3');
        expect(itens).toContain('👻 Figura falsa "Vulto" (rosto de Bruno) em 4,5');
    });
    it('Escolher no Mapa continua funcionando para deslocar (grava escolhendoCasa)', () => {
        preparar();
        render(<IlusoesPainel />);
        mudar('Tipo de efeito no Mapa', 'deslocar');
        mudar('Quem é afetado no Mapa', 'Bruno');
        clicar(/Escolher no Mapa/);
        expect(useStore.getState().escolhendoCasa).toMatchObject({ ilusaoId: 'i1' });
        useStore.setState({ escolhendoCasa: null });
    });
});
