import React from 'react';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));

import { ElementosFormProvider, useElementosForm } from './ElementosFormContext';
import { ElementosFormMagia } from './ElementosSubComponents';
import ElementosDominioBarra from './ElementosDominioBarra';
import useStore, { fichaPadrao } from '../../stores/useStore';

let probe;
function Harness() { probe = useElementosForm(); return null; }
const magias = () => useStore.getState().minhaFicha.ataquesElementais || [];
const magia = (id) => magias().find(m => m.id === id);
function montar(lista = [], isMestre = false) {
    const ficha = JSON.parse(JSON.stringify(fichaPadrao));
    ficha.ataquesElementais = lista;
    useStore.setState({ minhaFicha: ficha, meuNome: 'Heroi', isMestre, destaqueSexta: null, rascunhoSexta: null, personagens: {}, elemEditandoId: null });
    render(<ElementosFormProvider><Harness /><ElementosDominioBarra /><ElementosFormMagia /></ElementosFormProvider>);
}
const faz = (fn) => act(() => { fn(); });
const salvar = () => faz(() => probe.salvarNovoElem());
const campoCusto = () => screen.getByLabelText('Custo (%)');
const fogo = (extra = {}) => ({ id: 1, nome: 'Bola', elemento: 'Fogo', equipado: false, energiaCombustao: 'mana', custoValor: 1, custoValorMax: 5, dadoPorCusto: { dado: '1d10', cada: 1 }, dadosExtraQtd: 5, dadosExtraFaces: 10, ...extra });

beforeEach(() => { vi.clearAllMocks(); Element.prototype.scrollIntoView = vi.fn(); vi.spyOn(window, 'alert').mockImplementation(() => {}); vi.spyOn(window, 'confirm').mockReturnValue(true); });
afterEach(() => { cleanup(); probe = undefined; vi.restoreAllMocks(); useStore.setState({ elemEditandoId: null, isMestre: false }); });

describe('formulário: edição', () => {
    it('só renomear: custo 10, máx 14, dadoPorCusto mantido', () => {
        montar([fogo()]);
        faz(() => probe.editarElem(1));
        expect(Number(probe.custoValor)).toBe(10);
        faz(() => probe.setNomeElem('Bola Maior'));
        salvar();
        expect(magia(1)).toMatchObject({ nome: 'Bola Maior', custoValor: 10, custoValorMax: 14, dadoPorCusto: { dado: '1d10', cada: 1 } });
        expect(magia(1).custoManual).toBeFalsy();
    });
    it('máximo digitado acima do custo vale como está; abaixo é ignorado com aviso', () => {
        montar([fogo()]);
        faz(() => probe.editarElem(1));
        faz(() => probe.setCustoValorMax(30));
        salvar();
        expect(magia(1).custoValorMax).toBe(30);
        faz(() => probe.editarElem(1));
        faz(() => probe.setCustoValorMax(4));
        salvar();
        expect(magia(1).custoValorMax).toBe(0);
        expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/foi ignorado/));
    });
    it('jogador: manual do Mestre fica enquanto elemento e dados não mudam', () => {
        montar([fogo({ custoValor: 3, custoManual: true })]);
        faz(() => probe.editarElem(1));
        expect(campoCusto().disabled).toBe(true);
        faz(() => probe.setNomeElem('Outra'));
        salvar();
        expect(magia(1)).toMatchObject({ custoValor: 3, custoManual: true });
    });
    it('jogador: mudar os dados derruba o manual', () => {
        montar([fogo({ custoValor: 3, custoManual: true })]);
        faz(() => probe.editarElem(1));
        faz(() => probe.setDadosQtd(2));
        salvar();
        expect(magia(1).custoValor).toBe(Math.round(1 + 9 * (20 - 5) / 45)); // faixa de dano dos Básicos: 5–50
        expect(magia(1).custoManual).toBeFalsy();
        expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/voltou ao padrão/));
    });
    it('jogador: mudar o elemento derruba o manual', () => {
        montar([fogo({ custoValor: 3, custoManual: true })]);
        faz(() => probe.editarElem(1));
        faz(() => probe.selecionarElemento('Raio'));
        salvar();
        expect(magia(1).custoManual).toBeFalsy();
        expect(magia(1).custoValor).toBe(10);
    });
});

describe('formulário: criação, Mestre e jogador', () => {
    it('jogador: campo travado, sem caixa de custo manual, setCustoManual não faz nada', () => {
        montar();
        faz(() => probe.selecionarElemento('Fogo'));
        expect(campoCusto().disabled).toBe(true);
        expect(screen.queryByText(/Custo manual \(Mestre\)/)).toBeNull();
        faz(() => probe.setCustoManual(true));
        expect(probe.custoManual).toBe(false);
    });
    it('Mestre: custo manual grava custoManual', () => {
        montar([], true);
        faz(() => probe.selecionarElemento('Fogo'));
        fireEvent.click(screen.getByLabelText(/Custo manual \(Mestre\)/));
        expect(campoCusto().disabled).toBe(false);
        fireEvent.change(campoCusto(), { target: { value: '42' } });
        faz(() => probe.setNomeElem('M'));
        salvar();
        expect(magias()[0]).toMatchObject({ custoValor: 42, custoManual: true });
        expect(probe.custoManual).toBe(false);
    });
    it('criação automática grava o padrão com os dados cortados no teto', () => {
        montar();
        faz(() => probe.selecionarElemento('Fogo'));
        faz(() => { probe.setNomeElem('N'); probe.setDadosQtd(100); probe.setDadosFaces(10); });
        salvar();
        expect(magias()[0]).toMatchObject({ dadosExtraQtd: 5, custoValor: 10 });
        expect(magias()[0].custoManual).toBeUndefined();
    });
    it('energia livre não calcula', () => {
        montar();
        faz(() => probe.selecionarElemento('Fogo'));
        faz(() => probe.setEnergiaCombustao('livre'));
        expect(probe.custoAutomatico).toBe(false);
        expect(Number(probe.custoValor)).toBe(0);
    });
    it('Limite de Dados travado para jogador só nas faixas sem teto', () => {
        montar();
        const limite = () => screen.getByTitle(/Dano máximo vindo só dos dados/);
        faz(() => probe.selecionarElemento('Magia de Osso'));
        expect(limite().disabled).toBe(true);
        faz(() => probe.selecionarElemento('Fogo'));
        expect(limite().disabled).toBe(false);
        faz(() => probe.selecionarElemento('Magias de 1º Ciclo'));
        expect(limite().disabled).toBe(false);
    });
});

describe('régua das faixas sem teto é só do Mestre', () => {
    it('jogador não leva o Limite de Dados digitado em outra categoria para a régua de uma Ancestral', () => {
        montar();
        faz(() => probe.selecionarElemento('Fogo'));
        fireEvent.change(screen.getByTitle(/Dano máximo vindo só dos dados/), { target: { value: '100000' } });
        faz(() => probe.selecionarElemento('Magia de Osso'));
        faz(() => { probe.setNomeElem('Furo'); probe.setDadosQtd(75); probe.setDadosFaces(10); });
        salvar();
        expect(magias()[0].custoValor).toBe(60); // 750 de dano na régua padrão = máximo da faixa
    });
});

describe('barra: aplicar em massa', () => {
    const botao = () => screen.queryByRole('button', { name: /Aplicar o custo padrão/ });
    it('jogador não vê o botão e a função não muda nada', () => {
        montar([fogo()]);
        faz(() => probe.selecionarElemento('Fogo'));
        expect(screen.getByText(/Custo padrão de Elementos Básicos: 1%–10%/)).toBeTruthy();
        expect(botao()).toBeNull();
        faz(() => probe.aplicarCustoPadraoFicha());
        expect(magia(1).custoValor).toBe(1);
    });
    it('Mestre cancela: nada muda; confirma: aplica mantendo margem', () => {
        montar([fogo(), fogo({ id: 2, custoValor: 33, custoManual: true })], true);
        faz(() => probe.selecionarElemento('Fogo'));
        window.confirm.mockReturnValueOnce(false);
        fireEvent.click(botao());
        expect(magia(1).custoValor).toBe(1);
        fireEvent.click(botao());
        expect(magia(1)).toMatchObject({ custoValor: 10, custoValorMax: 14, dadoPorCusto: { dado: '1d10', cada: 1 } });
        expect(magia(2).custoValor).toBe(33);
        expect(screen.getByRole('status').textContent).toMatch(/1 técnica passou/);
        expect(botao()).toBeNull();
    });
});
