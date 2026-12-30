import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider, useDefesaForm } from './DefesaFormContext';
import useStore from '../../stores/useStore';

// QA - a Defesa de quem le o golpe pelo Feed respeita `limitePoder`.
vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn() }));
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularCA: vi.fn(() => 10) }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({
    ...(await importOriginal()), getPoderParaDisputa: vi.fn((f) => (f && f.__poder !== undefined ? f.__poder : null)),
}));

let probe; let minha;
function Harness() { probe = useDefesaForm(); return null; }
const VIDA = 1e9;
function montar(meuPoder, golpe, personagens = {}) {
    minha = { __poder: meuPoder, vida: { atual: VIDA }, afinidades: {}, inventario: [], poderes: [] };
    const state = { minhaFicha: minha, meuNome: 'Eu', personagens, feedCombate: [golpe], divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(minha)), setAbaAtiva: vi.fn() };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<DefesaFormProvider><Harness /></DefesaFormProvider>);
}
function perda() {
    act(() => { probe.setDanoRecebidoInc('1000'); });
    act(() => { probe.sofrerDanoBruto(); });
    return (VIDA - minha.vida.atual) / 1000;
}
const golpe = (extra = {}) => ({ tipo: 'dano', ts: 5, nome: 'Vilao', dano: 1000, poderAtacante: 10000, limitePoder: { fator: 10, limite: 1.5 }, ...extra });

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('Defesa lendo o Feed de um golpe com bonus de Classe', () => {
    it.each([[1000, 1500], [3000, 1500], [10000, 1000], [20000, 0]])('meu Poder %i: sofro %i', (meu, esperado) => {
        montar(meu, golpe());
        expect(perda()).toBe(esperado);
    });
    it('golpe antigo sem limitePoder continua como antes (10x)', () => {
        const g = golpe(); delete g.limitePoder;
        montar(1000, g);
        expect(probe.disputaDefesa.disputa.fator).toBe(10);
        expect(perda()).toBe(10000);
    });
    it('sem Poder gravado no golpe usa o Poder de agora do atacante e ignora o limite', () => {
        const g = golpe(); delete g.poderAtacante;
        montar(1000, g, { Vilao: { __poder: 2000 } });
        expect(probe.disputaDefesa.disputa.fator).toBe(2);
    });
});
