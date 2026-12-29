import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ElementosFormProvider, useElementosForm } from './ElementosFormContext';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso, salvarFichaAlvoSilencioso } from '../../services/firebase-sync';

// QA — Grimório (ElementosFormContext): energias do formulário pela regra (⇄ flexível / 🔒 Kekkei), a gravação ao salvar
// e o acerto automático das técnicas gravadas fora da regra (uma vez, só na minha ficha ou no livro do Mestre).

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

let mockState;
function montarStore(overrides = {}) {
    mockState = {
        minhaFicha: { ataquesElementais: [] },
        personagens: {},
        meuNome: 'Heroi', isMestre: false,
        updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)),
        updateFichaAlvo: vi.fn((nome, cb) => cb(mockState.personagens[nome])),
        abrirFichaNaPagina: vi.fn(),
        elemEditandoId: null,
        setElemEditandoId: vi.fn((id) => { mockState.elemEditandoId = id; }),
        ...overrides,
    };
    useStore.mockImplementation((selector) => (typeof selector === 'function' ? selector(mockState) : mockState));
    return mockState;
}

let probe;
function Harness() { probe = useElementosForm(); return null; }
const renderizar = () => render(<ElementosFormProvider><Harness /></ElementosFormProvider>);
const valores = () => probe.allowedEnergies.map(o => o.value);

beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(window, 'alert').mockImplementation(() => {});
});
afterEach(() => { cleanup(); probe = undefined; vi.restoreAllMocks(); });

describe('allowedEnergies', () => {
    it('Fogo (Básicos): só "flexivel"', () => {
        montarStore();
        renderizar();
        act(() => { probe.setAbaAtual('basicos'); probe.selecionarElemento('Fogo'); });
        expect(valores()).toEqual(['flexivel']);
        expect(probe.energiaCombustao).toBe('flexivel');
    });
    it('Caos e Cosmos: só "flexivel"', () => {
        montarStore();
        renderizar();
        act(() => { probe.setAbaAtual('primordiais_verdadeiros'); probe.selecionarElemento('Caos'); });
        expect(valores()).toEqual(['flexivel']);
        act(() => { probe.setAbaAtual('absolutos'); probe.selecionarElemento('Cosmos'); });
        expect(valores()).toEqual(['flexivel']);
    });
    it('Kekkei na aba do Chakra: só energia fixa (Chakra), sem "flexivel"', () => {
        montarStore();
        renderizar();
        act(() => { probe.setAbaAtual('chakra'); });
        act(() => { probe.selecionarElemento('Elemento Madeira'); });
        expect(valores()).toEqual(['chakra']);
        expect(probe.energiaCombustao).toBe('chakra');
    });
    it('Kekkei fora da aba do Chakra: Mana/Aura/Chakra fixas, sem "flexivel"', () => {
        montarStore();
        renderizar();
        act(() => { probe.setAbaAtual('basicos'); });
        act(() => { probe.selecionarElemento('Elemento Veneno'); });
        expect(valores()).toEqual(['mana', 'aura', 'chakra']);
        expect(valores()).not.toContain('flexivel');
        // Kekkei começa em Chakra (a energia padrão dos Kekkei, a mesma de energiaGravadaPelaRegra).
        expect(probe.energiaCombustao).toBe('chakra');
    });
});

describe('salvarNovoElem — energia gravada pela regra', () => {
    const salvar = (elemento, energia, aba = 'basicos') => {
        act(() => { probe.setAbaAtual(aba); });
        act(() => { probe.selecionarElemento(elemento); });
        act(() => { probe.setNomeElem('Nova'); probe.setEnergiaCombustao(energia); });
        act(() => { probe.salvarNovoElem(); });
        return mockState.minhaFicha.ataquesElementais.at(-1);
    };
    it('Fogo com energia "mana" no estado vira "flexivel"', () => {
        montarStore();
        renderizar();
        expect(salvar('Fogo', 'mana').energiaCombustao).toBe('flexivel');
    });
    it('Kekkei com "flexivel" no estado vira Chakra', () => {
        montarStore();
        renderizar();
        expect(salvar('Elemento Madeira', 'flexivel', 'chakra').energiaCombustao).toBe('chakra');
    });
    it('revisar uma flexível mantém a energiaEscolhida', () => {
        montarStore({ minhaFicha: { ataquesElementais: [{ id: 1, nome: 'Bola', elemento: 'Fogo', energiaCombustao: 'flexivel', energiaEscolhida: 'aura', custoValor: 1 }] } });
        const { rerender } = renderizar();
        act(() => { probe.editarElem(1); });
        rerender(<ElementosFormProvider><Harness /></ElementosFormProvider>);
        expect(probe.energiaCombustao).toBe('flexivel');
        act(() => { probe.salvarNovoElem(); });
        expect(mockState.minhaFicha.ataquesElementais[0]).toMatchObject({ id: 1, energiaCombustao: 'flexivel', energiaEscolhida: 'aura' });
    });
});

describe('acerto automático das técnicas fora da regra', () => {
    const foraDaRegra = () => ({ ataquesElementais: [
        { id: 1, nome: 'Bola', elemento: 'Fogo', energiaCombustao: 'mana' },
        { id: 2, nome: 'Mokuton', elemento: 'Elemento Madeira', energiaCombustao: 'flexivel' },
        { id: 3, nome: 'Kame', elemento: 'Ki', energiaCombustao: 'aura' },
    ] });

    it('na minha ficha: acerta e salva uma vez (debounce), guardando a energia de antes como escolha', () => {
        const state = montarStore({ minhaFicha: foraDaRegra() });
        renderizar();
        expect(state.updateFicha).toHaveBeenCalledTimes(1);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        const [a, b, c] = state.minhaFicha.ataquesElementais;
        expect(a).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'mana' });
        expect(b.energiaCombustao).toBe('chakra');
        expect(c.energiaCombustao).toBe('aura');
    });
    it('não salva de novo depois de acertada (ficha nova, já na regra)', () => {
        const state = montarStore({ minhaFicha: foraDaRegra() });
        const { rerender } = renderizar();
        state.minhaFicha = { ...state.minhaFicha, ataquesElementais: state.minhaFicha.ataquesElementais.map(t => ({ ...t })) };
        rerender(<ElementosFormProvider><Harness /></ElementosFormProvider>);
        rerender(<ElementosFormProvider><Harness /></ElementosFormProvider>);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });
    it('não repete enquanto a contagem for a mesma (ex.: gravação ainda não voltou)', () => {
        const state = montarStore({ minhaFicha: foraDaRegra() });
        state.updateFicha = vi.fn(); // não aplica nada: a ficha continua fora da regra
        const { rerender } = renderizar();
        state.minhaFicha = { ...state.minhaFicha };
        rerender(<ElementosFormProvider><Harness /></ElementosFormProvider>);
        expect(state.updateFicha).toHaveBeenCalledTimes(1);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });
    it('ficha já na regra: não grava nada', () => {
        const state = montarStore({ minhaFicha: { ataquesElementais: [{ id: 1, elemento: 'Fogo', energiaCombustao: 'flexivel' }, { id: 2, elemento: 'Fogo' }] } });
        renderizar();
        expect(state.updateFicha).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('ficha de outro jogador sem ser Mestre: não mexe', () => {
        const state = montarStore({ personagens: { Outro: foraDaRegra() } });
        render(<FichaAlvoProvider nome="Outro"><ElementosFormProvider><Harness /></ElementosFormProvider></FichaAlvoProvider>);
        expect(state.updateFichaAlvo).not.toHaveBeenCalled();
        expect(salvarFichaAlvoSilencioso).not.toHaveBeenCalled();
        expect(state.personagens.Outro.ataquesElementais[0].energiaCombustao).toBe('mana');
    });
    it('livro do Mestre (ficha de outro): acerta e salva a ficha DELE', () => {
        const state = montarStore({ isMestre: true, personagens: { Outro: foraDaRegra() } });
        render(<FichaAlvoProvider nome="Outro"><ElementosFormProvider><Harness /></ElementosFormProvider></FichaAlvoProvider>);
        expect(state.updateFichaAlvo).toHaveBeenCalledTimes(1);
        expect(salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Outro');
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(state.personagens.Outro.ataquesElementais[0]).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'mana' });
    });
});
