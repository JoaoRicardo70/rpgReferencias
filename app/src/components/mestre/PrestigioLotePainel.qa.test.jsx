import React from 'react';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ conceder: vi.fn(), feed: vi.fn() }));
vi.mock('../../services/prestigioMestre', () => ({ concederPrestigioEmLote: h.conceder }));
vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: h.feed, salvarFichaSilencioso: vi.fn() }));

import useStore from '../../stores/useStore';
import { MARCA_FANTASMA } from '../../core/ilusoes';
import PrestigioLotePainel from './PrestigioLotePainel';

function preparar(extra = {}) {
    useStore.setState({
        isMestre: true, meuNome: 'Heroi', minhaFicha: { prestigioPontosDisponiveis: 3 },
        personagens: {
            Vilao: { prestigioPontosDisponiveis: 1500 },
            Aliado: {},
            Capanga: { isNPC: true, prestigioPontosDisponiveis: 9 },
            [`Vilao${MARCA_FANTASMA}`]: { prestigioPontosDisponiveis: 1 },
        }, avisosAcao: [], ...extra,
    });
}
const qtd = () => screen.getByLabelText('Quantidade de Pontos de Prestígio');
const dar = () => screen.getByRole('button', { name: /Dar/ });
const tirar = () => screen.getByRole('button', { name: 'Tirar' });
const cb = (n) => screen.getByLabelText(`Dar Prestígio para ${n}`);
const avisos = () => useStore.getState().avisosAcao;

beforeEach(() => {
    vi.clearAllMocks(); preparar();
    h.conceder.mockImplementation(async (nomes) => ({ feitos: [...nomes], falhas: [] }));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); useStore.setState({ isMestre: false, avisosAcao: [] }); });

describe('PrestigioLotePainel', () => {
    it('não renderiza para não-mestre', () => {
        preparar({ isMestre: false });
        const { container } = render(<PrestigioLotePainel />);
        expect(container.innerHTML).toBe('');
    });
    it('lista jogadores com pontos, inclui própria ficha, oculta NPC e fantasma', () => {
        render(<PrestigioLotePainel />);
        expect(cb('Heroi')).toBeTruthy();
        expect(cb('Vilao')).toBeTruthy();
        expect(cb('Aliado')).toBeTruthy();
        expect(screen.queryByLabelText('Dar Prestígio para Capanga')).toBeNull();
        expect(screen.queryByLabelText(`Dar Prestígio para Vilao${MARCA_FANTASMA}`)).toBeNull();
        expect(screen.getByText(/1\.500 disponível/)).toBeTruthy();
        expect(screen.getByText(/^3 disponível/)).toBeTruthy();
        expect(screen.getByText(/^0 disponível/)).toBeTruthy();
    });
    it('Mostrar NPCs revela o NPC', () => {
        render(<PrestigioLotePainel />);
        fireEvent.click(screen.getByLabelText(/Mostrar NPCs/));
        expect(cb('Capanga')).toBeTruthy();
    });
    it('NPC marcado some da seleção ao esconder NPCs', async () => {
        render(<PrestigioLotePainel />);
        fireEvent.click(screen.getByLabelText(/Mostrar NPCs/));
        fireEvent.click(cb('Capanga'));
        fireEvent.change(qtd(), { target: { value: '2' } });
        fireEvent.click(screen.getByLabelText(/Mostrar NPCs/));
        expect(dar().disabled).toBe(true);
    });
    it('botões desabilitados sem quantidade ou sem seleção', () => {
        render(<PrestigioLotePainel />);
        expect(dar().disabled).toBe(true); expect(tirar().disabled).toBe(true);
        fireEvent.change(qtd(), { target: { value: '5' } });
        expect(dar().disabled).toBe(true);
        fireEvent.click(cb('Vilao'));
        expect(dar().disabled).toBe(false); expect(tirar().disabled).toBe(false);
        fireEvent.change(qtd(), { target: { value: '0' } });
        expect(dar().disabled).toBe(true);
        fireEvent.change(qtd(), { target: { value: '-3' } });
        expect(dar().disabled).toBe(true);
    });
    it('Marcar todos / Desmarcar', () => {
        render(<PrestigioLotePainel />);
        fireEvent.click(screen.getByText('Marcar todos'));
        expect(['Heroi', 'Vilao', 'Aliado'].every(n => cb(n).checked)).toBe(true);
        fireEvent.click(screen.getByText('Desmarcar'));
        expect(['Heroi', 'Vilao', 'Aliado'].some(n => cb(n).checked)).toBe(false);
    });
    it('Dar: confirma, chama serviço com delta positivo, avisa e limpa seleção', async () => {
        render(<PrestigioLotePainel />);
        fireEvent.click(cb('Vilao')); fireEvent.click(cb('Aliado'));
        fireEvent.change(qtd(), { target: { value: '5' } });
        await act(async () => { fireEvent.click(dar()); });
        expect(window.confirm).toHaveBeenCalledTimes(1);
        expect(h.conceder).toHaveBeenCalledWith(['Aliado', 'Vilao'], 5, { motivo: '', detalhe: '' });
        await waitFor(() => expect(avisos().length).toBe(1));
        expect(avisos()[0].texto).toMatch(/\+5 Prestígio: Aliado, Vilao/);
        expect(cb('Vilao').checked).toBe(false);
        expect(h.feed).not.toHaveBeenCalled();
    });
    it('Tirar: delta negativo e nunca anuncia no feed', async () => {
        render(<PrestigioLotePainel />);
        fireEvent.click(screen.getByLabelText(/Anunciar no Feed/));
        fireEvent.click(cb('Vilao'));
        fireEvent.change(qtd(), { target: { value: '2' } });
        await act(async () => { fireEvent.click(tirar()); });
        expect(h.conceder).toHaveBeenCalledWith(['Vilao'], -2, { motivo: '', detalhe: '' });
        expect(h.feed).not.toHaveBeenCalled();
    });
    it('Dar com Anunciar no Feed envia mensagem de sistema', async () => {
        render(<PrestigioLotePainel />);
        fireEvent.click(screen.getByLabelText(/Anunciar no Feed/));
        fireEvent.click(cb('Vilao'));
        fireEvent.change(qtd(), { target: { value: '7' } });
        await act(async () => { fireEvent.click(dar()); });
        expect(h.feed).toHaveBeenCalledTimes(1);
        expect(h.feed.mock.calls[0][0]).toMatchObject({ tipo: 'sistema', nome: 'SISTEMA' });
        expect(h.feed.mock.calls[0][0].texto).toMatch(/Vilao/);
    });
    it('cancelar na confirmação não aplica nem limpa seleção', async () => {
        window.confirm.mockReturnValue(false);
        render(<PrestigioLotePainel />);
        fireEvent.click(cb('Vilao'));
        fireEvent.change(qtd(), { target: { value: '5' } });
        await act(async () => { fireEvent.click(dar()); });
        expect(h.conceder).not.toHaveBeenCalled();
        expect(cb('Vilao').checked).toBe(true);
    });
    it('quantidade acima do teto é limitada a 100.000', async () => {
        render(<PrestigioLotePainel />);
        fireEvent.click(cb('Vilao'));
        fireEvent.change(qtd(), { target: { value: '999999999' } });
        await act(async () => { fireEvent.click(dar()); });
        expect(h.conceder).toHaveBeenCalledWith(['Vilao'], 100000, { motivo: '', detalhe: '' });
    });
    it('quantidade decimal é truncada (input number do jsdom rejeita vírgula)', async () => {
        render(<PrestigioLotePainel />);
        fireEvent.click(cb('Vilao'));
        fireEvent.change(qtd(), { target: { value: '4.5' } });
        await act(async () => { fireEvent.click(dar()); });
        expect(h.conceder).toHaveBeenCalledWith(['Vilao'], 4, { motivo: '', detalhe: '' });
    });
    it('falhas geram alerta e mantêm seleção quando ninguém foi feito', async () => {
        h.conceder.mockResolvedValue({ feitos: [], falhas: ['Vilao'] });
        render(<PrestigioLotePainel />);
        fireEvent.click(cb('Vilao'));
        fireEvent.change(qtd(), { target: { value: '5' } });
        await act(async () => { fireEvent.click(dar()); });
        expect(avisos().length).toBe(1);
        expect(avisos()[0].tipo).toBe('alerta');
        expect(avisos()[0].texto).toMatch(/Vilao/);
        expect(cb('Vilao').checked).toBe(true);
    });
    it('sucesso parcial gera aviso info e alerta', async () => {
        h.conceder.mockResolvedValue({ feitos: ['Aliado'], falhas: ['Vilao'] });
        render(<PrestigioLotePainel />);
        fireEvent.click(cb('Vilao')); fireEvent.click(cb('Aliado'));
        fireEvent.change(qtd(), { target: { value: '5' } });
        await act(async () => { fireEvent.click(dar()); });
        expect(avisos().map(a => a.tipo)).toEqual(['info', 'alerta']);
    });
    it('mesa vazia mostra mensagem', () => {
        preparar({ personagens: {}, minhaFicha: null });
        render(<PrestigioLotePainel />);
        expect(screen.getByText('Nenhum personagem na mesa.')).toBeTruthy();
    });
});
