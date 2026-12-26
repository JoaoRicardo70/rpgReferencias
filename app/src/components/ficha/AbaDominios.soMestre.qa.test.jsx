import React from 'react';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import AbaDominios from './AbaDominios';
import useStore from '../../stores/useStore';

// QA — AbaDominios: só o Mestre (isMestre === true) muda os Domínios; o jogador só vê.

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync.js', () => ({ salvarFichaSilencioso: vi.fn(() => Promise.resolve()) }));

let state;
function montar(isMestre) {
    state = {
        minhaFicha: { dominios: { 'Aura Pura': { nivel: 1, categoria: 'aura' }, 'Projeção de Aura': { nivel: 2, categoria: 'aura' }, Vida: { nivel: 3, categoria: 'astral' } } },
        updateFicha: vi.fn((cb) => cb(state.minhaFicha)),
    };
    if (isMestre !== undefined) state.isMestre = isMestre;
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    return render(<AbaDominios />);
}
const secao = (re) => screen.getByText(re).closest('.def-box');
const linha = (sec, nome) => within(sec).getByText(nome.toUpperCase()).closest('div');

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe.each([['jogador', false], ['isMestre ausente', undefined], ['isMestre truthy não-booleano', 1]])('AbaDominios — %s', (_, isMestre) => {
    it('selects de nível desabilitados, sem checkboxes nem evolução em massa', () => {
        montar(isMestre);
        const aura = secao(/Artes de Aura/);
        const sel = within(linha(aura, 'Aura Pura')).getByRole('combobox');
        expect(sel.disabled).toBe(true);
        expect(within(aura).queryAllByRole('checkbox')).toHaveLength(0);
        expect(screen.queryByText(/Selecionar Todos/)).toBeNull();
        expect(screen.queryByRole('button', { name: /APLICAR/ })).toBeNull();
    });
    it('mudar o nível à força não grava', () => {
        montar(isMestre);
        const sel = within(linha(secao(/Artes de Aura/), 'Aura Pura')).getByRole('combobox');
        fireEvent.change(sel, { target: { value: '0' } });
        expect(state.updateFicha).not.toHaveBeenCalled();
        expect(state.minhaFicha.dominios['Aura Pura'].nivel).toBe(1);
    });
    it('ADICIONAR / CRIAR não aparecem para o jogador', () => {
        montar(isMestre);
        const aura = secao(/Artes de Aura/);
        const botoes = within(aura).queryAllByRole('button');
        expect(botoes.find(b => b.textContent === 'ADICIONAR')).toBeUndefined();
        expect(botoes.find(b => /CRIAR/.test(b.textContent))).toBeUndefined();
        expect(within(aura).queryByPlaceholderText(/Criar novo/)).toBeNull();
        expect(state.updateFicha).not.toHaveBeenCalled();
    });
});

describe('AbaDominios — Mestre', () => {
    it('select habilitado, muda o nível e grava; checkboxes e massa aparecem', () => {
        montar(true);
        const aura = secao(/Artes de Aura/);
        expect(within(aura).getAllByRole('checkbox').length).toBeGreaterThan(0);
        const sel = within(linha(aura, 'Aura Pura')).getByRole('combobox');
        expect(sel.disabled).toBe(false);
        fireEvent.change(sel, { target: { value: '5' } });
        expect(state.updateFicha).toHaveBeenCalledTimes(1);
        expect(state.minhaFicha.dominios['Aura Pura'].nivel).toBe(5);
    });
});
