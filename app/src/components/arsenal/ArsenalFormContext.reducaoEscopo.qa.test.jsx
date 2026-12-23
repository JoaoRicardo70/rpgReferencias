import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ArsenalFormProvider, useArsenalForm } from './ArsenalFormContext';
import useStore from '../../stores/useStore';

// QA - efeitos de reducao de dano com escopo gravados pelo formulario do Arsenal (ativos e passivos).

vi.mock('../../stores/useStore', async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, default: vi.fn() };
});
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    enviarParaFeed: vi.fn(),
}));

let mockState; let probe;
function Harness() { probe = useArsenalForm(); return null; }
const ativos = () => mockState.setEfeitosTempArsenal.mock.calls.at(-1)[0];
const passivos = () => mockState.setEfeitosTempPassivosArsenal.mock.calls.at(-1)[0];

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    mockState = {
        minhaFicha: { inventario: [] }, personagens: {}, meuNome: 'Heroi',
        updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)),
        itemEditandoId: null, setItemEditandoId: vi.fn(),
        efeitosTempArsenal: [], setEfeitosTempArsenal: vi.fn(),
        efeitosTempPassivosArsenal: [], setEfeitosTempPassivosArsenal: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    render(<ArsenalFormProvider><Harness /></ArsenalFormProvider>);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const ativo = (atributo, escopo, valor = '100') => {
    act(() => { probe.setNovoAtr(atributo); });
    act(() => { probe.setNomeEfeito('Manto'); });
    act(() => { probe.setNovoVal(valor); });
    act(() => { probe.setNovoEscopo(escopo); });
    act(() => { probe.addEfeitoTemp(); });
};
const passivo = (atributo, escopo, valor = '100') => {
    act(() => { probe.setNovoAtrPassivo(atributo); });
    act(() => { probe.setNomeEfeitoPassivo('Couraca'); });
    act(() => { probe.setNovoValPassivo(valor); });
    act(() => { probe.setNovoEscopoPassivo(escopo); });
    act(() => { probe.addEfeitoPassivoTemp(); });
};

describe('Arsenal: escopo da reducao', () => {
    it('efeito ativo reducao_dano grava o escopo canonico', () => {
        ativo('reducao_dano', 'cat:elementos-avancados');
        expect(ativos()).toEqual([{ nome: 'Manto', atributo: 'reducao_dano', propriedade: 'base', valor: '100', escopo: 'cat:elementos-avancados' }]);
    });
    it('efeito ativo reducao_dano_fixa grava o escopo', () => {
        ativo('reducao_dano_fixa', 'Fogo', '8');
        expect(ativos()[0]).toMatchObject({ atributo: 'reducao_dano_fixa', valor: '8', escopo: 'fogo' });
    });
    it('efeito passivo grava o escopo', () => {
        passivo('reducao_dano', 'dano:cortante', '50');
        expect(passivos()[0]).toMatchObject({ nome: 'Couraca', atributo: 'reducao_dano', escopo: 'dano:cortante' });
    });
    it('passivo fixo grava o escopo', () => {
        passivo('reducao_dano_fixa', 'cat:cinetico', '5');
        expect(passivos()[0]).toMatchObject({ atributo: 'reducao_dano_fixa', escopo: 'cat:cinetico' });
    });
    it('sem escopo, "todos" ou escopo invalido: nao grava a chave (todo dano)', () => {
        ['', 'todos', 'ataque', 'cat:xyz'].forEach((esc) => {
            ativo('reducao_dano', esc, '10');
            expect('escopo' in ativos()[0]).toBe(false);
            passivo('reducao_dano', esc, '10');
            expect('escopo' in passivos()[0]).toBe(false);
        });
    });
    it('sobra de escopo em outro atributo (forca) nao e gravada', () => {
        ativo('forca', 'fogo', '5');
        expect('escopo' in ativos()[0]).toBe(false);
        passivo('forca', 'cat:elementos-basicos', '5');
        expect('escopo' in passivos()[0]).toBe(false);
    });
    it('sem nome ou sem valor continua recusando', () => {
        act(() => { probe.setNovoAtr('reducao_dano'); });
        act(() => { probe.setNovoEscopo('fogo'); });
        act(() => { probe.addEfeitoTemp(); });
        expect(mockState.setEfeitosTempArsenal).not.toHaveBeenCalled();
        expect(window.alert).toHaveBeenCalled();
    });
    it('o formulario limpa o escopo depois de adicionar (como o Livro dos Poderes)', () => {
        ativo('reducao_dano', 'fogo', '10');
        expect(probe.novoEscopo).toBe('');
    });
});
