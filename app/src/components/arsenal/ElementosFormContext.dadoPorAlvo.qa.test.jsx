import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ElementosFormProvider, useElementosForm } from './ElementosFormContext';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', async (importOriginal) => ({ ...(await importOriginal()), default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(),
}));

let mockState; let probe;
function Harness() { probe = useElementosForm(); return null; }
const montar = (item) => {
    mockState = { minhaFicha: { ataquesElementais: [item] }, personagens: {}, meuNome: 'Heroi', updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)), updateFichaAlvo: vi.fn(), setAbaAtiva: vi.fn(), elemEditandoId: item.id, setElemEditandoId: vi.fn() };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(mockState) : mockState));
    render(<ElementosFormProvider><Harness /></ElementosFormProvider>);
};
const editar = () => { act(() => { probe.setNomeElem('Bola Maior'); }); act(() => { probe.salvarNovoElem(); }); return mockState.minhaFicha.ataquesElementais[0]; };
beforeEach(() => { vi.clearAllMocks(); vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Tecnica Elemental - editar preserva dadoPorAlvo', () => {
    it('mantem o campo (objeto) ao editar o nome', () => {
        montar({ id: 1, nome: 'Bola', elemento: 'Fogo', dadoPorAlvo: { qtd: 2, faces: 6 } });
        const t = editar();
        expect(t.nome).toBe('Bola Maior');
        expect(t.dadoPorAlvo).toEqual({ qtd: 2, faces: 6 });
    });
    it('sem o campo nao cria', () => {
        montar({ id: 1, nome: 'Bola', elemento: 'Fogo' });
        expect('dadoPorAlvo' in editar()).toBe(false);
    });
    it('preserva junto de outros campos editados na lista (tiposDano)', () => {
        montar({ id: 1, nome: 'Bola', elemento: 'Fogo', dadoPorAlvo: { qtd: 1, faces: 8 }, tiposDano: ['cortante', 'magico'] });
        const t = editar();
        expect(t.dadoPorAlvo).toEqual({ qtd: 1, faces: 8 });
        expect(t.tiposDano).toEqual(['cortante', 'magico']);
    });
});
