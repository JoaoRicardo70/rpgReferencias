import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm, aplicarInicioDeTurno } from './MapaFormContext';
import { camposDeGatilhosAlterados } from '../../core/gatilhosAplicar';
import useStore from '../../stores/useStore';
import * as firebaseSync from '../../services/firebase-sync';

// QA — Stacks por Turno no início do turno (aplicarInicioDeTurno / avancarTurno de outro jogador) e camposDeGatilhosAlterados.

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
    salvarCamposPersonagem: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    salvarCenarioCompleto: vi.fn(),
    zerarIniciativaGlobal: vi.fn(),
}));

let storeState;
function mockUseStore(state) {
    storeState = state;
    useStore.mockImplementation((selector) => (typeof selector === 'function' ? selector(storeState) : storeState));
    useStore.getState = () => storeState;
}

const marc = (extra = {}) => ({ id: 'm1', nome: 'Fúria', alvo: 'acerto', bonus: 2, stacks: 1, aprovado: true, porTurno: true, ...extra });
const ficha = (overrides = {}) => ({
    iniciativa: 0,
    posicao: { x: 0, y: 0, z: 0 },
    acoes: { padrao: { max: 1, atual: 0 }, bonus: { max: 1, atual: 0 }, reacao: { max: 1, atual: 0 } },
    vida: { base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mAbsoluto: 1.0, mUnico: '1.0', atual: 1, regeneracao: 0 },
    poderes: [], inventario: [], passivas: [],
    combate: { fadigaTurnos: 0, fadigaPorTurno: 5 },
    ...overrides,
});

function baseState(overrides = {}) {
    const minhaFicha = ficha({ iniciativa: 20 });
    return {
        minhaFicha, meuNome: 'Heroi', personagens: {},
        updateFicha: vi.fn((cb) => cb(minhaFicha)),
        feedCombate: [], isMestre: false, mesaCriador: '', alvoSelecionado: null, abaAtiva: 'mapa',
        cenario: { ativa: 'default', combates: { default: { ativo: true, rodada: 1 } }, lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
        ...overrides,
    };
}

let probe;
function Harness() { probe = useMapaForm(); return null; }
function montar(state) { mockUseStore(state); return render(<MapaFormProvider><Harness /></MapaFormProvider>); }

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); });

describe('aplicarInicioDeTurno: Stacks por Turno', () => {
    it('aprovado ganha +1 e o texto entra em gatilhos.textos', () => {
        const f = ficha({ marcadores: [marc({ stacks: 2 })] });
        const r = aplicarInicioDeTurno(f, 'Heroi');
        expect(f.marcadores[0].stacks).toBe(3);
        expect(r.gatilhos.textos).toContain('⚔️ Stacks +1: Fúria 3');
    });
    it('com Acumulativo (Infinity) ganha 1 + 2', () => {
        const f = ficha({ hierarquia: { infinity: true, infinityVertente: 'Acumulativo' }, marcadores: [marc({ stacks: 0 })] });
        const r = aplicarInicioDeTurno(f, 'Heroi');
        expect(f.marcadores[0].stacks).toBe(3);
        expect(r.gatilhos.textos.some(t => t.startsWith('⚔️ Stacks +3'))).toBe(true);
    });
    it('pendente e parado não ganham e não geram texto', () => {
        const f = ficha({ marcadores: [marc({ aprovado: false }), marc({ id: 'm2', porTurno: false })] });
        const r = aplicarInicioDeTurno(f, 'Heroi');
        expect(f.marcadores.map(m => m.stacks)).toEqual([1, 1]);
        expect(r.gatilhos.textos.some(t => t.includes('Stacks'))).toBe(false);
    });
    it('sem marcadores não quebra', () => {
        const f = ficha();
        expect(() => aplicarInicioDeTurno(f, 'Heroi')).not.toThrow();
        expect(f.marcadores).toBeUndefined();
    });
});

describe('camposDeGatilhosAlterados: marcadores', () => {
    it('inclui "marcadores" quando mudam', () => {
        const antes = { marcadores: [marc({ stacks: 1 })] };
        const depois = { marcadores: [marc({ stacks: 2 })] };
        expect(camposDeGatilhosAlterados(antes, depois)).toEqual({ marcadores: depois.marcadores });
    });
    it('não inclui quando iguais', () => {
        const a = { marcadores: [marc()] };
        expect(camposDeGatilhosAlterados(a, JSON.parse(JSON.stringify(a)))).not.toHaveProperty('marcadores');
    });
    it('removidos viram null', () => {
        expect(camposDeGatilhosAlterados({ marcadores: [marc()] }, {})).toEqual({ marcadores: null });
    });
});

describe('avancarTurno: outro jogador com Stacks', () => {
    it('grava marcadores com o ganho e anuncia no Feed, sem mutar o espelho', () => {
        const state = baseState({ personagens: { Vilao: ficha({ iniciativa: 10, posicao: { x: 2, y: 2, z: 0 }, marcadores: [marc({ stacks: 4 })] }) } });
        montar(state);
        act(() => { probe.avancarTurno(); });
        const chamada = firebaseSync.salvarCamposPersonagem.mock.calls.find(([n]) => n === 'Vilao');
        expect(chamada).toBeTruthy();
        expect(chamada[1].marcadores[0].stacks).toBe(5);
        expect(state.personagens.Vilao.marcadores[0].stacks).toBe(4);
        const textos = firebaseSync.enviarParaFeed.mock.calls.map(([m]) => m.texto);
        expect(textos.some(t => t.includes('Vilao') && t.includes('⚔️ Stacks +1: Fúria 5'))).toBe(true);
    });
});
