import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoderesFormProvider, usePoderesForm } from './PoderesFormContext';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    enviarParaFeed: vi.fn(),
}));

let mockState; let probe;
function Harness() { probe = usePoderesForm(); return null; }

function montarStore() {
    mockState = {
        minhaFicha: { poderes: [] }, meuNome: 'Alice', isMestre: false,
        updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)),
        efeitosTemp: [], setEfeitosTemp: vi.fn(), efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(),
        poderEditandoId: null, setPoderEditandoId: vi.fn((id) => { mockState.poderEditandoId = id; }),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    return render(<PoderesFormProvider><Harness /></PoderesFormProvider>);
}
const criar = async (empurrao) => {
    act(() => { probe.setAbaAtual('poder'); probe.setNomePoder('Palma'); probe.setDescricaoPoder('d'); if (empurrao !== undefined) probe.setPoderEmpurrao(empurrao); });
    await act(async () => { probe.salvarNovoPoder(); });
};
const salvo = () => mockState.minhaFicha.poderes[0];
const editarESalvar = async (empurrao) => {
    act(() => { probe.editarPoder(salvo().id); });
    act(() => { probe.setPoderEmpurrao(empurrao); });
    await act(async () => { probe.salvarNovoPoder(); });
};

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('formulário de Poder - empurrão', () => {
    it('grava como número', async () => {
        montarStore();
        await criar('5');
        expect(salvo().empurrao).toBe(5);
    });
    it('aplica o teto de 30', async () => {
        montarStore();
        await criar('99');
        expect(salvo().empurrao).toBe(30);
    });
    it.each([[undefined], [''], ['0'], ['-4'], ['abc']])('valor %j não grava o campo', async (v) => {
        montarStore();
        await criar(v);
        expect(mockState.minhaFicha.poderes).toHaveLength(1);
        expect('empurrao' in salvo()).toBe(false);
    });
    it('depois de salvar o formulário volta vazio', async () => {
        montarStore();
        await criar('5');
        expect(probe.poderEmpurrao).toBe('');
    });
    it('editar carrega o valor e salvar o troca', async () => {
        montarStore();
        await criar('5');
        act(() => { probe.editarPoder(salvo().id); });
        expect(probe.poderEmpurrao).toBe(5);
        act(() => { probe.setPoderEmpurrao('8'); });
        await act(async () => { probe.salvarNovoPoder(); });
        expect(mockState.minhaFicha.poderes).toHaveLength(1);
        expect(salvo().empurrao).toBe(8);
    });
    it.each([[''], ['0']])('limpar com %j na edição remove o campo', async (v) => {
        montarStore();
        await criar('5');
        await editarESalvar(v);
        expect('empurrao' in salvo()).toBe(false);
    });
    it('editar um Poder antigo (sem empurrão) não cria o campo nem herda o do anterior', async () => {
        montarStore();
        await criar('5');
        mockState.minhaFicha.poderes.push({ id: 999, nome: 'Antigo', categoria: 'poder', efeitos: [], efeitosPassivos: [] });
        act(() => { probe.editarPoder(salvo().id); });
        act(() => { probe.cancelarEdicaoPoder(); });
        expect(probe.poderEmpurrao).toBe('');
        act(() => { probe.editarPoder(999); });
        expect(probe.poderEmpurrao).toBe('');
    });
});
