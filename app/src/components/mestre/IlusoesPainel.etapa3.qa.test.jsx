import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/ilusoes', () => ({
    adicionarIlusao: vi.fn(), atualizarIlusao: vi.fn(), removerIlusao: vi.fn(),
    adicionarEfeitoMapa: vi.fn(), removerEfeitoMapa: vi.fn(), adicionarMensagemIlusao: vi.fn(), removerMensagemIlusao: vi.fn(),
    adicionarFeedFalso: vi.fn(), removerFeedFalso: vi.fn(),
}));

import IlusoesPainel from './IlusoesPainel';
import useStore from '../../stores/useStore';
import { adicionarFeedFalso, removerFeedFalso } from '../../services/ilusoes';
import { LIMITE_TEXTO_FEED_FALSO } from '../../core/ilusoes';

const aviso = vi.fn();
const stat = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({ vida: { ...stat(1000), atual: 1000 }, forca: stat(100), poderes: [], inventario: [], passivas: [], combate: {}, ...extra });
const GENJ = { id: 'p1', nome: 'Tsukuyomi', ativa: true, maestria: 40, genjutsu: { rank: 5, sentidos: ['visao'] } };
const ilusao = (extra = {}) => ({ id: 'i1', usuario: 'Itachi', poderId: 'p1', poderNome: 'Tsukuyomi', rank: 5, maestria: 40, sentidos: ['visao'], criadoEm: 1, alvos: [{ nome: 'Naruto', estado: 'oculta', cd: 12 }], ...extra });

function preparar(il = ilusao()) {
    useStore.setState({
        isMestre: true, adicionarAviso: aviso, divisorPoderMesa: 1,
        personagens: { Itachi: ficha({ poderes: [GENJ] }), Naruto: ficha() },
        cenario: { ativa: 'cena-x', ilusoes: { i1: il } },
    });
}
const campo = () => screen.getByLabelText('Linha falsa do feed');
const botao = () => screen.getByRole('button', { name: /\+ Linha no feed/ });

beforeEach(() => {
    vi.clearAllMocks();
    adicionarFeedFalso.mockResolvedValue(true);
    removerFeedFalso.mockResolvedValue(true);
});
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, cenario: {} }); });

describe('EnganosIlusao - Linha no feed', () => {
    it('chama adicionarFeedFalso com a entrada validada (texto aparado) e limpa o campo', async () => {
        preparar();
        render(<IlusoesPainel />);
        fireEvent.change(campo(), { target: { value: '  Kai acertou voce!  ' } });
        fireEvent.click(botao());
        await waitFor(() => expect(adicionarFeedFalso).toHaveBeenCalledTimes(1));
        const [id, f] = adicionarFeedFalso.mock.calls[0];
        expect(id).toBe('i1');
        expect(f.texto).toBe('Kai acertou voce!');
        expect(f.id).toBeTruthy();
        expect(typeof f.criadoEm).toBe('number');
        await waitFor(() => expect(campo().value).toBe(''));
        expect(aviso).not.toHaveBeenCalled();
    });
    it('texto maior que o limite e cortado', async () => {
        preparar();
        render(<IlusoesPainel />);
        fireEvent.change(campo(), { target: { value: 'a'.repeat(500) } });
        fireEvent.click(botao());
        await waitFor(() => expect(adicionarFeedFalso).toHaveBeenCalled());
        expect(adicionarFeedFalso.mock.calls[0][1].texto.length).toBeLessThanOrEqual(LIMITE_TEXTO_FEED_FALSO);
    });
    it('vazio ou so espacos mostra aviso e nao chama o servico', async () => {
        preparar();
        render(<IlusoesPainel />);
        fireEvent.click(botao());
        fireEvent.change(campo(), { target: { value: '   ' } });
        fireEvent.click(botao());
        await waitFor(() => expect(aviso).toHaveBeenCalledTimes(2));
        expect(aviso.mock.calls[0][1]).toBe('alerta');
        expect(adicionarFeedFalso).not.toHaveBeenCalled();
    });
    it('servidor recusando (false) mostra aviso e mantem o texto', async () => {
        adicionarFeedFalso.mockResolvedValue(false);
        preparar();
        render(<IlusoesPainel />);
        fireEvent.change(campo(), { target: { value: 'Linha' } });
        fireEvent.click(botao());
        await waitFor(() => expect(aviso).toHaveBeenCalledTimes(1));
        expect(aviso.mock.calls[0][1]).toBe('alerta');
        expect(campo().value).toBe('Linha');
    });
    it('lista as linhas existentes e remover chama removerFeedFalso com os ids', async () => {
        preparar(ilusao({ feedFalso: { f1: { id: 'f1', texto: 'Primeira', criadoEm: 1 }, f2: { id: 'f2', texto: 'Segunda', criadoEm: 2 } } }));
        render(<IlusoesPainel />);
        expect(screen.getByText(/Primeira/)).toBeTruthy();
        expect(screen.getByText(/Segunda/)).toBeTruthy();
        const rem = screen.getAllByRole('button', { name: 'Remover linha do feed' });
        expect(rem).toHaveLength(2);
        fireEvent.click(rem[0]);
        expect(removerFeedFalso).toHaveBeenCalledWith('i1', 'f1');
    });
    it('sem linhas nao ha botao de remover', () => {
        preparar();
        render(<IlusoesPainel />);
        expect(screen.queryByRole('button', { name: 'Remover linha do feed' })).toBeNull();
    });
});
