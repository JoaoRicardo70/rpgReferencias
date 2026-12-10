import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/ilusoes', () => ({
    adicionarIlusao: vi.fn(), atualizarIlusao: vi.fn(), removerIlusao: vi.fn(),
    adicionarEfeitoMapa: vi.fn(), removerEfeitoMapa: vi.fn(), adicionarMensagemIlusao: vi.fn(), removerMensagemIlusao: vi.fn(),
    adicionarFeedFalso: vi.fn(), removerFeedFalso: vi.fn(),
}));

import IlusoesPainel from './IlusoesPainel';
import useStore from '../../stores/useStore';

const aviso = vi.fn();
const stat = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({ vida: { ...stat(1000), atual: 1000 }, forca: stat(100), poderes: [], inventario: [], passivas: [], combate: {}, ...extra });
const GENJ = { id: 'p1', nome: 'Miragem', ativa: true, maestria: 40, genjutsu: { rank: 5, sentidos: ['visao'] } };
const ilusao = { id: 'i1', usuario: 'Mestre1', poderId: 'p1', poderNome: 'Miragem', rank: 5, maestria: 40, sentidos: ['visao'], criadoEm: 1, alvos: [{ nome: 'Alice', estado: 'oculta', cd: 12 }] };
const sel = (re) => screen.getByLabelText(re);
const mudar = (rotulo, v) => fireEvent.change(sel(rotulo), { target: { value: v } });
const botao = () => screen.queryByRole('button', { name: /Escolher no Mapa/ });

beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({
        isMestre: true, adicionarAviso: aviso, divisorPoderMesa: 1, abaAtiva: 'aba-mestre', escolhendoCasa: null,
        personagens: { Mestre1: ficha({ poderes: [GENJ] }), Alice: ficha(), Bruno: ficha() },
        cenario: { ativa: 'c1', ilusoes: { i1: ilusao } },
    });
});
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, cenario: {}, escolhendoCasa: null }); });

describe('IlusoesPainel - Escolher no Mapa', () => {
    it('fantasma com nome: arma o seletor e troca para a aba do mapa', () => {
        render(<IlusoesPainel />);
        mudar(/Nome da figura falsa/, 'Sombra');
        mudar(/Rosto da figura falsa/, 'Bruno');
        fireEvent.click(botao());
        const st = useStore.getState();
        expect(st.escolhendoCasa).toEqual({ ilusaoId: 'i1', rascunho: { tipo: 'fantasma', quem: '', nome: 'Sombra', imitar: 'Bruno', reacao: 'mestre', aguenta: '' } });
        expect(st.abaAtiva).toBe('aba-mapa');
        expect(aviso).not.toHaveBeenCalled();
    });
    it('fantasma sem nome: valida e NAO arma', () => {
        render(<IlusoesPainel />);
        fireEvent.click(botao());
        expect(useStore.getState().escolhendoCasa).toBeNull();
        expect(useStore.getState().abaAtiva).toBe('aba-mestre');
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('Preencha'), 'alerta');
    });
    it('fantasma so com espacos no nome: nao arma', () => {
        render(<IlusoesPainel />);
        mudar(/Nome da figura falsa/, '   ');
        fireEvent.click(botao());
        expect(useStore.getState().escolhendoCasa).toBeNull();
    });
    it('deslocar sem quem: nao arma; com quem valido: arma; enganado nem e oferecido', () => {
        render(<IlusoesPainel />);
        mudar(/Tipo de efeito no Mapa/, 'deslocar');
        fireEvent.click(botao());
        expect(useStore.getState().escolhendoCasa).toBeNull();
        expect([...sel(/Quem é afetado no Mapa/).querySelectorAll('option')].map(o => o.value)).not.toContain('Alice');
        mudar(/Quem é afetado no Mapa/, 'Bruno');
        fireEvent.click(botao());
        expect(useStore.getState().escolhendoCasa).toMatchObject({ ilusaoId: 'i1', rascunho: { tipo: 'deslocar', quem: 'Bruno' } });
    });
    it('tipo esconder nao mostra o botao', () => {
        render(<IlusoesPainel />);
        mudar(/Tipo de efeito no Mapa/, 'esconder');
        expect(botao()).toBeNull();
    });
});
