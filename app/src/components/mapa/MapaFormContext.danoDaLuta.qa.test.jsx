import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), uploadImagem: vi.fn(),
    salvarCenarioCompleto: vi.fn(() => Promise.resolve()), zerarIniciativaGlobal: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
    salvarCamposPersonagem: vi.fn(),
}));

let probe;
function Harness() { probe = useMapaForm(); return null; }
beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('sairDoCombate', () => {
    it.each([[{ danoDaLuta: 5000, fadigaExtra: 3 }, { fadigaExtra: 3 }], [{ fadigaExtra: 3 }, { fadigaExtra: 3 }]])('zera iniciativa e o dano da luta (%o)', (antes, depois) => {
        const eu = { iniciativa: 12, posicao: { x: 0, y: 0 }, poderes: [], inventario: [], passivas: [], combate: { ...antes }, acoes: {} };
        const state = { minhaFicha: eu, meuNome: 'Heroi', personagens: {}, updateFicha: vi.fn(cb => cb(eu)), feedCombate: [], isMestre: false, alvoSelecionado: null, abaAtiva: 'mapa', cenario: { ativa: 'c', lista: { c: { nome: 'C', escala: 1.5 } }, turnoAtualIndex: 0, zonas: [] } };
        useStore.mockImplementation(sel => (typeof sel === 'function' ? sel(state) : state));
        useStore.getState = () => state;
        render(<MapaFormProvider><Harness /></MapaFormProvider>);
        act(() => { probe.sairDoCombate(); });
        expect(eu.iniciativa).toBe(0);
        expect(eu.combate).toEqual(depois);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
    });
});
