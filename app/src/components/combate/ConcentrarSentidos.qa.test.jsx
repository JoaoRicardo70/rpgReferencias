import React, { useState } from 'react';
import { render, cleanup, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)),
    
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

import ConcentrarSentidos from './ConcentrarSentidos';
import { GenjutsuCampos } from '../shared/GenjutsuEditor';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso, salvarCenarioCompleto } from '../../services/firebase-sync';

const ficha = (ativa = true) => ({
    poderes: [{ id: 'd', nome: 'Sexto', ativa, maestria: 10, efeitos: [{ atributo: 'detectar_ilusao', propriedade: 'base', valor: 5 }] }], passivas: [], inventario: [],
});
let aviso;
const preparar = (minhaFicha = ficha()) => { aviso = vi.fn(); useStore.setState({ meuNome: 'Heroi', minhaFicha, personagens: {}, cenario: { ativa: 'default', lista: {} }, adicionarAviso: aviso }); };
beforeEach(() => { vi.clearAllMocks(); window.confirm = vi.fn(() => true); preparar(); });
afterEach(() => cleanup());
const botao = () => screen.queryByRole('button', { name: /Concentrar/ });
const restam = () => useStore.getState().minhaFicha.acoes?.padrao?.atual;

describe('ConcentrarSentidos', () => {
    it('aparece so com detectar_ilusao valendo', () => {
        render(<ConcentrarSentidos />);
        expect(botao()).toBeTruthy();
    });
    it.each([['tecnica desligada', ficha(false)], ['sem poderes', { poderes: [] }], ['ficha nula', null], ['poderes nulos', { poderes: null }], ['lista com null', { poderes: [null] }]])('%s: nao aparece', (_, f) => {
        preparar(f);
        const { container } = render(<ConcentrarSentidos />);
        expect(container.textContent).toBe('');
    });
    it('clique duplo gasta uma Acao so e salva uma vez', async () => {
        render(<ConcentrarSentidos />);
        await act(async () => { const b = botao(); fireEvent.click(b); fireEvent.click(b); });
        expect(restam()).toBe(1);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(aviso).toHaveBeenCalledTimes(1);
        expect(aviso.mock.calls[0][0]).toContain('não percebe nada');
    });
});

describe('ConcentrarSentidos - gravacao lenta', () => {
    it('segundo clique com a gravacao ainda pendente nao gasta outra Acao', async () => {
        let t = 1000; vi.spyOn(Date, 'now').mockImplementation(() => t);
        const soltar = [];
        salvarCenarioCompleto.mockImplementation(() => new Promise(r => soltar.push(r)));
        useStore.setState({ personagens: { Vilao: {} }, cenario: { ilusoes: { a: { id: 'a', usuario: 'Vilao', origem: 'tecnica', rank: 1, maestria: 0, alvos: { Heroi: { nome: 'Heroi', estado: 'oculta' } } } } } });
        render(<ConcentrarSentidos />);
        const b = botao();
        await act(async () => { fireEvent.click(b); });
        t += 800;
        await act(async () => { fireEvent.click(b); });
        await act(async () => { soltar.forEach(r => r(true)); });
        expect(restam()).toBe(1);
        vi.restoreAllMocks();
    });
});

describe('GenjutsuCampos - caixa Sutil', () => {
    let ultimo;
    function Caixa({ inicial }) { const [v, setV] = useState(inicial); ultimo = v; return <GenjutsuCampos valor={v} onChange={setV} rotulo="Genjutsu" nota="n" />; }
    const sutil = () => screen.getByRole('checkbox', { name: /Sutil/ });
    it('grava, sobrevive a mudar Rank e Sentidos, e desmarca removendo o campo', () => {
        render(<Caixa inicial={{ rank: 2, sentidos: ['visao'] }} />);
        expect(sutil().checked).toBe(false);
        fireEvent.click(sutil());
        expect(ultimo.concentracao).toBe(true);
        fireEvent.change(screen.getByLabelText('Rank do Genjutsu'), { target: { value: '7' } });
        fireEvent.click(screen.getByRole('button', { name: /Tato/ }));
        expect(ultimo).toMatchObject({ rank: 7, concentracao: true });
        fireEvent.click(sutil());
        expect('concentracao' in ultimo).toBe(false);
    });
    it('sem Genjutsu a caixa nao aparece', () => {
        render(<Caixa inicial={null} />);
        expect(screen.queryByRole('checkbox', { name: /Sutil/ })).toBeNull();
    });
});
