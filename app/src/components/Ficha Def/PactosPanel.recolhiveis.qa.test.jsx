import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
}));

import useStore from '../../stores/useStore';
import PactosPanel from './PactosPanel';

// QA — Reino Interior: cartões recolhíveis e formulário escondido (store real, para rerenderizar a cada mudança).

const pacto = (id, nome, extra = {}) => ({ id, nome, ativo: false, efeitos: [], efeitosPassivos: [], formas: [], formaAtivaId: null, configAtivaId: null, ...extra });
const base = (seresSelados) => ({
    vida: { base: 100 }, mana: { base: 100 }, aura: { base: 100 }, chakra: { base: 100 }, corpo: { base: 100 },
    divisores: {}, bio: {}, estetica: {}, labels: {}, seresSelados,
});
const montar = (seres) => { useStore.setState({ meuNome: 'Testador', minhaFicha: base(seres), isMestre: false, personagens: {} }); return render(<PactosPanel />); };
const seres = () => useStore.getState().minhaFicha.seresSelados;
// jsdom dispara "toggle" de forma assíncrona
const esperar = () => act(() => new Promise(r => setTimeout(r, 20)));
const cartao = (nome) => screen.getByRole('heading', { level: 3, name: nome }).closest('details');
const clicarResumo = async (nome) => { fireEvent.click(cartao(nome).querySelector('summary')); await esperar(); };
const botaoSync = (nome) => cartao(nome).querySelector('.pacto-botao--sync');
const botaoNovo = () => screen.queryByRole('button', { name: /Vincular Nova Entidade/ });
const form = () => document.querySelector('.pacto-form');
const campoNome = () => screen.queryByLabelText('Nome da Entidade');

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => { cleanup(); });

describe('cartões recolhíveis', () => {
    it('nome em h3; com 2+ pactos começam fechados, menos o sincronizado', () => {
        montar([pacto('1', 'Kurama'), pacto('2', 'Sukuna', { ativo: true })]);
        expect(cartao('Kurama').open).toBe(false);
        expect(cartao('Sukuna').open).toBe(true);
        expect(screen.getByRole('status').textContent).toBe('2 entidades · 1 sincronizada');
    });
    it('um único pacto começa aberto', () => {
        montar([pacto('1', 'Kurama')]);
        expect(cartao('Kurama').open).toBe(true);
    });
    it('clicar no resumo abre e fecha, e o estado persiste entre rerenders', async () => {
        montar([pacto('1', 'Kurama'), pacto('2', 'Sukuna')]);
        await clicarResumo('Kurama');
        expect(cartao('Kurama').open).toBe(true);
        act(() => useStore.getState().updateFicha(f => { f.seresSelados[1].nome = 'Sukuna II'; }));
        await esperar();
        expect(cartao('Kurama').open).toBe(true);
        expect(cartao('Sukuna II').open).toBe(false);
        await clicarResumo('Kurama');
        expect(cartao('Kurama').open).toBe(false);
    });
    it('sincronizar e depois adormecer (2 pactos) não fecha o cartão', async () => {
        montar([pacto('1', 'Kurama'), pacto('2', 'Sukuna')]);
        await clicarResumo('Kurama');
        fireEvent.click(botaoSync('Kurama'));
        await esperar();
        expect(seres()[0].ativo).toBe(true);
        expect(botaoSync('Kurama').getAttribute('aria-pressed')).toBe('true');
        expect(cartao('Kurama').className).toContain('pacto-cartao--ativo');
        fireEvent.click(botaoSync('Kurama'));
        await esperar();
        expect(seres()[0].ativo).toBe(false);
        expect(botaoSync('Kurama').getAttribute('aria-pressed')).toBe('false');
        expect(cartao('Kurama').open).toBe(true);
    });
    it('sincronização vinda de fora abre o cartão fechado; adormecer depois não fecha', async () => {
        montar([pacto('1', 'Kurama'), pacto('2', 'Sukuna')]);
        act(() => useStore.getState().updateFicha(f => { f.seresSelados[1].ativo = true; }));
        await esperar();
        expect(cartao('Sukuna').open).toBe(true);
        expect(cartao('Kurama').open).toBe(false);
        act(() => useStore.getState().updateFicha(f => { f.seresSelados[1].ativo = false; }));
        await esperar();
        expect(cartao('Sukuna').open).toBe(true);
    });
    it('forjar um segundo pacto não fecha o primeiro', async () => {
        montar([pacto('1', 'Kurama')]);
        await esperar();
        fireEvent.click(botaoNovo());
        fireEvent.change(campoNome(), { target: { value: 'Sylphie' } });
        fireEvent.click(screen.getByText('+ FORJAR PACTO'));
        await esperar();
        expect(cartao('Kurama').open).toBe(true);
        expect(cartao('Sylphie').open).toBe(false);
    });
    it('abrir/fechar as Formas (details aninhado) não fecha o cartão; forma ativa começa aberta', async () => {
        montar([pacto('1', 'Kurama', { formas: [{ id: 'f1', nome: 'Manto' }], formaAtivaId: 'f1', ativo: true }), pacto('2', 'Sukuna')]);
        const formas = () => cartao('Kurama').querySelector('details.pacto-formas');
        expect(formas().open).toBe(true);
        expect(cartao('Kurama').querySelector('.pacto-cartao-meta').textContent).toContain('Manto');
        fireEvent.click(formas().querySelector('summary'));
        await esperar();
        expect(formas().open).toBe(false);
        expect(cartao('Kurama').open).toBe(true);
        expect(cartao('Sukuna').querySelector('details.pacto-formas').open).toBe(false);
    });
});

describe('formulário e botões', () => {
    it('sem pactos já vem aberto, sem CANCELAR; após forjar recolhe', () => {
        montar([]);
        expect(campoNome()).toBeTruthy();
        expect(botaoNovo()).toBeNull();
        expect(screen.queryByText('CANCELAR')).toBeNull();
        fireEvent.change(campoNome(), { target: { value: 'Kurama' } });
        fireEvent.click(screen.getByText('+ FORJAR PACTO'));
        expect(seres()).toHaveLength(1);
        expect(form()).toBeNull();
        expect(botaoNovo()).toBeTruthy();
    });
    it('com pactos fica escondido; o botão abre e CANCELAR fecha e limpa', () => {
        montar([pacto('1', 'Kurama')]);
        expect(form()).toBeNull();
        fireEvent.click(botaoNovo());
        fireEvent.change(campoNome(), { target: { value: 'rascunho' } });
        fireEvent.click(screen.getByText('CANCELAR'));
        expect(form()).toBeNull();
        fireEvent.click(botaoNovo());
        expect(campoNome().value).toBe('');
    });
    it('editar abre o formulário preenchido; salvar grava e recolhe', () => {
        montar([pacto('1', 'Kurama', { elemento: 'Fogo' }), pacto('2', 'Sukuna')]);
        fireEvent.click(screen.getByRole('button', { name: 'Editar Kurama' }));
        expect(screen.getByRole('region', { name: 'Editar entidade' })).toBeTruthy();
        expect(campoNome().value).toBe('Kurama');
        fireEvent.change(campoNome(), { target: { value: 'Kyuubi' } });
        fireEvent.click(screen.getByText('💾 SALVAR MUDANÇAS'));
        expect(seres().map(s => s.nome)).toEqual(['Kyuubi', 'Sukuna']);
        expect(seres()[0].elemento).toBe('Fogo');
        expect(form()).toBeNull();
    });
    it('editar pacto sincronizado avisa e não abre o formulário', () => {
        montar([pacto('1', 'Kurama', { ativo: true })]);
        fireEvent.click(screen.getByRole('button', { name: 'Editar Kurama' }));
        expect(window.alert).toHaveBeenCalled();
        expect(form()).toBeNull();
    });
    it('quebrar: respeita o confirm; ao remover o último, o formulário reaparece', () => {
        montar([pacto('1', 'Kurama')]);
        window.confirm = vi.fn(() => false);
        fireEvent.click(screen.getByRole('button', { name: 'Quebrar o pacto com Kurama' }));
        expect(seres()).toHaveLength(1);
        window.confirm = vi.fn(() => true);
        fireEvent.click(screen.getByRole('button', { name: 'Quebrar o pacto com Kurama' }));
        expect(seres()).toHaveLength(0);
        expect(campoNome()).toBeTruthy();
    });
});
