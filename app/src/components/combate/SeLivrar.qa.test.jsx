import React from 'react';
import { render, cleanup, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(() => Promise.resolve(true)), salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));
vi.mock('../../services/agarrao', () => ({ avisarAgarrao: vi.fn() }));

import SeLivrar from './SeLivrar';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso } from '../../services/firebase-sync';
import { avisarAgarrao } from '../../services/agarrao';

const ficha = ({ cond = [{ id: 'agarrado', stacks: 1, fonte: 'Goblin' }], efeitos = [], ...extra } = {}) => ({
    condicoes: cond, passivas: efeitos.length ? [{ nome: 'Dom', efeitos }] : [], poderes: [], inventario: [], combate: {},
    acoes: { padrao: { atual: 2, max: 2 }, bonus: { atual: 1, max: 2 }, reacao: { atual: 1, max: 2 } }, ...extra,
});
const instinto = { atributo: 'instinto_superior', propriedade: 'base', valor: 1 };
let aviso;
const montar = (f) => { act(() => { useStore.setState({ meuNome: 'Heroi', isMestre: false, minhaFicha: f, personagens: {}, adicionarAviso: aviso }); }); return render(<SeLivrar />); };
const botao = () => screen.queryByRole('button', { name: /Tentar/ });
const meu = () => useStore.getState().minhaFicha;
beforeEach(() => { vi.clearAllMocks(); aviso = vi.fn(); window.confirm = vi.fn(() => true); vi.spyOn(Math, 'random').mockReturnValue(0.45); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('SeLivrar', () => {
    it.each([['livre', ficha({ cond: [] })], ['só lento', ficha({ cond: [{ id: 'lento', stacks: 2 }] })], ['incapacitado', ficha({ cond: [{ id: 'incapacitado', stacks: 1 }] })], ['nulo', null]])('%s: não aparece', (_, f) => {
        expect(montar(f).container.textContent).toBe('');
    });
    it('tentar gasta 1 Ação, grava a tentativa, salva e anuncia; depois espera o Mestre', () => {
        montar(ficha());
        fireEvent.click(botao());
        expect(meu().acoes.padrao.atual).toBe(1);
        expect(meu().combate.tentativaLivrar).toMatchObject({ estado: 'agarrado', teste: 'forca', instinto: false });
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(avisarAgarrao).toHaveBeenCalledTimes(1);
        expect(botao()).toBeNull();
        expect(screen.getByRole('status').textContent).toContain('Esperando o Mestre');
        expect(window.confirm).not.toHaveBeenCalled();
    });
    it('clique duplo gasta uma Ação só', () => {
        montar(ficha());
        const b = botao();
        act(() => { b.click(); b.click(); });
        expect(meu().acoes.padrao.atual).toBe(1);
        expect(avisarAgarrao).toHaveBeenCalledTimes(1);
    });
    it('sem Ação pergunta; recusando nada muda', () => {
        window.confirm = vi.fn(() => false);
        montar(ficha({ acoes: { padrao: { atual: 0, max: 2 }, bonus: { atual: 0, max: 2 }, reacao: { atual: 0, max: 2 } } }));
        fireEvent.click(botao());
        expect(window.confirm).toHaveBeenCalledTimes(1);
        expect(meu().combate.tentativaLivrar).toBeUndefined();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('sem Ação, confirmando, tenta e o contador não fica negativo', () => {
        montar(ficha({ acoes: { padrao: { atual: 0, max: 2 }, bonus: { atual: 0, max: 2 }, reacao: { atual: 0, max: 2 } } }));
        fireEvent.click(botao());
        expect(meu().acoes.padrao.atual).toBe(0);
        expect(meu().combate.tentativaLivrar).toBeTruthy();
    });
    it('duas prisões: escolhe qual e com qual teste', () => {
        montar(ficha({ cond: [{ id: 'agarrado', stacks: 1 }, { id: 'paralisado', stacks: 1 }] }));
        fireEvent.change(screen.getByLabelText('Do que você quer se livrar'), { target: { value: 'paralisado' } });
        fireEvent.change(screen.getByLabelText('Teste para se livrar'), { target: { value: 'acrobacia' } });
        fireEvent.click(botao());
        expect(meu().combate.tentativaLivrar).toMatchObject({ estado: 'paralisado', teste: 'acrobacia' });
    });
    it('com o Instinto mostra a vantagem, o melhor teste e a dica', () => {
        const { container } = montar(ficha({ efeitos: [instinto], constituicao: { base: 900000 }, combate: { dicaInstinto: { prisoes: ['agarrado:Goblin'], texto: 'gire o pulso' } } }));
        expect(container.textContent).toContain('gire o pulso');
        expect(container.textContent).toContain('+1 vantagem');
        expect(screen.getByLabelText('Teste para se livrar').value).toBe('constituicao');
    });
    it('a tela some quando o estado sai', () => {
        const { container } = montar(ficha());
        act(() => { useStore.setState({ minhaFicha: ficha({ cond: [] }) }); });
        expect(container.textContent).toBe('');
    });
});
