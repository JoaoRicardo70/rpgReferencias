import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider, useDefesaForm, ATACANTE_NENHUM } from './DefesaFormContext';
import { DefesaSofrerDanoBox } from './DefesaSubComponents';
import useStore from '../../stores/useStore';

// QA - Defesa > Receber Dano com defesa elemental.
vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn() }));
vi.mock('../../services/danoAlvo', async (o) => ({ ...(await o()), gravarVidaDoAlvo: vi.fn(() => ({ textos: [] })) }));
vi.mock('../../core/engine', async (o) => ({ ...(await o()), calcularCA: vi.fn(() => 10) }));
vi.mock('../../core/disputaPoder', async (o) => ({ ...(await o()), getPoderParaDisputa: vi.fn(() => null) }));

const FATOR = 1000; const VIDA = 200000000;
let probe; let state;
function Harness() { probe = useDefesaForm(); return null; }
const ficha = (extra = {}) => ({
    vida: { base: VIDA, atual: VIDA, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' },
    mana: { base: 0 }, aura: { base: 0 }, chakra: { base: 0 }, corpo: { base: 0 },
    forca: { base: 0 }, destreza: { base: 0 }, inteligencia: { base: 0 }, sabedoria: { base: 0 },
    energiaEsp: { base: 0 }, carisma: { base: 0 }, stamina: { base: 0 }, constituicao: { base: 0 },
    ascensaoBase: 1, divisores: { vida: 0.0001 }, bio: {}, estetica: {}, labels: {}, statusPool: 0,
    afinidades: {}, inventario: [], poderes: [], combate: {}, ...extra,
});
const golpe = (extra = {}) => ({ tipo: 'dano', nome: 'Vilao', ts: 100, dano: 1000, elemento: 'fisico', tipoAtaque: 'Físico', energiasUsadas: [], ...extra });

function montar({ f = ficha(), feed = [golpe()], cenario = {} } = {}) {
    state = { minhaFicha: f, meuNome: 'Heroi', personagens: {}, feedCombate: feed, divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(f)), setAbaAtiva: vi.fn(), cenario: { zonas: [], ...cenario } };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<DefesaFormProvider><Harness /><DefesaSofrerDanoBox /></DefesaFormProvider>);
    return f;
}
function receber() {
    act(() => { probe.setDanoDeDado(false); probe.setDanoRecebidoInc('1000'); });
    act(() => { probe.sofrerDanoBruto(); });
}
const perdeu = (f) => (VIDA - f.vida.atual) / FATOR;
const caso = (opts) => { const f = montar(opts); receber(); return perdeu(f); };

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

const acerto = (extra = { defesaElemental: 'agua' }) => ({ tipo: 'acerto', nome: 'Vilao', ts: 50, alvosArea: [{ nome: 'Heroi', acertou: true, ...extra }] });
const feedFogo = (a = acerto()) => [a, golpe({ elemento: 'fogo', golpeAcertoTs: 50 })];
const perdas = (f) => { const antes = perdeu(f); return () => perdeu(f) - antes; };

describe('Defesa pela aba Defesa', () => {
    it('golpe de Fogo com defesa de Água = metade', () => expect(caso({ feed: feedFogo() })).toBe(500));
    it('sem defesa = inteiro', () => expect(caso({ feed: feedFogo(acerto({})) })).toBe(1000));
    it('o dano seguinte, mesmo digitado como Fogo, não usa mais a defesa', () => {
        const f = montar({ feed: feedFogo() });
        receber();
        expect(perdeu(f)).toBe(500);
        const desde = perdas(f);
        act(() => { probe.setElementoInc('fogo'); });
        receber();
        expect(desde()).toBe(1000);
    });
    it('atacante "nenhum" não usa a defesa', () => {
        const f = montar({ feed: feedFogo() });
        act(() => { probe.setAtacanteInc(ATACANTE_NENHUM); probe.setElementoInc('fogo'); });
        receber();
        expect(perdeu(f)).toBe(1000);
    });
    it('Acerto de outro golpe não empresta a defesa', () => expect(caso({ feed: [acerto(), golpe({ elemento: 'fogo', golpeAcertoTs: 77 })] })).toBe(1000));
    it('Dano Verdadeiro ignora', () => {
        const f = montar({ feed: feedFogo() });
        act(() => { probe.setDanoVerdadeiro(true); });
        receber();
        expect(perdeu(f)).toBe(1000);
    });
});
