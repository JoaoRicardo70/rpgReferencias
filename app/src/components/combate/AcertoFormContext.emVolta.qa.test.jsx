import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AcertoFormProvider, useAcertoForm } from './AcertoFormContext';
import useStore from '../../stores/useStore';
import { salvarCenarioCompleto } from '../../services/firebase-sync';
import { elementoDaZona } from '../../core/elementosEmVolta';

// QA - a Zona criada pelo Acerto grava o campo `elemento`.
vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../core/engine', () => ({ calcularAcerto: vi.fn(() => ({ acertoTotal: 15, rolagem: '1d20' })), calcularCA: vi.fn(() => 10) }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn() }));

let probe;
function Harness() { probe = useAcertoForm(); return null; }

function montar(magia) {
    const minhaFicha = { inventario: [], poderes: [], posicao: { x: 0, y: 0, z: 0, cenaId: 'c1' }, ataquesElementais: [{ id: 'm', equipado: true, areaQuad: 2, duracaoZona: 3, alcanceQuad: 10, ...magia }] };
    const state = { minhaFicha, meuNome: 'Heroi', personagens: {}, setAbaAtiva: vi.fn(), updateFicha: vi.fn((cb) => cb(minhaFicha)), alvoSelecionado: null, isMestre: false, cenario: { ativa: 'c1', lista: { c1: { escala: 1.5 } } } };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AcertoFormProvider><Harness /></AcertoFormProvider>);
    act(() => { probe.setOrigemArea('self'); });
    act(() => { probe.rolarAcerto(); });
    return salvarCenarioCompleto.mock.calls[0]?.[0]?.zonas?.[0];
}

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('AcertoFormContext: Zona com elemento', () => {
    it('grava o elemento da magia', () => {
        const z = montar({ elemento: 'fogo' });
        expect(z).toMatchObject({ elemento: 'fogo', nome: 'Zona de Heroi (fogo)', raio: 2, cenaId: 'c1' });
        expect(elementoDaZona(z)).toBe('fogo');
    });
    it('magia sem elemento grava Neutro', () => {
        expect(montar({}).elemento).toBe('Neutro');
    });
});
