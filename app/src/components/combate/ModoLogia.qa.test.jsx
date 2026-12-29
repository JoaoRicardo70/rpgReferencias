import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ModoLogia from './ModoLogia';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarFichaSilencioso } from '../../services/firebase-sync';

// QA - controle do Modo Logia.
vi.mock('../../services/firebase-sync', async (o) => ({ ...(await o()), enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn() }));

const base = useStore.getState();
const preparar = (logias, ficha = {}, extra = {}) => useStore.setState({ meuNome: 'Heroi', minhaFicha: { poderes: [], ...ficha }, personagens: {}, cenario: { logias }, ...extra });
const botao = (r) => screen.getByRole('button', { name: new RegExp(r) });

beforeEach(() => { vi.clearAllMocks(); useStore.setState(base, true); });
afterEach(() => cleanup());

describe('ModoLogia', () => {
    it.each([undefined, {}, { Goblin: ['fogo'] }, 'lixo', { Heroi: 'fogo' }])('invisível sem liberação (%j), mesmo com marca na ficha', (logias) => {
        preparar(logias, { logiaAtiva: 'fogo' });
        expect(render(<ModoLogia />).container.innerHTML).toBe('');
    });
    it('liga, troca, desliga, grava e avisa no Feed', () => {
        preparar({ Heroi: { 0: 'fogo', 1: 'agua' } });
        render(<ModoLogia />);
        fireEvent.click(botao('Fogo'));
        expect(useStore.getState().minhaFicha.logiaAtiva).toBe('fogo');
        expect(botao('Fogo').getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(botao('Água'));
        expect(useStore.getState().minhaFicha.logiaAtiva).toBe('agua');
        expect(botao('Fogo').getAttribute('aria-pressed')).toBe('false');
        fireEvent.click(botao('Água'));
        expect(useStore.getState().minhaFicha.logiaAtiva).toBeNull();
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(3);
        const textos = enviarParaFeed.mock.calls.map(c => c[0].texto);
        expect(textos).toHaveLength(3);
        expect(textos[0]).toContain('Heroi virou Fogo');
        expect(textos[2]).toContain('desligado');
    });
    it('retirar a liberação some com o controle', () => {
        preparar({ Heroi: ['fogo'] }, { logiaAtiva: 'fogo' });
        const r = render(<ModoLogia />);
        act(() => { useStore.setState({ cenario: { logias: {} } }); });
        expect(r.container.innerHTML).toBe('');
    });
    it('NPC visto pelo Mestre: NÃO anuncia no Feed (segredo do Mestre)', () => {
        preparar({ Goblin: ['fogo'] }, {}, { isMestre: true, meuNome: 'Mestre', personagens: { Goblin: { isNPC: true, poderes: [] } } });
        render(<FichaAlvoProvider nome="Goblin"><ModoLogia /></FichaAlvoProvider>);
        fireEvent.click(botao('Fogo'));
        expect(useStore.getState().personagens.Goblin.logiaAtiva).toBe('fogo');
        const publicos = enviarParaFeed.mock.calls.map(c => c[0]).filter(f => !f.privado);
        expect(publicos).toEqual([]);
    });
});
