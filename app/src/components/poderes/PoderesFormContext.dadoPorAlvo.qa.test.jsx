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
function montar(poderes) {
    mockState = {
        minhaFicha: { poderes }, meuNome: 'Heroi', isMestre: false,
        updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)),
        efeitosTemp: [], setEfeitosTemp: vi.fn(), efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(),
        poderEditandoId: null, setPoderEditandoId: vi.fn((id) => { mockState.poderEditandoId = id; }),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    return render(<PoderesFormProvider><Harness /></PoderesFormProvider>);
}
const editarESalvar = async (id, nome) => {
    act(() => { probe.editarPoder(id); });
    act(() => { probe.setNomePoder(nome); });
    await act(async () => { probe.salvarNovoPoder(); });
};
beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('formulario de Poder - editar preserva dadoPorAlvo', () => {
    it('mantem o campo ao renomear', async () => {
        montar([{ id: 'p1', nome: 'Onda', descricao: 'd', categoria: 'habilidade', dadosQtd: 2, dadosFaces: 6, dadoPorAlvo: { qtd: 2, faces: 6 } }]);
        await editarESalvar('p1', 'Onda Maior');
        const p = mockState.minhaFicha.poderes[0];
        expect(p.nome).toBe('Onda Maior');
        expect(p.dadoPorAlvo).toEqual({ qtd: 2, faces: 6 });
        expect(p.dadosQtd).toBe(2);
    });
    it('mantem mesmo editando os dados proprios e dadosExtra', async () => {
        montar([{ id: 'p1', nome: 'Onda', descricao: 'd', categoria: 'habilidade', dadosQtd: 2, dadosFaces: 6, dadoPorAlvo: { qtd: 1, faces: 4 }, dadosExtra: [{ qtd: 1, faces: 8 }] }]);
        act(() => { probe.editarPoder('p1'); });
        act(() => { probe.setDadosQtd('5'); });
        await act(async () => { probe.salvarNovoPoder(); });
        const p = mockState.minhaFicha.poderes[0];
        expect(p.dadosQtd).toBe(5);
        expect(p.dadoPorAlvo).toEqual({ qtd: 1, faces: 4 });
        expect(p.dadosExtra).toEqual([{ qtd: 1, faces: 8 }]);
    });
    it('Poder sem o campo nao ganha', async () => {
        montar([{ id: 'p1', nome: 'Onda', descricao: 'd', categoria: 'habilidade' }]);
        await editarESalvar('p1', 'Onda 2');
        expect('dadoPorAlvo' in mockState.minhaFicha.poderes[0]).toBe(false);
    });
    it('outro Poder da ficha nao e tocado', async () => {
        montar([{ id: 'p1', nome: 'A', descricao: 'd', categoria: 'habilidade', dadoPorAlvo: { qtd: 3, faces: 6 } }, { id: 'p2', nome: 'B', descricao: 'd', categoria: 'habilidade' }]);
        await editarESalvar('p2', 'B2');
        expect(mockState.minhaFicha.poderes[0].dadoPorAlvo).toEqual({ qtd: 3, faces: 6 });
        expect('dadoPorAlvo' in mockState.minhaFicha.poderes[1]).toBe(false);
    });
});
