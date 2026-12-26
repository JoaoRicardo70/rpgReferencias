import React from 'react';
import { render, screen, cleanup, fireEvent, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({
    push: vi.fn(), update: vi.fn(), onValue: vi.fn(), parar: vi.fn(), limitToLast: vi.fn(), runTransaction: vi.fn(),
}));
vi.mock('firebase/database', () => ({
    ref: (db, path) => ({ path }), push: h.push, update: h.update, onValue: h.onValue, query: (r) => r,
    orderByKey: () => null, limitToLast: h.limitToLast, runTransaction: h.runTransaction,
}));
vi.mock('../../services/firebase-config', () => ({ db: { fake: true }, auth: { currentUser: { email: 'mestre@multiverso.rpg' } } }));
vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn() }));

import useStore from '../../stores/useStore';
import PrestigioHistorico from './PrestigioHistorico';
import PrestigioLotePainel from './PrestigioLotePainel';

const DADOS = {
    '-a': { personagem: 'Heroi', delta: 5, depois: 5, por: 'mestre', ts: 1000, origem: 'lote', motivo: 'treino', detalhe: 'um mês' },
    '-b': { personagem: 'Vilao', delta: -2, depois: 1, por: 'mestre', ts: 3000, origem: 'ficha' },
    '-c': { personagem: 'Heroi', delta: 1500, depois: 1505, por: 'mestre', ts: 2000, motivo: 'combate' },
};
const CHEIO = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`-k${String(i).padStart(3, '0')}`, { personagem: 'Heroi', delta: 1, ts: i + 1 }]));
let emitir; let falhar;

beforeEach(() => {
    vi.clearAllMocks();
    h.onValue.mockImplementation((q, ok, erro) => { emitir = (v) => act(() => { ok({ val: () => v }); }); falhar = () => act(() => { erro(new Error('x')); }); return h.parar; });
    h.push.mockImplementation(() => Promise.resolve());
    h.update.mockImplementation(() => Promise.resolve());
    useStore.setState({
        isMestre: true, meuNome: 'Heroi', mesaId: 'mesa1', minhaFicha: { prestigioPontosDisponiveis: 2 },
        personagens: { Vilao: { prestigioPontosDisponiveis: 4 } }, avisosAcao: [],
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); useStore.setState({ isMestre: false, avisosAcao: [] }); });

const alternarDetails = (seletor, abrir) => act(async () => { const d = document.querySelector(seletor); d.open = abrir; fireEvent(d, new Event('toggle')); });
const alternar = (abrir) => alternarDetails('details.prestigio-hist', abrir);
async function abrir(dados = DADOS) { const u = render(<PrestigioHistorico />); await alternar(true); if (dados !== null) emitir(dados); return u; }
const painel = () => document.querySelector('details.prestigio-hist');
const linhas = () => Array.from(document.querySelectorAll('.prestigio-hist-linha'));
const nomes = () => linhas().map(l => l.querySelector('.prestigio-lote-nome').textContent);
const total = () => document.querySelector('.prestigio-hist-total').textContent;
const filtro = (rotulo, valor) => fireEvent.change(within(painel().querySelector('.prestigio-motivo')).getByLabelText(new RegExp(`^${rotulo}`)), { target: { value: valor } });
const avisos = () => useStore.getState().avisosAcao;

describe('listener', () => {
    it('não-mestre: nada na tela e nada lido', () => {
        useStore.setState({ isMestre: false });
        const { container } = render(<PrestigioHistorico />);
        expect(container.innerHTML).toBe('');
        expect(h.onValue).not.toHaveBeenCalled();
    });
    it('só lê com o painel aberto; encerra ao fechar e ao desmontar', async () => {
        const u = render(<PrestigioHistorico />);
        expect(h.onValue).not.toHaveBeenCalled();
        await alternar(true);
        expect(h.onValue).toHaveBeenCalledTimes(1);
        expect(h.limitToLast).toHaveBeenLastCalledWith(300);
        await alternar(false);
        expect(h.parar).toHaveBeenCalledTimes(1);
        await alternar(true);
        u.unmount();
        expect(h.onValue).toHaveBeenCalledTimes(2);
        expect(h.parar).toHaveBeenCalledTimes(2);
    });
    it('no painel em lote o histórico só existe com o painel de fora aberto; fechar encerra o listener', async () => {
        render(<PrestigioLotePainel />);
        expect(painel()).toBeNull();
        await alternarDetails('details.prestigio-lote', true);
        expect(painel()).toBeTruthy();
        expect(h.onValue).not.toHaveBeenCalled();
        await alternar(true);
        expect(h.onValue).toHaveBeenCalledTimes(1);
        await alternarDetails('details.prestigio-lote', false);
        expect(painel()).toBeNull();
        expect(h.parar).toHaveBeenCalledTimes(1);
    });
});

describe('lista, filtros e estados', () => {
    it('carregando, depois histórico vazio', async () => {
        await abrir(null);
        expect(screen.getByText('Carregando…')).toBeTruthy();
        emitir(null);
        expect(screen.queryByText('Carregando…')).toBeNull();
        expect(screen.getByText(/Nenhum registro ainda/)).toBeTruthy();
        expect(screen.queryByText(/Nada com este filtro/)).toBeNull();
    });
    it('erro de leitura mostra alerta sem ficar carregando', async () => {
        await abrir(null);
        falhar();
        expect(screen.getByRole('alert').textContent).toMatch(/Não foi possível ler/);
        expect(screen.queryByText('Carregando…')).toBeNull();
    });
    it('ordem, sinais, totais e textos', async () => {
        await abrir();
        expect(nomes()).toEqual(['Vilao', 'Heroi', 'Heroi']);
        expect(linhas()[0].textContent).toContain('−2');
        expect(linhas()[0].textContent).toContain('Sem motivo');
        expect(linhas()[0].textContent).toContain('mudado na ficha');
        expect(linhas()[0].className).toContain('--menos');
        expect(linhas()[1].textContent).toContain('+1.500');
        expect(linhas()[2].textContent).toContain('um mês');
        expect(total()).toBe('Recebidos: 1.505 · Retirados: 2');
    });
    it('filtros por personagem, motivo e sem motivo recalculam totais', async () => {
        await abrir();
        filtro('Personagem', 'Heroi');
        expect(nomes()).toEqual(['Heroi', 'Heroi']);
        expect(total()).toBe('Recebidos: 1.505');
        filtro('Motivo', 'treino');
        expect(total()).toBe('Recebidos: 5');
        filtro('Personagem', '');
        filtro('Motivo', 'sem');
        expect(nomes()).toEqual(['Vilao']);
        expect(total()).toBe('Recebidos: 0 · Retirados: 2');
        filtro('Motivo', 'missao');
        expect(linhas()).toHaveLength(0);
        expect(screen.getByText('Nada com este filtro.')).toBeTruthy();
        expect(screen.queryByText(/Nenhum registro/)).toBeNull();
    });
    it('filtro sem resultado com página cheia cita "Carregar mais antigos"', async () => {
        await abrir(CHEIO);
        filtro('Motivo', 'missao');
        expect(screen.getByText(/Nada com este filtro nos registros carregados\. Use "Carregar mais antigos"/)).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Carregar mais antigos' })).toBeTruthy();
    });
    it('carregar mais: pede 600 e troca o listener', async () => {
        await abrir(CHEIO);
        expect(total()).toContain('só dos registros carregados');
        await act(async () => { fireEvent.click(screen.getByText('Carregar mais antigos')); });
        expect(h.parar).toHaveBeenCalledTimes(1);
        expect(h.limitToLast).toHaveBeenLastCalledWith(600);
        expect(linhas()).toHaveLength(300);
        emitir(CHEIO);
        expect(screen.queryByText('Carregar mais antigos')).toBeNull();
        expect(total()).not.toContain('só dos registros');
    });
    it('menos que uma página não oferece carregar mais', async () => {
        await abrir();
        expect(screen.queryByText('Carregar mais antigos')).toBeNull();
    });
    it('trocar de mesa descarta os registros da mesa anterior', async () => {
        await abrir();
        await act(async () => { useStore.setState({ mesaId: 'mesa2' }); });
        expect(linhas()).toHaveLength(0);
        expect(screen.getByText('Carregando…')).toBeTruthy();
        expect(h.parar).toHaveBeenCalledTimes(1);
    });
});

describe('editar motivo', () => {
    const editar = () => fireEvent.click(within(linhas()[2]).getByRole('button', { name: /Editar o motivo de Heroi/ }));
    const salvar = () => act(async () => { fireEvent.click(within(linhas()[2]).getByText('Salvar motivo')); });
    it('começa com o valor atual, envia só motivo e detalhe', async () => {
        await abrir();
        editar();
        const li = within(linhas()[2]);
        expect(li.getByLabelText(/^Motivo/).value).toBe('treino');
        expect(li.getByLabelText(/^Detalhe/).value).toBe('um mês');
        fireEvent.change(li.getByLabelText(/^Motivo/), { target: { value: 'missao' } });
        fireEvent.change(li.getByLabelText(/^Detalhe/), { target: { value: 'resgate' } });
        await salvar();
        expect(h.update).toHaveBeenCalledWith({ path: 'mesas/mesa1/prestigioHistorico/-a' }, { motivo: 'missao', detalhe: 'resgate' });
        expect(avisos()).toHaveLength(0);
    });
    it('fecha a edição na hora, mesmo sem resposta do servidor', async () => {
        h.update.mockImplementation(() => new Promise(() => {}));
        await abrir();
        editar();
        await salvar();
        expect(within(linhas()[2]).queryByText('Salvar motivo')).toBeNull();
    });
    it('cancelar não grava', async () => {
        await abrir();
        editar();
        fireEvent.click(within(linhas()[2]).getByText('Cancelar'));
        expect(h.update).not.toHaveBeenCalled();
    });
    it('falha ao salvar avisa', async () => {
        h.update.mockRejectedValue(new Error('x'));
        await abrir();
        editar();
        await salvar();
        expect(avisos().map(a => a.tipo)).toEqual(['alerta']);
    });
});

describe('dar pontos pelo painel em lote', () => {
    async function dar() {
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        h.runTransaction.mockImplementation(async (r, fn) => ({ committed: fn(4) !== undefined }));
        render(<PrestigioLotePainel />);
        const topo = document.querySelector('.prestigio-motivo');
        fireEvent.change(within(topo).getByLabelText(/^Motivo/), { target: { value: 'historia' } });
        fireEvent.change(within(topo).getByLabelText(/^Detalhe/), { target: { value: 'fim do arco' } });
        fireEvent.click(screen.getByLabelText('Dar Prestígio para Vilao'));
        fireEvent.change(screen.getByLabelText('Quantidade de Pontos de Prestígio'), { target: { value: '3' } });
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Dar \+3/ })); });
        return topo;
    }
    it('envia motivo e detalhe; limpa o detalhe e mantém o motivo', async () => {
        const topo = await dar();
        expect(h.push.mock.calls[0][1]).toMatchObject({ personagem: 'Vilao', delta: 3, antes: 4, depois: 7, motivo: 'historia', detalhe: 'fim do arco', por: 'mestre' });
        expect(within(topo).getByLabelText(/^Detalhe/).value).toBe('');
        expect(within(topo).getByLabelText(/^Motivo/).value).toBe('historia');
        expect(avisos().map(a => a.tipo)).toEqual(['info']);
    });
    it('push que nunca resolve não prende o painel em "enviando"', async () => {
        h.push.mockImplementation(() => new Promise(() => {}));
        await dar();
        expect(avisos().map(a => a.tipo)).toEqual(['info']);
        fireEvent.click(screen.getByLabelText('Dar Prestígio para Vilao'));
        expect(screen.getByRole('button', { name: /Dar \+3/ }).disabled).toBe(false);
    });
    it('histórico falhou: o serviço avisa que o histórico não foi gravado', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        h.push.mockRejectedValue(new Error('x'));
        await dar();
        expect(avisos().map(a => a.tipo).sort()).toEqual(['alerta', 'info']);
        expect(avisos().find(a => a.tipo === 'alerta').texto).toMatch(/Vilao.*histórico não/);
    });
});
