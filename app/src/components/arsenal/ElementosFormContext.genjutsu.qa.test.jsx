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
    mockState = { minhaFicha: { ataquesElementais: [item] }, personagens: {}, meuNome: 'Aria', updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)), updateFichaAlvo: vi.fn(), setAbaAtiva: vi.fn(), elemEditandoId: item.id, setElemEditandoId: vi.fn() };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(mockState) : mockState));
    render(<ElementosFormProvider><Harness /></ElementosFormProvider>);
};
const editar = () => { act(() => { probe.setNomeElem('Miragem Maior'); }); act(() => { probe.salvarNovoElem(); }); return mockState.minhaFicha.ataquesElementais[0]; };
beforeEach(() => { vi.clearAllMocks(); vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Técnica elemental - editar preserva genjutsu', () => {
    it('mantém rank, sentidos e maestria', () => {
        montar({ id: 1, nome: 'Miragem', elemento: 'Fogo', genjutsu: { rank: 6, sentidos: ['visao'], maestria: 45 } });
        const t = editar();
        expect(t.nome).toBe('Miragem Maior');
        expect(t.genjutsu).toEqual({ rank: 6, sentidos: ['visao'], maestria: 45 });
    });
    it('sem genjutsu não cria o campo', () => {
        montar({ id: 1, nome: 'Chama', elemento: 'Fogo' });
        expect('genjutsu' in editar()).toBe(false);
    });
});
