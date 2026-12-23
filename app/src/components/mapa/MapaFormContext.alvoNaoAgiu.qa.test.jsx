import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import * as firebaseSync from '../../services/firebase-sync';
import { aindaNaoAgiu } from '../../core/combateEstado';

// QA - iniciar combate marca o primeiro da ordem; avancar turno marca o proximo, na mesma gravacao do cenario (condicao alvo_nao_agiu).

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
    salvarCamposPersonagem: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)),
    zerarIniciativaGlobal: vi.fn(),
}));
vi.mock('../../services/gatilhosEventos', async (importOriginal) => {
    const real = await importOriginal();
    return { ...real, dispararEventoEmPersonagem: vi.fn(() => ({ textos: [], caminhos: [], chaves: [], disparou: false })) };
});

let storeState;
function mockUseStore(state) {
    storeState = state;
    useStore.mockImplementation((selector) => (typeof selector === 'function' ? selector(storeState) : storeState));
    useStore.getState = () => storeState;
}

const ficha = (overrides = {}) => ({
    iniciativa: 0,
    posicao: { x: 0, y: 0, z: 0 },
    acoes: { padrao: { max: 1, atual: 0 }, bonus: { max: 1, atual: 0 }, reacao: { max: 1, atual: 0 } },
    vida: { base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mAbsoluto: 1.0, mUnico: '1.0', atual: 1, regeneracao: 0 },
    poderes: [], inventario: [], passivas: [],
    combate: { fadigaTurnos: 0, fadigaPorTurno: 5 },
    ...overrides,
});

// Ordem de iniciativa: Vilao (20), Heroi (10), Aliado (5)
function baseState(overrides = {}) {
    const minhaFicha = ficha({ iniciativa: 10 });
    return {
        minhaFicha, meuNome: 'Heroi',
        updateFicha: vi.fn((cb) => cb(minhaFicha)),
        feedCombate: [], isMestre: true, mesaCriador: '',
        personagens: {
            Vilao: { nome: 'Vilao', iniciativa: 20, posicao: { x: 5, y: 5, z: 0 } },
            Aliado: { nome: 'Aliado', iniciativa: 5, posicao: { x: 6, y: 6, z: 0 } },
        },
        alvoSelecionado: null, abaAtiva: 'mapa',
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
        ...overrides,
    };
}

let probe;
function Harness() { probe = useMapaForm(); return null; }
function montar(state) { mockUseStore(state); return render(<MapaFormProvider><Harness /></MapaFormProvider>); }
const cenarioSalvo = () => { const c = firebaseSync.salvarCenarioCompleto.mock.calls; return c.length ? c[c.length - 1][0] : null; };

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); });

describe('Mapa: marcas de "ja agiu" (alvo_nao_agiu)', () => {
    it('iniciar combate marca so o primeiro da ordem, na mesma gravacao que ativa o combate', () => {
        montar(baseState());
        act(() => { probe.iniciarCombate(); });
        expect(firebaseSync.salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        const c = cenarioSalvo();
        expect(c.combates.default.ativo).toBe(true);
        expect(c.combates.default.agiram).toEqual({ Vilao: true });
        expect(aindaNaoAgiu(c, 'default', 'Vilao')).toBe(false);
        expect(aindaNaoAgiu(c, 'default', 'Heroi')).toBe(true);
        expect(aindaNaoAgiu(c, 'default', 'Aliado')).toBe(true);
    });
    it('reiniciar um combate novo zera marcas antigas (so o primeiro da ordem fica)', () => {
        montar(baseState({ cenario: { ativa: 'default', lista: { default: { nome: 'Cena' } }, turnoAtualIndex: 0, combates: { default: { ativo: false, agiram: { Aliado: true } } } } }));
        act(() => { probe.iniciarCombate(); });
        expect(cenarioSalvo().combates.default.agiram).toEqual({ Vilao: true });
    });
    it('avancar turno marca o proximo, mantem as marcas anteriores e grava junto com o turno', () => {
        const state = baseState({ cenario: { ativa: 'default', lista: { default: { nome: 'Cena' } }, turnoAtualIndex: 0, combates: { default: { ativo: true, rodada: 1, iniciadoEm: 1, agiram: { Vilao: true } } } } });
        montar(state);
        act(() => { probe.avancarTurno(); });
        expect(firebaseSync.salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        const c = cenarioSalvo();
        expect(c.turnoAtualIndex).toBe(1);
        expect(c.combates.default.agiram).toEqual({ Vilao: true, Heroi: true });
        expect(aindaNaoAgiu(c, 'default', 'Aliado')).toBe(true);
    });
    it('uma volta completa: apos a rodada virar todos ja agiram e as marcas sobrevivem', () => {
        const state = baseState({ cenario: { ativa: 'default', lista: { default: { nome: 'Cena' } }, turnoAtualIndex: 2, combates: { default: { ativo: true, rodada: 1, iniciadoEm: 1, agiram: { Vilao: true, Heroi: true, Aliado: true } } } } });
        montar(state);
        act(() => { probe.avancarTurno(); });
        const c = cenarioSalvo();
        expect(c.turnoAtualIndex).toBe(0);
        expect(c.combates.default.rodada).toBe(2);
        expect(c.combates.default.agiram).toEqual({ Vilao: true, Heroi: true, Aliado: true });
    });
    it('avancar turno em combate antigo (sem agiram) passa a registrar a partir dali', () => {
        montar(baseState({ cenario: { ativa: 'default', lista: { default: { nome: 'Cena' } }, turnoAtualIndex: 0, combates: { default: { ativo: true, rodada: 1, iniciadoEm: 1 } } } }));
        act(() => { probe.avancarTurno(); });
        expect(cenarioSalvo().combates.default.agiram).toEqual({ Heroi: true });
    });
    it('sem combate ativo nao grava nem marca nada', () => {
        montar(baseState());
        act(() => { probe.avancarTurno(); });
        expect(firebaseSync.salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('jogador (nao Mestre) nao inicia, logo nada e marcado', () => {
        montar(baseState({ isMestre: false }));
        act(() => { probe.iniciarCombate(); });
        expect(firebaseSync.salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('nome de combatente com caracteres proibidos vira chave segura no Firebase', () => {
        const state = baseState({ personagens: { 'Dr. Vilao [X]': { nome: 'Dr. Vilao [X]', iniciativa: 20, posicao: { x: 5, y: 5, z: 0 } } } });
        montar(state);
        act(() => { probe.iniciarCombate(); });
        const chaves = Object.keys(cenarioSalvo().combates.default.agiram);
        expect(chaves).toHaveLength(1);
        expect(chaves[0]).not.toMatch(/[.#$\[\]/]/);
        expect(aindaNaoAgiu(cenarioSalvo(), 'default', 'Dr. Vilao [X]')).toBe(false);
    });
});
