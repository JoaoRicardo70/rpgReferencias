import React from 'react';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const estado = vi.hoisted(() => ({ mesa: null, avisar: null }));
vi.mock('../../services/itensMesa', () => ({
    escutarItens: (f) => { estado.avisar = f; f(estado.mesa); return () => {}; },
    salvarEntrada: vi.fn(async () => ({ ok: true })), pedirItem: vi.fn(async () => ({ ok: true })), entregarItem: vi.fn(async () => ({ dados: ['Ana'], falhas: [] })),
    apagarEntrada: vi.fn(async () => ({ ok: true })), mostrarEntrada: vi.fn(), restaurarEntrada: vi.fn(), aprovarItem: vi.fn(async () => ({ ok: true })),
    aprovarForja: vi.fn(), tirarPedido: vi.fn(async () => ({ ok: true })), pedirForja: vi.fn(async () => ({ ok: true })), oferecerTroca: vi.fn(async () => ({ ok: true })),
    aceitarTroca: vi.fn(async () => ({ ok: true })), encerrarTroca: vi.fn(async () => ({ ok: true })), salvarTaxas: vi.fn(), apagarTaxa: vi.fn(), converterMaterial: vi.fn(),
}));
import * as servico from '../../services/itensMesa';
import useStore from '../../stores/useStore';
import CatalogoItens from './CatalogoItens';

const ferro = { id: 1, nome: 'Ferro', tipo: 'mundano', quantidade: 10 };
const VAZIA = { catalogo: {}, ocultos: {}, pedidos: {}, trocas: {}, taxas: {} };
const forja = { id: 'ped_1_1', tipo: 'forja', de: 'Ana', nome: 'Aurora', ideia: 'Espada', tipoItem: 'arma', materiais: [{ id: 1, nome: 'Ferro', qtd: 4 }], em: 1 };
const abrir = (parte) => fireEvent.click(screen.getByRole('tab', { name: new RegExp(parte) }));
const clicar = async (el) => { await act(async () => { fireEvent.click(el); }); };
const cartao = (nome) => screen.getByText(nome, { selector: 'strong' }).closest('.registro-item');

beforeEach(() => {
    vi.clearAllMocks();
    estado.mesa = { ...VAZIA };
    useStore.setState({ mesaId: 'm', meuNome: 'Ana', isMestre: false, minhaFicha: { inventario: [ferro] }, personagens: { Ana: { inventario: [ferro] }, Bia: { inventario: [] } }, adicionarAviso: vi.fn() });
});
afterEach(cleanup);

describe('Catálogo de Itens', () => {
    it('jogador busca, escolhe a raridade e pede; não vê os botões do Mestre', async () => {
        render(<CatalogoItens />);
        fireEvent.change(screen.getByLabelText('Buscar item'), { target: { value: 'katana' } });
        const c = within(cartao('Katana'));
        expect(c.getByText('50d4')).toBeTruthy();
        fireEvent.click(c.getByRole('button', { name: 'Avançada' }));
        expect(c.getByText('100d4')).toBeTruthy();
        expect(c.queryByText(/Entregar/)).toBeNull();
        expect(screen.queryByText('➕ Novo item')).toBeNull();
        fireEvent.click(c.getByText('📨 Pedir'));
        await clicar(c.getByText('Enviar pedido'));
        expect(servico.pedirItem.mock.calls[0][0]).toMatchObject({ raridade: 'avançada', entrada: { nome: 'Katana' } });
    });
    it('Mestre cria uma armadura com bônus', async () => {
        useStore.setState({ isMestre: true });
        render(<CatalogoItens />);
        fireEvent.click(screen.getByText('➕ Novo item'));
        fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Peitoral' } });
        fireEvent.click(within(screen.getByRole('group', { name: 'Raridades do item' })).getByText('Rara'));
        fireEvent.change(screen.getByLabelText('Atributo do buff'), { target: { value: 'resistencia' } });
        fireEvent.change(screen.getByLabelText('Valor do buff'), { target: { value: '5' } });
        fireEvent.click(screen.getByText('➕ Buff'));
        await clicar(screen.getByText('💾 Salvar no catálogo'));
        const e = servico.salvarEntrada.mock.calls[0][0];
        expect(e).toMatchObject({ nome: 'Peitoral', grupo: 'armaduras' });
        expect(Object.keys(e.versoes)).toEqual(['comum', 'rara']);
        expect(e.versoes.rara.efeitosPassivos[0]).toMatchObject({ atributo: 'resistencia', valor: 5 });
    });
    it('Forja: gasto acima do que há nem sai; se falhar depois, a peça montada continua lá e o erro aparece nos avisos', async () => {
        estado.mesa = { ...VAZIA, pedidos: { ped_1_1: forja } };
        useStore.setState({ meuNome: 'Natsu', isMestre: true });
        // Como no Firebase de verdade: o pedido some da lista e volta quando a gravação falha.
        servico.aprovarForja.mockImplementation(async () => { act(() => estado.avisar({ ...VAZIA })); act(() => estado.avisar(estado.mesa)); return { ok: false, erro: 'O servidor recusou.' }; });
        render(<CatalogoItens />);
        abrir('Pedidos');
        fireEvent.change(screen.getByLabelText('Gasto de Ferro'), { target: { value: '15' } });
        await clicar(screen.getByText('⚒️ Aprovar e forjar'));
        expect(screen.getByRole('alert').textContent).toBe('Falta Ferro (tem 10 de 15).');
        expect(servico.aprovarForja).not.toHaveBeenCalled();
        fireEvent.change(screen.getByLabelText('Gasto de Ferro'), { target: { value: '7' } });
        fireEvent.change(screen.getByLabelText('Raridade'), { target: { value: 'lendaria' } });
        await clicar(screen.getByText('⚒️ Aprovar e forjar'));
        expect(servico.aprovarForja.mock.calls[0][1]).toMatchObject({ gastos: [{ id: 1, qtd: '7' }], item: { nome: 'Aurora', raridade: 'lendaria', dadosQtd: 125, dadosFaces: 4 } });
        expect(useStore.getState().adicionarAviso).toHaveBeenCalledWith('O servidor recusou.', 'alerta');
        expect(screen.getByLabelText('Gasto de Ferro').value).toBe('7');
        expect(screen.getByLabelText('Raridade').value).toBe('lendaria');
    });
    it('troca: sem o que foi pedido não dá para aceitar; com, mostra o que sai', async () => {
        const t = { id: 'tro_1_1', de: 'Bia', para: 'Ana', oferta: [{ id: 9, nome: 'Mithril', tipo: 'mundano', quantidade: 1 }], pede: [{ nome: 'Ferro', qtd: 11 }], em: 1 };
        estado.mesa = { ...VAZIA, trocas: { tro_1_1: t } };
        render(<CatalogoItens />);
        abrir('Troca');
        expect(screen.getByText('Aceitar').disabled).toBe(true);
        act(() => estado.avisar({ ...VAZIA, trocas: { tro_1_1: { ...t, pede: [{ nome: 'ferro', qtd: 3 }] } } }));
        expect(screen.getByText(/Ao aceitar, sai da sua ficha: 3× Ferro \(Comum\)/)).toBeTruthy();
        await clicar(screen.getByText('Aceitar'));
        expect(servico.aceitarTroca).toHaveBeenCalledTimes(1);
    });
});
