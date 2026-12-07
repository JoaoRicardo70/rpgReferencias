import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/ilusoes', () => ({ adicionarIlusao: vi.fn(), atualizarIlusao: vi.fn(), removerIlusao: vi.fn() }));

import IlusoesPainel from './IlusoesPainel';
import useStore from '../../stores/useStore';
import { adicionarIlusao } from '../../services/ilusoes';

const stat = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({ vida: { ...stat(1000), atual: 1000 }, forca: stat(100), poderes: [], inventario: [], passivas: [], combate: {}, ...extra });
const G = { rank: 4, sentidos: ['visao'] };
const aria = (formaAtivaId = null) => ficha({
    poderes: [{ id: 2, nome: 'Máscara', ativa: false, maestria: 70, formaAtivaId, formas: [{ id: 21, nome: 'Névoa', genjutsu: G }] }],
    ataquesElementais: [{ id: 31, nome: 'Miragem', genjutsu: { rank: 7, sentidos: ['tato'], maestria: 55 } }],
});
const preparar = ({ ficha: f = aria(), ilusoes } = {}) => useStore.setState({
    isMestre: true, adicionarAviso: vi.fn(), divisorPoderMesa: 1,
    personagens: { Aria: f, Borin: ficha() }, cenario: ilusoes ? { ilusoes } : {},
});
const qual = () => screen.getByLabelText('Qual Genjutsu');
const escolher = (chave) => {
    fireEvent.change(screen.getByLabelText('Quem usa o Genjutsu'), { target: { value: 'Aria' } });
    fireEvent.change(qual(), { target: { value: chave } });
};
const aplicar = () => {
    fireEvent.click(screen.getByRole('checkbox', { name: /^Borin/ }));
    fireEvent.click(screen.getByRole('button', { name: /Aplicar Genjutsu/ }));
};
const reg = (extra) => ({ id: 'i1', usuario: 'Aria', poderId: '2', poderNome: 'X', rank: 4, maestria: 10, sentidos: ['visao'], criadoEm: 1, alvos: [{ nome: 'Borin', estado: 'oculta', cd: 12 }], ...extra });
const selo = () => document.querySelector('.ilusoes-selo').textContent;

beforeEach(() => { vi.clearAllMocks(); adicionarIlusao.mockResolvedValue(true); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, cenario: {} }); });

describe('IlusoesPainel - Forma e Técnica', () => {
    it('lista Forma desligada e Técnica com rótulos', () => {
        preparar(); render(<IlusoesPainel />); escolher('');
        const textos = [...qual().options].slice(1).map(o => o.textContent);
        expect(textos).toEqual(['Máscara › Névoa (Rank 4, Forma desligada)', 'Miragem (Rank 7)']);
    });
    it('Forma desligada mostra o aviso; ligada não', () => {
        preparar(); render(<IlusoesPainel />); escolher('f:2:21');
        expect(screen.getByText(/Esta Forma está desligada/)).toBeTruthy();
        cleanup();
        preparar({ ficha: aria(21) }); render(<IlusoesPainel />); escolher('f:2:21');
        expect(screen.queryByText(/Esta Forma está desligada/)).toBeNull();
    });
    it('aplica o Genjutsu de Forma com origem e formaId', async () => {
        preparar({ ficha: aria(21) }); render(<IlusoesPainel />); escolher('f:2:21'); aplicar();
        await waitFor(() => expect(adicionarIlusao).toHaveBeenCalled());
        expect(adicionarIlusao.mock.calls[0][0]).toMatchObject({ origem: 'forma', poderId: '2', formaId: '21', maestria: 70 });
    });
    it('aplica o Genjutsu de Técnica com a maestria dela e mostra a nota', async () => {
        preparar(); render(<IlusoesPainel />); escolher('t:31');
        expect(screen.getByText(/^Técnica elemental: a ilusão dura/)).toBeTruthy();
        aplicar();
        await waitFor(() => expect(adicionarIlusao).toHaveBeenCalled());
        expect(adicionarIlusao.mock.calls[0][0]).toMatchObject({ origem: 'tecnica', poderId: '31', maestria: 55, rank: 7 });
    });
    it.each([
        ['antigo sem origem, Poder desligado', {}, 21, 'Poder desligado: encerrada'],
        ['Forma desligada', { origem: 'forma', formaId: '21' }, null, 'Forma desligada: encerrada'],
        ['Forma ligada', { origem: 'forma', formaId: '21' }, 21, 'mantida'],
        ['Técnica', { origem: 'tecnica', poderId: '31' }, null, 'mantida'],
    ])('selo: %s', (_n, extra, ativa, esperado) => {
        preparar({ ficha: aria(ativa), ilusoes: { i1: reg(extra) } });
        render(<IlusoesPainel />);
        expect(selo()).toBe(esperado);
    });
    it('Técnica sem a ficha do usuário', () => {
        preparar({ ilusoes: { i1: reg({ origem: 'tecnica', usuario: 'Sumido' }) } });
        render(<IlusoesPainel />);
        expect(selo()).toBe('sem a ficha do usuário');
    });
});
