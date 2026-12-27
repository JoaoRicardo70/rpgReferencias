import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import { CompendioFormProvider, useCompendioForm } from './CompendioFormContext';

vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(), enviarParaFeed: vi.fn(), uploadImagem: vi.fn() }));

let ctx = null;
function Sonda() { ctx = useCompendioForm(); return null; }
const montar = () => render(<CompendioFormProvider><Sonda /></CompendioFormProvider>);

beforeEach(() => { useStore.setState({ minhaFicha: { bio: {} }, personagens: {}, compendioSecaoPedida: null }); });
afterEach(() => cleanup());

describe('seção pedida pela Sexta-Feira', () => {
    it('sem pedido abre em classes', () => { montar(); expect(ctx.secaoAtiva).toBe('classes'); });
    it('pedido recente antes de montar abre a seção', () => {
        useStore.getState().pedirSecaoCompendio('registro');
        montar();
        expect(ctx.secaoAtiva).toBe('registro');
    });
    it('pedido velho é ignorado', () => {
        useStore.setState({ compendioSecaoPedida: { secao: 'regras', em: Date.now() - 60000 } });
        montar();
        expect(ctx.secaoAtiva).toBe('classes');
    });
    it('pedido com a aba já aberta troca a seção; inválido não', () => {
        montar();
        act(() => { useStore.getState().pedirSecaoCompendio('condicoes'); });
        expect(ctx.secaoAtiva).toBe('condicoes');
        act(() => { useStore.getState().pedirSecaoCompendio('xpto'); });
        expect(ctx.secaoAtiva).toBe('condicoes');
    });
});
