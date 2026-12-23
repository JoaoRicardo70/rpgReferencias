import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
}));
import useStore from '../../stores/useStore';
import RequisitosNoCartao from './RequisitosNoCartao';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import { DURACAO_DESTAQUE } from '../../core/destaqueSexta';

const ficha = {
    poderes: [
        { id: 1, nome: 'Mae' },
        { id: 2, nome: 'Filha Poder', nasceDe: { tipo: 'poder', id: 1 } },
        { id: 3, nome: 'Neta', nasceDe: { tipo: 'tecnica', id: 'a' } },
        { id: 4, nome: 'De Arma', nasceDe: { tipo: 'arma', id: 5 } },
    ],
    ataquesElementais: [{ id: 'a', nome: 'Filha Tec', nasceDe: { tipo: 'poder', id: 1 } }],
    inventario: [{ id: 5, tipo: 'arma', nome: 'Espada' }],
};
const mae = ficha.poderes[0];
const marca = () => useStore.getState().destaqueSexta;
const montar = (item, tipo = 'poder', nomeAlvo) => {
    const el = <RequisitosNoCartao item={item} tipo={tipo} ficha={ficha} />;
    return render(nomeAlvo === undefined ? el : <FichaAlvoProvider nome={nomeAlvo}>{el}</FichaAlvoProvider>);
};
const botao = (nome) => screen.getByRole('button', { name: nome });

beforeEach(() => { vi.useFakeTimers(); useStore.setState({ meuNome: 'Heroi', destaqueSexta: null, cenario: {} }); });
afterEach(() => { cleanup(); vi.useRealTimers(); useStore.setState({ meuNome: '', destaqueSexta: null }); });

describe.each([['sem provider', undefined], ['provider mirando eu mesmo', 'Heroi']])('minha ficha (%s)', (_, alvo) => {
    it('derivadas são botões .req-cartao-link e marcam o campo certo', () => {
        montar(mae, 'poder', alvo);
        expect(botao('Filha Poder').className).toContain('req-cartao-link');
        expect(botao('Filha Poder').getAttribute('type')).toBe('button');
        fireEvent.click(botao('Filha Poder'));
        expect(marca()).toEqual({ campo: 'poderes', id: 2, em: Date.now() });
        fireEvent.click(botao('Filha Tec'));
        expect(marca()).toEqual({ campo: 'ataquesElementais', id: 'a', em: Date.now() });
    });
    it('origem (Poder e Técnica) é botão', () => {
        montar(ficha.poderes[1], 'poder', alvo);
        expect(botao('Mae').className).toContain('req-cartao-link');
        fireEvent.click(botao('Mae'));
        expect(marca()).toMatchObject({ campo: 'poderes', id: 1 });
        cleanup();
        montar(ficha.poderes[2], 'poder', alvo);
        fireEvent.click(botao('Filha Tec'));
        expect(marca()).toMatchObject({ campo: 'ataquesElementais', id: 'a' });
    });
    it('limpa após DURACAO_DESTAQUE', () => {
        montar(mae, 'poder', alvo);
        fireEvent.click(botao('Filha Poder'));
        act(() => { vi.advanceTimersByTime(DURACAO_DESTAQUE - 1); });
        expect(marca()).not.toBeNull();
        act(() => { vi.advanceTimersByTime(1); });
        expect(marca()).toBeNull();
    });
});

describe('temporizador e origem sem destino', () => {
    it('o timer antigo não apaga um destaque mais novo', () => {
        montar(mae);
        fireEvent.click(botao('Filha Poder'));
        act(() => { vi.advanceTimersByTime(3000); });
        fireEvent.click(botao('Filha Tec'));
        act(() => { vi.advanceTimersByTime(DURACAO_DESTAQUE - 3000); });
        expect(marca()).toMatchObject({ id: 'a' });
        act(() => { vi.advanceTimersByTime(3000); });
        expect(marca()).toBeNull();
    });
    it('origem de arma é só texto', () => {
        montar(ficha.poderes[3]);
        expect(screen.queryByRole('button')).toBeNull();
        expect(document.querySelector('.req-cartao-selo').textContent).toMatch(/Nasce de: Espada/);
    });
});

describe('ficha de outro personagem (Mestre)', () => {
    it('derivadas e origem são texto puro', () => {
        montar(mae, 'poder', 'Outro');
        expect(screen.queryByRole('button')).toBeNull();
        expect(document.querySelector('.req-cartao-selo').textContent).toBe('🌿 Derivadas: Filha Poder, Filha Tec');
        cleanup();
        montar(ficha.poderes[1], 'poder', 'Outro');
        expect(screen.queryByRole('button')).toBeNull();
        expect(document.querySelector('.req-cartao-selo').textContent).toBe('🌳 Nasce de: Mae');
    });
});
