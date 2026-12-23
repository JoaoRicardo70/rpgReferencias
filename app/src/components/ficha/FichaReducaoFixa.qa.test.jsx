import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FichaFormProvider } from './FichaFormContext';
import { FichaCondicoesEElementais } from './FichaSubComponents';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso } from '../../services/firebase-sync.js';
import { getPassosReducaoDano, aplicarReducoesSequenciais } from '../../core/reducaoDano';

// QA - cartao da Habilidade de Reducao na Ficha: campo de valor fixo, alvo por categoria e linhas de efeitos com escopo.

vi.mock('../../services/firebase-sync.js', async (importOriginal) => ({ ...(await importOriginal()), salvarFichaSilencioso: vi.fn() }));

const base = useStore.getState();
const montar = (extra) => {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: { ...base.minhaFicha, reducoesDano: [], poderes: [], ...extra } });
    render(<FichaFormProvider><FichaCondicoesEElementais /></FichaFormProvider>);
};
const ficha = () => useStore.getState().minhaFicha;
const campoFixo = () => screen.getByLabelText('Dano negado por golpe (valor fixo)');
const placa = (extra = {}) => ({ id: 'r1', nome: 'Placa', percentual: 0, elemento: 'todos', elementos: ['todos'], ...extra });
const depois = (el, dano = 100) => aplicarReducoesSequenciais(dano, getPassosReducaoDano(ficha(), el)).final;

beforeEach(() => { vi.clearAllMocks(); useStore.setState(base, true); });
afterEach(() => cleanup());

describe('Ficha - Habilidade de Reducao com valor fixo', () => {
    it('o campo fixo aparece vazio quando a habilidade nao tem fixo', () => {
        montar({ reducoesDano: [placa()] });
        expect(campoFixo().value).toBe('');
    });
    it('digitar grava o fixo, salva com debounce e reduz o dano', () => {
        montar({ reducoesDano: [placa({ percentual: 50 })] });
        fireEvent.change(campoFixo(), { target: { value: '10' } });
        expect(ficha().reducoesDano[0].fixo).toBe(10);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(depois('fogo')).toBe(40);
    });
    it.each(['0', '-5', 'abc', ''])('valor %j remove a chave fixo (nunca grava lixo)', (v) => {
        montar({ reducoesDano: [placa({ fixo: 7 })] });
        expect(campoFixo().value).toBe('7');
        fireEvent.change(campoFixo(), { target: { value: v === 'abc' ? '' : v } });
        expect('fixo' in ficha().reducoesDano[0]).toBe(false);
        expect(depois('fogo')).toBe(100);
    });
    it('fixo enorme e limitado ao teto', () => {
        montar({ reducoesDano: [placa()] });
        fireEvent.change(campoFixo(), { target: { value: '1e30' } });
        expect(ficha().reducoesDano[0].fixo).toBe(1e15);
    });
    it('o cartao descreve o fixo ("-10 por golpe") quando existe', () => {
        montar({ reducoesDano: [placa({ percentual: 30, fixo: 10 })] });
        expect(campoFixo().value).toBe('10');
        expect(document.querySelector('.reducao-dano-previa').textContent).toMatch(/−10 Placa/);
    });
});

describe('Ficha - alvo por categoria inteira', () => {
    it('o seletor oferece "Todos: Elementos Avancados" e grava o alvo', () => {
        montar({ reducoesDano: [placa({ percentual: 100 })] });
        const add = document.querySelector('.habilidade-alvo-add');
        expect(add.querySelector('option[value="cat:elementos-avancados"]').textContent).toBe('Todos: Elementos Avançados');
        fireEvent.change(add, { target: { value: 'cat:elementos-avancados' } });
        expect(ficha().reducoesDano[0].elementos).toEqual(['cat:elementos-avancados']);
        expect(document.querySelector('.habilidade-alvo-chip').textContent).toContain('Todos: Elementos Avançados');
        expect(depois('gelo')).toBe(0);
        expect(depois('fogo')).toBe(100);
    });
    it('categoria convive com elemento da mesma lista e remover tira so ela', () => {
        montar({ reducoesDano: [placa({ percentual: 100, elemento: 'fogo', elementos: ['fogo'] })] });
        const add = () => document.querySelector('.habilidade-alvo-add');
        fireEvent.change(add(), { target: { value: 'cat:elementos-avancados' } });
        expect(ficha().reducoesDano[0].elementos).toEqual(['fogo', 'cat:elementos-avancados']);
        const chips = document.querySelectorAll('.habilidade-alvo-chip');
        fireEvent.click(chips[1].querySelector('button'));
        expect(ficha().reducoesDano[0].elementos).toEqual(['fogo']);
    });
});

describe('Ficha - reducoes vindas de efeitos ligados', () => {
    const poder = (efeitos) => ({ id: 'p', nome: 'Aura', ativa: true, efeitos });
    it('mostra "contra <alvo>" na linha do efeito com escopo e nada extra no efeito sem escopo', () => {
        montar({ poderes: [poder([
            { atributo: 'reducao_dano', propriedade: 'base', valor: 100, nome: 'Manto Gelido', escopo: 'cat:elementos-avancados' },
            { atributo: 'reducao_dano', propriedade: 'base', valor: 10, nome: 'Pele' },
        ])] });
        expect(screen.getByText(/Manto Gelido \(contra Elementos Avançados\)/)).toBeTruthy();
        expect(screen.queryByText(/Pele \(contra/)).toBeNull();
        expect(screen.getByLabelText('Natureza de Manto Gelido')).toBeTruthy();
    });
    it('natureza automatica do efeito com alvo mostra a deduzida', () => {
        montar({ poderes: [poder([{ atributo: 'reducao_dano', propriedade: 'base', valor: 100, nome: 'Manto', escopo: 'fogo' }])] });
        const sel = screen.getByLabelText('Natureza de Manto');
        expect([...sel.options].find(o => o.value === 'outra').textContent).toBe('Automática (Energética)');
    });
    it('efeito fixo tambem aparece; escopo invalido nao aparece (nao vale)', () => {
        montar({ poderes: [poder([
            { atributo: 'reducao_dano_fixa', propriedade: 'base', valor: 5, nome: 'Placa Leve' },
            { atributo: 'reducao_dano', propriedade: 'base', valor: 100, nome: 'Quebrado', escopo: 'cat:xyz' },
        ])] });
        expect(screen.getByLabelText('Natureza de Placa Leve')).toBeTruthy();
        expect(screen.queryByLabelText('Natureza de Quebrado')).toBeNull();
        expect(screen.queryByText(/Quebrado/)).toBeNull();
    });
});
