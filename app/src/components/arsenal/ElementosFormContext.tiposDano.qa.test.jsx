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
    mockState = { minhaFicha: { ataquesElementais: [item] }, personagens: {}, meuNome: 'Ana', updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)), updateFichaAlvo: vi.fn(), setAbaAtiva: vi.fn(), elemEditandoId: item.id, setElemEditandoId: vi.fn() };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(mockState) : mockState));
    render(<ElementosFormProvider><Harness /></ElementosFormProvider>);
};
const editar = () => { act(() => { probe.setNomeElem('Bola Maior'); }); act(() => { probe.salvarNovoElem(); }); return mockState.minhaFicha.ataquesElementais[0]; };
beforeEach(() => { vi.clearAllMocks(); vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Tecnica Elemental - editar preserva tiposDano', () => {
    it('mantem os Tipos', () => {
        montar({ id: 1, nome: 'Bola', elemento: 'Fogo', tiposDano: ['cortante', 'magico'] });
        const t = editar();
        expect(t.nome).toBe('Bola Maior');
        expect(t.tiposDano).toEqual(['cortante', 'magico']);
    });
    it('sem Tipos nao cria o campo', () => {
        montar({ id: 1, nome: 'Bola', elemento: 'Fogo' });
        expect('tiposDano' in editar()).toBe(false);
    });
});
