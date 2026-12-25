import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/agarrao', () => ({ pedirArremessoDoAgarrado: vi.fn(() => ''), soltar: vi.fn(), avisarAgarrao: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ salvarCamposPersonagem: vi.fn(() => Promise.resolve(true)), salvarFichaSilencioso: vi.fn() }));

import useStore from '../../stores/useStore';
import { salvarCamposPersonagem, salvarFichaSilencioso } from '../../services/firebase-sync';
import BarraAgarrao from './BarraAgarrao';

const tent = { id: 'liv_1', estado: 'paralisado', teste: 'forca', total: 12 };
const paralisado = () => ({ condicoes: [{ id: 'paralisado', stacks: 1 }], combate: { tentativaLivrar: { ...tent } } });
const resto = () => ({ condicoes: [], combate: { tentativaLivrar: { ...tent } } });
const montar = (estado) => { act(() => { useStore.setState({ meuNome: 'Mestre', isMestre: true, minhaFicha: {}, personagens: {}, ...estado }); }); return render(<BarraAgarrao />); };
beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); act(() => { useStore.setState({ personagens: {}, minhaFicha: {} }); }); });

describe('BarraAgarrao - presos', () => {
    it('Mestre vê o cartão mesmo sem nenhum agarrão; recolher esconde', () => {
        montar({ personagens: { Heroi: paralisado() } });
        expect(screen.getByRole('region', { name: 'Heroi preso' })).toBeTruthy();
        const titulo = screen.getByRole('button', { name: /Presos \(1\)/ });
        expect(titulo.textContent).not.toContain('Agarrões');
        fireEvent.click(titulo);
        expect(screen.queryByRole('region')).toBeNull();
    });
    it('título soma agarrões e presos', () => {
        montar({ personagens: { Heroi: paralisado(), Aliado: { condicoes: [{ id: 'agarrado', stacks: 1, fonte: 'Goblin' }] } } });
        expect(screen.getByRole('button', { name: /Agarrões \(1\) · 🔓 Presos \(1\)/ })).toBeTruthy();
    });
    it('jogador não vê os cartões do Mestre', () => {
        const { container } = montar({ meuNome: 'Heroi', isMestre: false, minhaFicha: paralisado(), personagens: { Aliado: paralisado() } });
        expect(container.textContent).toBe('');
    });
    it('trocar a ficha limpa os restos uma vez só, sem laço', () => {
        montar({ meuNome: 'Heroi', isMestre: false, minhaFicha: paralisado() });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        act(() => { useStore.setState({ minhaFicha: resto() }); });
        expect(useStore.getState().minhaFicha.combate).toEqual({});
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });
    it('Mestre limpa os restos dos outros uma vez por mudança, sem laço', () => {
        montar({ personagens: { Goblin: resto() } });
        expect(salvarCamposPersonagem.mock.calls).toEqual([['Goblin', { 'combate/tentativaLivrar': null }]]);
    });
    it('sem nome não grava a própria ficha', () => {
        montar({ meuNome: '', isMestre: false, minhaFicha: resto() });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});
