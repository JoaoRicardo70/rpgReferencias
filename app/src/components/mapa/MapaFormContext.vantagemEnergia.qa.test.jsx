import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import * as firebaseSync from '../../services/firebase-sync';

// QA - o Escudo de Energia acaba no começo do turno.
vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('')), salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
}));

const energia = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const escudo = () => ({ energia: 'chakra', ts: Date.now() });
const ficha = (o = {}) => ({
    iniciativa: 10, posicao: { x: 0, y: 0, z: 0 },
    acoes: { padrao: { max: 1, atual: 0 }, bonus: { max: 1, atual: 0 }, reacao: { max: 1, atual: 0 } },
    vida: energia(1), mana: energia(100000), aura: energia(100000), chakra: energia(100000), corpo: energia(100000),
    poderes: [], inventario: [], passivas: [], combate: { fadigaTurnos: 0, fadigaPorTurno: 0 }, ...o,
});
let probe;
function Harness() { probe = useMapaForm(); return null; }
function montar(minha, outros = {}) {
    const state = {
        minhaFicha: minha, meuNome: 'Heroi', updateFicha: vi.fn((cb) => cb(minha)), feedCombate: [], isMestre: false, mesaCriador: '', alvoSelecionado: null, abaAtiva: 'mapa',
        cenario: { ativa: 'default', combates: { default: { ativo: true, rodada: 1 } }, lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
        personagens: { Filler: { nome: 'Filler', iniciativa: 20, posicao: { x: 5, y: 5, z: 0 } }, ...outros },
    };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(state) : state));
    useStore.getState = () => state;
    render(<MapaFormProvider><Harness /></MapaFormProvider>);
    act(() => { probe.avancarTurno(); });
}
const camposDe = (nome) => firebaseSync.salvarCamposPersonagem.mock.calls.find(([n]) => n === nome)?.[1];

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(Math, 'random').mockReturnValue(0); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Escudo de Energia no começo do turno', () => {
    it('minha ficha: some', () => {
        const f = ficha({ combate: { escudoEnergia: escudo() } });
        montar(f);
        expect(f.combate.escudoEnergia).toBeNull();
    });
    it('outro jogador: grava combate/escudoEnergia = null', () => {
        const amigo = ficha({ iniciativa: 15, combate: { escudoEnergia: escudo() } });
        montar(ficha(), { Aliado: amigo });
        expect(camposDe('Aliado')).toHaveProperty(['combate/escudoEnergia'], null);
    });
    it('outro jogador sem Escudo: não grava o campo', () => {
        montar(ficha(), { Aliado: ficha({ iniciativa: 15 }) });
        expect(camposDe('Aliado')).toBeTruthy();
        expect('combate/escudoEnergia' in camposDe('Aliado')).toBe(false);
    });
    it('o Escudo de quem NÃO começa o turno continua', () => {
        const eu = ficha({ combate: { escudoEnergia: escudo() } });
        montar(eu, { Aliado: ficha({ iniciativa: 15 }) });
        expect(eu.combate.escudoEnergia).not.toBeNull();
    });
});
