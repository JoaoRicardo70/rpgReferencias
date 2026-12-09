import React from 'react';
import { render, screen, cleanup, fireEvent, renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import AjustePercepcao from './AjustePercepcao';
import useCegueira, { useNomeNaTela } from '../shared/useCegueira';
import useStore from '../../stores/useStore';
import { salvarCenarioCompleto } from '../../services/firebase-sync';
import { calcularDiffFirebase } from '../../core/utils';

vi.mock('../../services/firebase-sync', () => ({ salvarCenarioCompleto: vi.fn() }));

const cego = (extra = {}) => ({ condicoes: [{ id: 'cego', stacks: 1 }], poderes: [], passivas: [], inventario: [], ...extra });
const select = () => screen.queryByRole('combobox', { name: 'Percepção de Alice no Mapa' });

beforeEach(() => {
    vi.clearAllMocks();
    useStore.setState({ isMestre: false, meuNome: 'Alice', minhaFicha: cego(), cenario: { ativa: 'default' } });
});
afterEach(() => cleanup());

describe('AjustePercepcao (Mestre)', () => {
    it('não aparece para quem enxerga ou sem ficha', () => {
        const { container, rerender } = render(<AjustePercepcao nome="Alice" ficha={{ condicoes: [] }} />);
        expect(container.innerHTML).toBe('');
        rerender(<AjustePercepcao nome="Alice" ficha={null} />);
        expect(container.innerHTML).toBe('');
    });
    it('no automático mostra o que os efeitos dão agora', () => {
        render(<AjustePercepcao nome="Alice" ficha={cego({ passivas: [{ efeitos: [{ atributo: 'perceber_sem_visao', propriedade: 'base', valor: 1 }] }] })} />);
        expect(select().value).toBe('');
        expect(screen.getByText(/Pelos efeitos ativos agora: só vultos/)).toBeTruthy();
    });
    it('grava a escolha no cenário preservando o resto', () => {
        useStore.setState({ cenario: { ativa: 'c1', percepcaoCegos: { Bruno: 'nada' } } });
        render(<AjustePercepcao nome="Alice" ficha={cego()} />);
        fireEvent.change(select(), { target: { value: 'vultos' } });
        const esperado = { ativa: 'c1', percepcaoCegos: { Bruno: 'nada', Alice: 'vultos' } };
        expect(useStore.getState().cenario).toEqual(esperado);
        expect(salvarCenarioCompleto).toHaveBeenCalledWith(esperado);
        expect(select().value).toBe('vultos');
        expect(screen.queryByText(/Pelos efeitos ativos/)).toBeNull();
    });
    it('voltar ao automático remove a chave e o diff do Firebase apaga só ela', () => {
        const antes = { ativa: 'c1', percepcaoCegos: { Bruno: 'nada', Alice: 'vultos' } };
        useStore.setState({ cenario: antes });
        render(<AjustePercepcao nome="Alice" ficha={cego()} />);
        fireEvent.change(select(), { target: { value: '' } });
        const novo = salvarCenarioCompleto.mock.calls[0][0];
        expect(novo.percepcaoCegos).toEqual({ Bruno: 'nada' });
        expect(calcularDiffFirebase(antes, novo)).toEqual({ 'percepcaoCegos/Alice': null });
    });
});

describe('useCegueira / useNomeNaTela', () => {
    it('lê o ajuste do Mestre só para o meu nome', () => {
        useStore.setState({ cenario: { percepcaoCegos: { Bruno: 'distingue' } } });
        const { result } = renderHook(() => useCegueira());
        expect(result.current).toBe(0);
        act(() => useStore.setState({ cenario: { percepcaoCegos: { Alice: 'distingue' } } }));
        expect(result.current).toBe(2);
    });
    it('Mestre nunca é afetado; quem enxerga também não', () => {
        useStore.setState({ isMestre: true });
        const { result } = renderHook(() => useCegueira());
        expect(result.current).toBeNull();
        act(() => useStore.setState({ isMestre: false, minhaFicha: { condicoes: [] } }));
        expect(result.current).toBeNull();
    });
    it.each([['nada', 'vulto'], ['vultos', 'vulto'], ['distingue', 'Bruno']])('ajuste %s: nome do outro vira %s', (ajuste, esperado) => {
        useStore.setState({ cenario: { percepcaoCegos: { Alice: ajuste } } });
        const { result } = renderHook(() => useNomeNaTela());
        expect(result.current('Bruno')).toBe(esperado);
        expect(result.current('Alice')).toBe('Alice');
        expect(result.current('')).toBe('');
        expect(result.current(undefined)).toBeUndefined();
    });
});
