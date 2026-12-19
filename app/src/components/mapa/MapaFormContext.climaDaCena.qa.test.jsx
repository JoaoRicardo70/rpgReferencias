import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import { salvarCenarioCompleto } from '../../services/firebase-sync';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
}));

let storeState;
function mockUseStore(state) {
    storeState = state;
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(storeState) : storeState));
    useStore.getState = () => storeState;
}
const baseState = (cenario, isMestre = true) => ({
    minhaFicha: { nome: 'Astolfo' }, meuNome: 'Astolfo', personagens: {}, updateFicha: vi.fn(), feedCombate: [],
    isMestre, mesaCriador: 'Astolfo', alvoSelecionado: null, abaAtiva: 'mapa', cenario,
});
let probe;
function Harness() { probe = useMapaForm(); return null; }
const Tree = () => <MapaFormProvider><Harness /></MapaFormProvider>;
const cenario = () => ({ ativa: 'a', lista: { a: { nome: 'A', hora: 'noite', clima: 'neve' }, b: { nome: 'B' } } });

beforeEach(() => { vi.clearAllMocks(); probe = undefined; });
afterEach(() => cleanup());

describe('MapaFormContext - definirClimaDaCena', () => {
    it('não Mestre: false e nada salvo', () => {
        mockUseStore(baseState(cenario(), false));
        render(<Tree />);
        let r; act(() => { r = probe.definirClimaDaCena('b', 'noite', 'chuva'); });
        expect(r).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('cena inexistente / sem cenário: false', () => {
        mockUseStore(baseState(cenario()));
        render(<Tree />);
        let r; act(() => { r = probe.definirClimaDaCena('zzz', 'noite', 'chuva'); });
        expect(r).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        cleanup();
        mockUseStore(baseState(undefined));
        render(<Tree />);
        act(() => { r = probe.definirClimaDaCena('a', 'noite', 'chuva'); });
        expect(r).toBe(false);
    });
    it("('noite','chuva') grava os dois campos e preserva o resto", () => {
        mockUseStore(baseState(cenario()));
        render(<Tree />);
        let r; act(() => { r = probe.definirClimaDaCena('b', 'noite', 'chuva'); });
        expect(r).toBe(true);
        expect(salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        const salvo = salvarCenarioCompleto.mock.calls[0][0];
        expect(salvo.lista.b).toEqual({ nome: 'B', hora: 'noite', clima: 'chuva' });
        expect(salvo.lista.a).toEqual({ nome: 'A', hora: 'noite', clima: 'neve' });
        expect(salvo.ativa).toBe('a');
    });
    it("('dia','limpo') remove os campos", () => {
        mockUseStore(baseState(cenario()));
        render(<Tree />);
        let r; act(() => { r = probe.definirClimaDaCena('a', 'dia', 'limpo'); });
        expect(r).toBe(true);
        const a = salvarCenarioCompleto.mock.calls[0][0].lista.a;
        expect(a).toEqual({ nome: 'A' });
        expect('hora' in a).toBe(false);
        expect('clima' in a).toBe(false);
    });
    it('só um campo não padrão: o outro é removido; valores inválidos viram padrão', () => {
        mockUseStore(baseState(cenario()));
        render(<Tree />);
        act(() => { probe.definirClimaDaCena('a', 'dia', 'neblina'); });
        expect(salvarCenarioCompleto.mock.calls[0][0].lista.a).toEqual({ nome: 'A', clima: 'neblina' });
        act(() => { probe.definirClimaDaCena('a', 'xx', 'yy'); });
        expect(salvarCenarioCompleto.mock.calls[1][0].lista.a).toEqual({ nome: 'A' });
    });
    it('não muta o cenário do store', () => {
        const c = cenario();
        mockUseStore(baseState(c));
        render(<Tree />);
        act(() => { probe.definirClimaDaCena('a', 'dia', 'limpo'); });
        expect(c.lista.a).toEqual({ nome: 'A', hora: 'noite', clima: 'neve' });
    });
});
