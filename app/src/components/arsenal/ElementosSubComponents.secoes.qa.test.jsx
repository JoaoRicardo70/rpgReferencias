import React from 'react';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { ElementosFormProvider } from './ElementosFormContext';
import { ElementosMagiaCard } from './ElementosSubComponents';
import useStore, { fichaPadrao } from '../../stores/useStore';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    enviarParaFeed: vi.fn(),
}));

const magia = { id: 1, nome: 'Bola', elemento: 'Fogo', equipado: false, descricao: 'd', dadosQtd: 1, dadosFaces: 6, custoValor: 5, energiaCombustao: 'mana' };
afterEach(cleanup);

describe('ElementosMagiaCard - seções', () => {
    const montar = () => {
        const ficha = JSON.parse(JSON.stringify(fichaPadrao));
        ficha.ataquesElementais = [magia];
        useStore.setState({ minhaFicha: ficha, meuNome: 'Heroi', isMestre: false, destaqueSexta: null, personagens: {} });
        render(<ElementosFormProvider><ElementosMagiaCard magia={magia} /></ElementosFormProvider>);
    };
    it('mostra Resumo/Combate/Gerenciar e mantém as ações', () => {
        montar();
        const abas = within(screen.getByRole('group', { name: 'Seções de Bola' })).getAllByRole('button');
        expect(abas.map(b => b.textContent.replace(/^\S+\s/, ''))).toEqual(['Resumo', 'Combate', 'Gerenciar']);
        expect(screen.getByRole('button', { name: 'Preparar Magia' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Reescrever' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Rasgar' })).toBeTruthy();
    });
    it('alterna aria-pressed e o painel visível', () => {
        montar();
        const b = screen.getByRole('button', { name: /Gerenciar/ });
        fireEvent.click(b);
        expect(b.getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByRole('button', { name: /Resumo/ }).getAttribute('aria-pressed')).toBe('false');
        expect(document.querySelector('section[aria-label="Resumo"]').className).toContain('gp-painel--oculto');
        expect(document.querySelector('section[aria-label="Gerenciar"]').className).not.toContain('gp-painel--oculto');
    });
});
