import React from 'react';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const estado = vi.hoisted(() => ({ mesa: null }));
vi.mock('../../services/itensMesa', () => ({
    escutarItens: (f) => { f(estado.mesa); return () => {}; },
    salvarEntrada: vi.fn(async () => ({ ok: true })), pedirItem: vi.fn(), entregarItem: vi.fn(), apagarEntrada: vi.fn(async () => ({ ok: true })), mostrarEntrada: vi.fn(), restaurarEntrada: vi.fn(),
    aprovarItem: vi.fn(async () => ({ ok: true })), aprovarForja: vi.fn(async () => ({ ok: true })), tirarPedido: vi.fn(), pedirForja: vi.fn(async () => ({ ok: true })), oferecerTroca: vi.fn(async () => ({ ok: true })),
    aceitarTroca: vi.fn(), encerrarTroca: vi.fn(), salvarTaxas: vi.fn(), apagarTaxa: vi.fn(), converterMaterial: vi.fn(),
}));
import * as servico from '../../services/itensMesa';
import useStore from '../../stores/useStore';
import CatalogoItens from './CatalogoItens';

const ferro = { id: 1, nome: 'Ferro', tipo: 'mundano', quantidade: 10 };
const VAZIA = { catalogo: {}, ocultos: {}, pedidos: {}, trocas: {}, taxas: {} };
const abrir = (p) => fireEvent.click(screen.getByRole('tab', { name: new RegExp(p) }));
const clicar = async (el) => { await act(async () => { fireEvent.click(el); }); };
const mestre = () => useStore.setState({ isMestre: true, meuNome: 'GM' });

beforeEach(() => {
    vi.clearAllMocks();
    estado.mesa = { ...VAZIA };
    useStore.setState({ mesaId: 'm', meuNome: 'Ana', isMestre: false, minhaFicha: { inventario: [ferro] }, personagens: { Ana: { inventario: [ferro] }, Bia: { inventario: [] } }, adicionarAviso: vi.fn() });
});
afterEach(cleanup);

describe('Catálogo de Itens (QA)', () => {
    it('Forja: separar mais do que tem não envia; duplo clique envia uma vez', async () => {
        render(<CatalogoItens />);
        abrir('Forja');
        fireEvent.change(screen.getByLabelText('Nome da peça'), { target: { value: 'X' } });
        fireEvent.change(screen.getByLabelText('A ideia'), { target: { value: 'Y' } });
        fireEvent.change(screen.getByLabelText('Usar Ferro'), { target: { value: '11' } });
        await clicar(screen.getByText(/Enviar ideia/));
        expect(servico.pedirForja).not.toHaveBeenCalled();
        fireEvent.change(screen.getByLabelText('Usar Ferro'), { target: { value: '2.5' } });
        const b = screen.getByText(/Enviar ideia/);
        await act(async () => { fireEvent.click(b); fireEvent.click(b); });
        expect(servico.pedirForja).toHaveBeenCalledTimes(1);
        expect(servico.pedirForja.mock.calls[0][0].materiais).toEqual([{ id: 1, nome: 'Ferro', qtd: '2.5' }]);
    });
    it('Troca: duplo clique em oferecer chama o serviço uma vez', async () => {
        render(<CatalogoItens />);
        abrir('Troca');
        fireEvent.change(screen.getByLabelText('Trocar com'), { target: { value: 'Bia' } });
        fireEvent.change(screen.getByLabelText('Oferecer Ferro'), { target: { value: '1' } });
        const b = screen.getByText(/Oferecer troca/);
        await act(async () => { fireEvent.click(b); fireEvent.click(b); });
        expect(servico.oferecerTroca).toHaveBeenCalledTimes(1);
    });
    it('Mestre vê a raridade que vai ser aprovada quando a pedida saiu do catálogo', async () => {
        mestre();
        estado.mesa = { ...VAZIA, catalogo: { item_1: { id: 'item_1', nome: 'Elmo', grupo: 'armaduras', versoes: { rara: {} } } }, pedidos: { a: { id: 'ped_1', tipo: 'item', de: 'Ana', itemId: 'item_1', nome: 'Elmo', raridade: 'comum', qtd: 1 } } };
        render(<CatalogoItens />);
        abrir('Pedidos');
        const select = screen.getByLabelText('Raridade');
        await clicar(screen.getByText('Aprovar e entregar'));
        expect(servico.aprovarItem.mock.calls[0][1].raridade).toBe(select.value);
    });
    it('Mestre muda uma armadura para arma sem tocar nos dados: sai com o dado padrão', async () => {
        mestre();
        estado.mesa = { ...VAZIA, catalogo: { item_1: { id: 'item_1', nome: 'Manopla velha', grupo: 'armaduras', versoes: { rara: { dadosQtd: 0, dadosFaces: 0, alcance: 0 } } } } };
        render(<CatalogoItens />);
        fireEvent.change(screen.getByLabelText('Buscar item'), { target: { value: 'manopla velha' } });
        fireEvent.click(screen.getByText('✏️ Editar'));
        fireEvent.change(screen.getByLabelText('Categoria'), { target: { value: 'armas' } });
        await clicar(screen.getByText('💾 Salvar no catálogo'));
        expect(servico.salvarEntrada.mock.calls[0][0].versoes.rara).toMatchObject({ dadosQtd: 75, dadosFaces: 5 });
    });
    it('apagar item da mesa pede confirmação; "Mostrar mais" revela o resto', async () => {
        mestre();
        estado.mesa = { ...VAZIA, catalogo: { item_1: { id: 'item_1', nome: 'Coisa única', grupo: 'materiais', versoes: { comum: {} } } } };
        render(<CatalogoItens />);
        expect(screen.getByText(/Mostrar mais/)).toBeTruthy();
        fireEvent.change(screen.getByLabelText('Buscar item'), { target: { value: 'COISA UNICA' } });
        const c = within(screen.getByText('Coisa única').closest('.registro-item'));
        await clicar(c.getByText('🗑️ Apagar'));
        expect(servico.apagarEntrada).not.toHaveBeenCalled();
        await clicar(c.getByText('Apagar mesmo?'));
        expect(servico.apagarEntrada).toHaveBeenCalledTimes(1);
    });
});
