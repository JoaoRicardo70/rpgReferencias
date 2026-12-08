import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/ilusoes', () => ({ adicionarIlusao: vi.fn(), atualizarIlusao: vi.fn(), removerIlusao: vi.fn() }));
vi.mock('../../services/concessaoCapacidades', () => ({ darCapacidade: vi.fn(), ensinarCapacidade: vi.fn() }));
vi.mock('../../services/firebase-sync', async (orig) => ({ ...(await orig()), revelarEntradaFeed: vi.fn() }));

import IlusoesPainel from './IlusoesPainel';
import ConcederPainel from '../compendio/ConcederPainel';
import FeedCombate from '../feed/FeedCombate';
import useStore from '../../stores/useStore';
import { adicionarIlusao } from '../../services/ilusoes';
import { darCapacidade } from '../../services/concessaoCapacidades';

const stat = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({ vida: { ...stat(1000), atual: 1000 }, forca: stat(100), poderes: [], inventario: [], passivas: [], combate: {}, ...extra });
const G = { rank: 4, sentidos: ['visao'] };
const poder = { id: 2, nome: 'Olho Rubro', categoria: 'habilidade', ativa: false, habilidades: [{ id: 'a', nome: 'Preso', genjutsu: G }, { id: 'b', nome: 'Solto', genjutsu: G, semPoderLigado: true }] };

beforeEach(() => {
    vi.clearAllMocks();
    adicionarIlusao.mockResolvedValue(true);
    darCapacidade.mockResolvedValue({ dados: ['Borin'], falhas: [] });
    useStore.setState({ isMestre: true, meuNome: 'Narrador', minhaFicha: ficha(), adicionarAviso: vi.fn(), divisorPoderMesa: 1, cenario: {}, feedCombate: [], personagens: { Aria: ficha({ poderes: [poder] }), Borin: ficha() } });
});
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, cenario: {}, feedCombate: [] }); });

const escolher = (chave) => {
    fireEvent.change(screen.getByLabelText('Quem usa o Genjutsu'), { target: { value: 'Aria' } });
    fireEvent.change(screen.getByLabelText('Qual Genjutsu'), { target: { value: chave } });
};

describe('IlusoesPainel - Genjutsu de Habilidade', () => {
    it('lista as duas, com o rotulo de desligado so na presa ao Poder', () => {
        render(<IlusoesPainel />); escolher('');
        expect([...screen.getByLabelText('Qual Genjutsu').options].slice(1).map(o => o.textContent))
            .toEqual(['Olho Rubro › Preso (Rank 4, desligado)', 'Olho Rubro › Solto (Rank 4)']);
    });
    it('nota e origem da habilidade sem ativacao', async () => {
        render(<IlusoesPainel />); escolher('h:2:b');
        expect(screen.getByText(/^Habilidade sem ativação: a ilusão dura/)).toBeTruthy();
        fireEvent.click(screen.getByRole('checkbox', { name: /^Borin/ }));
        fireEvent.click(screen.getByRole('button', { name: /Aplicar Genjutsu/ }));
        await waitFor(() => expect(adicionarIlusao).toHaveBeenCalled());
        expect(adicionarIlusao.mock.calls[0][0]).toMatchObject({ origem: 'livre', poderId: '2', rank: 4 });
    });
    it('presa ao Poder desligado avisa', () => {
        render(<IlusoesPainel />); escolher('h:2:a');
        expect(screen.getByText(/Este Poder está desligado/)).toBeTruthy();
        expect(screen.queryByText(/Habilidade sem ativação/)).toBeNull();
    });
    it.each([['livre', 'mantida'], [undefined, 'Poder desligado: encerrada']])('selo com origem %s', (origem, esperado) => {
        useStore.setState({ cenario: { ilusoes: { i1: { id: 'i1', usuario: 'Aria', poderId: '2', poderNome: 'X', origem, rank: 4, maestria: 1, sentidos: ['visao'], criadoEm: 1, alvos: [{ nome: 'Borin', estado: 'oculta', cd: 12 }] } } } });
        render(<IlusoesPainel />);
        expect(document.querySelector('.ilusoes-selo').textContent).toBe(esperado);
    });
});

describe('ConcederPainel - escolher habilidades', () => {
    const cap = (item) => ({ chave: 'k', dono: 'Aria', tipo: 'poder', nome: item.nome, item, copiavel: true });
    it('todas marcadas por padrao; desmarcada nao vai', async () => {
        render(<ConcederPainel cap={cap(poder)} />);
        const preso = screen.getByRole('checkbox', { name: /Preso/ });
        expect(preso.checked).toBe(true);
        fireEvent.click(preso);
        fireEvent.click(screen.getByRole('button', { name: /^Borin/ }));
        fireEvent.click(screen.getByRole('button', { name: /Dar/ }));
        await waitFor(() => expect(darCapacidade).toHaveBeenCalled());
        expect(darCapacidade.mock.calls[0][0].item.habilidades.map(h => h.id)).toEqual(['b']);
        expect(poder.habilidades).toHaveLength(2);
    });
    it('sem habilidades nao mostra a secao', () => {
        render(<ConcederPainel cap={cap({ id: 3, nome: 'Liso', categoria: 'habilidade' })} />);
        expect(screen.queryByText('Habilidades que vão')).toBeNull();
    });
});

describe('FeedCombate - linha em segredo', () => {
    const entrada = (extra = {}) => ({ _chave: 'k1', tipo: 'sistema', nome: 'SISTEMA', texto: 'Aria usou Limbo', privado: true, ...extra });
    it('Mestre ve com o rotulo proprio', () => {
        useStore.setState({ feedCombate: [entrada({ rotuloPrivado: '🔒 Habilidade em segredo: só o Mestre vê' })] });
        render(<FeedCombate />);
        expect(screen.getByText('🔒 Habilidade em segredo: só o Mestre vê')).toBeTruthy();
        expect(screen.getByText(/Aria usou Limbo/)).toBeTruthy();
    });
    it('sem rotulo proprio mantem o texto antigo', () => {
        useStore.setState({ feedCombate: [entrada()] });
        render(<FeedCombate />);
        expect(screen.getByText('🔒 Rolagem do Mestre: só você vê')).toBeTruthy();
    });
    it('jogador nao ve a linha nem o rotulo', () => {
        useStore.setState({ isMestre: false, meuNome: 'Aria', feedCombate: [entrada({ rotuloPrivado: '🔒 Habilidade em segredo: só o Mestre vê' })] });
        render(<FeedCombate />);
        expect(screen.queryByText(/Aria usou Limbo/)).toBeNull();
        expect(screen.queryByText(/Habilidade em segredo/)).toBeNull();
    });
});
