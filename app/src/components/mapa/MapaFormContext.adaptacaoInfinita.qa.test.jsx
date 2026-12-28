import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm, aplicarInicioDeTurno } from './MapaFormContext';
import useStore from '../../stores/useStore';
import * as firebaseSync from '../../services/firebase-sync';

// QA — Adaptação Infinita no início do turno (aplicarInicioDeTurno e avancarTurno de outro jogador).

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

const regras = (...ids) => Object.fromEntries(ids.map(id => [id, true]));
const ficha = (overrides = {}, combate = {}) => ({
    iniciativa: 0,
    posicao: { x: 0, y: 0, z: 0 },
    acoes: { padrao: { max: 1, atual: 0 }, bonus: { max: 1, atual: 0 }, reacao: { max: 1, atual: 0 } },
    vida: { base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mAbsoluto: 1.0, mUnico: '1.0', atual: 100000000, regeneracao: 0 },
    poderes: [], inventario: [], passivas: [], condicoes: [],
    combate: { fadigaTurnos: 0, fadigaPorTurno: 5, ...combate },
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

beforeEach(() => { vi.clearAllMocks(); mockUseStore(baseState()); });
afterEach(() => { cleanup(); });

describe('aplicarInicioDeTurno: Adaptação Infinita', () => {
    it('sem regras: nada de adaptacaoInfinita nem caminho', () => {
        const f = ficha();
        const r = aplicarInicioDeTurno(f, 'Heroi');
        expect(f.combate.adaptacaoInfinita).toBeUndefined();
        expect(r.gatilhos.caminhos).not.toContain('combate/adaptacaoInfinita');
    });
    it('acerto: +1 turno por início de turno e o caminho entra em gatilhos', () => {
        const f = ficha({}, { adaptacaoRegras: regras('acerto') });
        const r = aplicarInicioDeTurno(f, 'Heroi');
        expect(f.combate.adaptacaoInfinita.turnos).toBe(1);
        expect(r.gatilhos.caminhos).toContain('combate/adaptacaoInfinita');
        aplicarInicioDeTurno(f, 'Heroi');
        expect(f.combate.adaptacaoInfinita.turnos).toBe(2);
    });
    it('ca: atingido sobe com golpes desde o turno anterior', () => {
        const f = ficha({}, { adaptacaoRegras: regras('ca'), adaptacaoTipos: { marco: 'k', total: 1 } });
        aplicarInicioDeTurno(f, 'Heroi');
        expect(f.combate.adaptacaoInfinita).toMatchObject({ atingido: 1, vistos: 1 });
    });
    it('continuo: dano do estado ainda acontece no 2º turno, depois o estado sai; texto e caminho condicoes', () => {
        const f = ficha({ condicoes: [{ id: 'queimado', stacks: 1 }] }, { adaptacaoRegras: regras('continuo') });
        const r1 = aplicarInicioDeTurno(f, 'Heroi');
        expect(r1.estados).toBeTruthy();
        expect(f.condicoes.some(c => c.id === 'queimado')).toBe(true);
        {
            expect(f.combate.adaptacaoInfinita.dot).toEqual({ queimado: 1 });
            const vidaAntes = f.vida.atual;
            const r2 = aplicarInicioDeTurno(f, 'Heroi');
            expect(r2.estados).toBeTruthy();
            expect(f.vida.atual).toBeLessThan(vidaAntes);
            expect(f.condicoes.some(c => c.id === 'queimado')).toBe(false);
            expect(f.combate.adaptacaoInfinita.imuneDot).toEqual({ queimado: true });
            expect(r2.gatilhos.caminhos).toEqual(expect.arrayContaining(['combate/adaptacaoInfinita', 'condicoes']));
            expect(r2.gatilhos.textos.some(t => t.includes('Adaptação Infinita') && t.includes('Queimado'))).toBe(true);
        }
    });
    it('caminhos não se repetem em gatilhos', () => {
        const f = ficha({ condicoes: [{ id: 'queimado', stacks: 5 }] }, { adaptacaoRegras: regras('acerto', 'ca', 'continuo') });
        aplicarInicioDeTurno(f, 'Heroi');
        const r = aplicarInicioDeTurno(f, 'Heroi');
        expect(new Set(r.gatilhos.caminhos).size).toBe(r.gatilhos.caminhos.length);
    });
});

describe('avancarTurno: outro jogador com Adaptação Infinita', () => {
    it('grava combate/adaptacaoInfinita do outro e não muta o espelho', () => {
        const vilao = ficha({ iniciativa: 10, posicao: { x: 2, y: 2, z: 0 } }, { adaptacaoRegras: regras('acerto'), adaptacaoInfinita: { turnos: 2 } });
        const state = baseState({ personagens: { Vilao: vilao } });
        montar(state);
        act(() => { probe.avancarTurno(); });
        const chamada = firebaseSync.salvarCamposPersonagem.mock.calls.find(([n]) => n === 'Vilao');
        expect(chamada).toBeTruthy();
        expect(chamada[1]['combate/adaptacaoInfinita']).toMatchObject({ turnos: 3 });
        expect(state.personagens.Vilao.combate.adaptacaoInfinita.turnos).toBe(2);
    });
    it('dano contínuo que vence: grava condicoes sem o estado e anuncia no Feed', () => {
        const vilao = ficha({ iniciativa: 10, posicao: { x: 2, y: 2, z: 0 }, condicoes: [{ id: 'queimado', stacks: 5 }] }, { adaptacaoRegras: regras('continuo'), adaptacaoInfinita: { dot: { queimado: 1 } } });
        const state = baseState({ personagens: { Vilao: vilao } });
        montar(state);
        act(() => { probe.avancarTurno(); });
        const chamada = firebaseSync.salvarCamposPersonagem.mock.calls.find(([n]) => n === 'Vilao');
        expect(chamada).toBeTruthy();
        expect(chamada[1]['combate/adaptacaoInfinita']).toMatchObject({ imuneDot: { queimado: true } });
        const condicoes = chamada[1].condicoes;
        expect(condicoes === null || (Array.isArray(condicoes) && !condicoes.some(c => c.id === 'queimado'))).toBe(true);
        const textos = firebaseSync.enviarParaFeed.mock.calls.map(([m]) => m.texto);
        expect(textos.some(t => t.includes('Vilao') && t.includes('Adaptação Infinita'))).toBe(true);
    });
});
