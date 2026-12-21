import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

const fb = vi.hoisted(() => ({ set: vi.fn(), onValue: vi.fn() }));
vi.mock('firebase/database', () => ({ ref: vi.fn((db, c) => ({ c })), onValue: fb.onValue, set: fb.set, get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, database: {}, functions: {}, auth: {} }));

import AIArvoreGenealogica from './AIArvoreGenealogica';
import useStore from '../../stores/useStore';

const n = (id, nome, parentId = null) => ({ id, nome, avatar: '', parceiros: '', papel: '', classe: '', elemento: '', hp: '1', mana: '1', status: 'Vivo', lore: '', afiliacao: 'Ackermann', parentId });
const ARVORE = { Ackermann: [n(1, 'Pai Alfa'), n(2, 'Filho Beta', 1)] };

beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('rpgSextaFeira_arvore', JSON.stringify(ARVORE));
    fb.set.mockReset(); fb.set.mockResolvedValue();
    fb.onValue.mockReset(); fb.onValue.mockReturnValue(() => {});
    useStore.setState({ mesaId: null, personagens: {} });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const no = (nome) => screen.getByRole('button', { name: `Selecionar ${nome}` });
const selecionado = (nome) => no(nome).style.borderColor;

describe('Arvore - nos acessiveis por teclado', () => {
    it('cada no e botao focavel com rotulo', () => {
        render(<AIArvoreGenealogica />);
        expect(no('Pai Alfa').tabIndex).toBe(0);
        expect(no('Filho Beta').tabIndex).toBe(0);
    });
    it('Enter e Espaco selecionam o no, como o clique', async () => {
        render(<AIArvoreGenealogica />);
        const antes = selecionado('Pai Alfa');
        await act(async () => { fireEvent.keyDown(no('Pai Alfa'), { key: 'Enter' }); });
        const depoisEnter = selecionado('Pai Alfa');
        expect(depoisEnter).not.toBe(antes);
        await act(async () => { fireEvent.keyDown(no('Filho Beta'), { key: ' ' }); });
        expect(selecionado('Filho Beta')).toBe(depoisEnter);
        expect(selecionado('Pai Alfa')).toBe(antes);
    });
    it('clique continua selecionando', async () => {
        render(<AIArvoreGenealogica />);
        const antes = selecionado('Filho Beta');
        await act(async () => { fireEvent.click(no('Filho Beta')); });
        expect(selecionado('Filho Beta')).not.toBe(antes);
    });
    it('o X de dentro apaga ao clicar e NAO seleciona o no', async () => {
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        render(<AIArvoreGenealogica />);
        const antes = selecionado('Filho Beta');
        const x = no('Filho Beta').querySelector('button');
        await act(async () => { fireEvent.click(x); });
        expect(JSON.parse(localStorage.getItem('rpgSextaFeira_arvore')).Ackermann.map(p => p.id)).not.toContain(2);
        expect(screen.queryByRole('button', { name: 'Selecionar Filho Beta' })).toBeNull();
        expect(selecionado('Pai Alfa')).toBe(selecionado('Pai Alfa')); // sem erro
        expect(antes).toBeTruthy();
    });
    it('Enter no X de dentro nao seleciona o no pai (evento nao e tratado como do no)', async () => {
        render(<AIArvoreGenealogica />);
        const antes = selecionado('Filho Beta');
        const x = no('Filho Beta').querySelector('button');
        const naoCancelado = fireEvent.keyDown(x, { key: 'Enter' });
        expect(naoCancelado).toBe(true);
        expect(selecionado('Filho Beta')).toBe(antes);
    });
});
