import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoderesFormProvider, usePoderesForm } from './PoderesFormContext';
import { MapaTecnicasRapidas } from '../mapa/MapaCombate';
import useStore from '../../stores/useStore';
import * as firebaseSync from '../../services/firebase-sync';
import { FATOR_EXIBICAO_VITAIS, descansarCompleto } from '../../core/vitals';
import { aplicarCustosPorTurno } from '../../core/custoPorTurno';

// QA (endurecimento) - recarga/ao desligar no togglePoder, alternarTecnica do Mapa, descanso e editor com valores estranhos.
vi.mock('../../stores/useStore');
vi.mock('../../core/engine', () => ({ calcularDano: vi.fn(() => ({ dano: 10 })) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    enviarParaFeed: vi.fn(),
    salvarCenarioCompleto: vi.fn(),
}));

const F = FATOR_EXIBICAO_VITAIS;
let mockState; let probe;
function Harness() { probe = usePoderesForm(); return null; }
const vital = (atual) => ({ base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mAbsoluto: 1.0, mUnico: '1.0', atual });
const poder = (extra = {}) => ({ id: 1, nome: 'Escudo', categoria: 'habilidade', ativa: false, efeitos: [], efeitosPassivos: [], ...extra });

function montarStore({ poderes = [], vida, extra = {}, filho } = {}) {
    mockState = {
        minhaFicha: { poderes, vida: vital(vida ?? 100 * F), mana: vital(100 * F), aura: vital(100 * F), chakra: vital(100 * F), corpo: vital(100 * F), combate: {}, ...extra },
        meuNome: 'Heroi', isMestre: false,
        updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)),
        efeitosTemp: [], setEfeitosTemp: vi.fn(), efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(),
        poderEditandoId: null, setPoderEditandoId: vi.fn((id) => { mockState.poderEditandoId = id; }),
        pastasFechadasMapaTecnicas: {}, setPastasFechadasMapaTecnicas: vi.fn(), personagens: {}, feedCombate: [], alvoSelecionado: null, abaAtiva: 'mapa', setAbaAtiva: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    useStore.getState = () => mockState;
    return render(<PoderesFormProvider><Harness />{filho}</PoderesFormProvider>);
}
const p0 = () => mockState.minhaFicha.poderes[0];

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('togglePoder - recarga em dado "1d4+1"', () => {
    it('ligar sorteia, desligar mantem, religar barrado, config intacta', () => {
        const rng = vi.spyOn(Math, 'random').mockReturnValue(0.999999);
        montarStore({ poderes: [poder({ recargaTurnos: '1d4+1' })] });
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(true);
        expect(p0().recargaRestante).toBe(5);
        rng.mockReturnValue(0);
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(false);
        expect(p0().recargaRestante).toBe(5);
        act(() => { probe.togglePoder(1); });
        expect(p0().ativa).toBe(false);
        expect(window.alert).toHaveBeenCalledWith('Escudo em recarga: faltam 5 turnos');
        expect(p0().recargaTurnos).toBe('1d4+1');
    });
    it('cada novo uso sorteia de novo', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        montarStore({ poderes: [poder({ recargaTurnos: '1d4+1' })] });
        act(() => { probe.togglePoder(1); });
        expect(p0().recargaRestante).toBe(2);
    });
});
