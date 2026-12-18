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
const baseState = (cenario) => ({
    minhaFicha: { nome: 'Astolfo' }, meuNome: 'Astolfo', personagens: {}, updateFicha: vi.fn(), feedCombate: [],
    isMestre: true, mesaCriador: 'Astolfo', alvoSelecionado: null, abaAtiva: 'mapa', cenario,
});
let probe;
function Harness() { probe = useMapaForm(); return null; }
const Tree = () => <MapaFormProvider><Harness /></MapaFormProvider>;

beforeEach(() => { vi.clearAllMocks(); probe = undefined; });
afterEach(() => cleanup());

describe('MapaFormContext - tamanho do mapa por cena', () => {
    it('tamanhoMapa vem da cena aberta: 30 (sem campo), 60 e 45; inválido cai em 30; células acompanham', () => {
        mockUseStore(baseState({ ativa: 'a', lista: { a: { nome: 'A' }, b: { nome: 'B', tamanho: 60 }, c: { nome: 'C', tamanho: 45 }, d: { nome: 'D', tamanho: 31 } } }));
        render(<Tree />);
        expect(probe.tamanhoMapa).toBe(30);
        expect(probe.cells).toHaveLength(900);
        act(() => probe.setCenaVisualizadaId('b'));
        expect(probe.tamanhoMapa).toBe(60);
        expect(probe.cells).toHaveLength(3600);
        expect(probe.cells[3599]).toEqual({ x: 59, y: 59 });
        act(() => probe.setCenaVisualizadaId('c'));
        expect(probe.tamanhoMapa).toBe(45);
        expect(probe.cells).toHaveLength(2025);
        act(() => probe.setCenaVisualizadaId('d'));
        expect(probe.tamanhoMapa).toBe(30);
    });

    it('cena inexistente/sem cenário: 30', () => {
        mockUseStore(baseState(undefined));
        render(<Tree />);
        expect(probe.tamanhoMapa).toBe(30);
    });

    it('criar cena com tamanho 60 guarda tamanho: 60; com 30 (padrão) não guarda a chave; 45 guarda 45', () => {
        mockUseStore(baseState({ ativa: 'a', lista: { a: { nome: 'A' } } }));
        vi.spyOn(window, 'alert').mockImplementation(() => {});
        render(<Tree />);
        const criar = (tam, nome) => {
            act(() => { probe.setNovaCenaNome(nome); probe.setNovaCenaTamanho(tam); });
            let ok; act(() => { ok = probe.criarCenaComCenario({ bioma: 'floresta', semente: 7, detalhe: 'simples' }); });
            expect(ok).toBe(true);
            const lista = salvarCenarioCompleto.mock.calls.at(-1)[0].lista;
            return Object.values(lista).find(c => c.nome === nome);
        };
        const c60 = criar(60, 'Grande');
        expect(c60.tamanho).toBe(60);
        const c30 = criar(30, 'Normal');
        expect('tamanho' in c30).toBe(false);
        const c45 = criar(45, 'Media');
        expect(c45.tamanho).toBe(45);
    });

    it('tamanho inválido no estado vira cena de 30 (sem chave)', () => {
        mockUseStore(baseState({ ativa: 'a', lista: { a: { nome: 'A' } } }));
        render(<Tree />);
        act(() => { probe.setNovaCenaNome('X'); probe.setNovaCenaTamanho(99); });
        act(() => { probe.criarCenaComCenario({ bioma: 'neve', semente: 1, detalhe: 'simples' }); });
        const cena = Object.values(salvarCenarioCompleto.mock.calls.at(-1)[0].lista).find(c => c.nome === 'X');
        expect('tamanho' in cena).toBe(false);
    });
});
