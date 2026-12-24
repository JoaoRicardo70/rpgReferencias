import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider, useDefesaForm } from './DefesaFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn() }));
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularCA: vi.fn(() => 10) }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({ ...(await importOriginal()), getPoderParaDisputa: vi.fn(() => null) }));

const VIDA = 200000000;
const fichaReal = () => ({
    vida: { base: VIDA, atual: VIDA, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' },
    mana: { base: 0 }, aura: { base: 0 }, chakra: { base: 0 }, corpo: { base: 0 }, forca: { base: 0 }, destreza: { base: 0 }, inteligencia: { base: 0 }, sabedoria: { base: 0 },
    energiaEsp: { base: 0 }, carisma: { base: 0 }, stamina: { base: 0 }, constituicao: { base: 0 },
    ascensaoBase: 1, divisores: { vida: 0.0001 }, bio: {}, estetica: {}, labels: {}, statusPool: 0, afinidades: {}, inventario: [], poderes: [], combate: {},
});
let probe; let ficha;
function Harness() { probe = useDefesaForm(); return null; }
function montar(item) {
    ficha = fichaReal();
    const feed = [
        { tipo: 'acerto', nome: 'Vilao', ts: 5, alvosArea: [{ nome: 'Heroi', acertou: true, ...item }] },
        { tipo: 'dano', nome: 'Vilao', ts: 6, golpeAcertoTs: 5, estadosGolpe: [{ id: 'queimado', stacks: 4 }] },
    ];
    const state = { minhaFicha: ficha, meuNome: 'Heroi', personagens: {}, feedCombate: feed, divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(ficha)), setAbaAtiva: vi.fn(), cenario: { ativa: 'c', zonas: [] } };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<DefesaFormProvider><Harness /></DefesaFormProvider>);
}
function receber() {
    const antes = ficha.vida.atual;
    act(() => { probe.setDanoDeDado(false); });
    act(() => { probe.setDanoRecebidoInc('1000'); });
    act(() => { probe.sofrerDanoBruto(); });
    return antes - ficha.vida.atual;
}
const texto = () => (enviarParaFeed.mock.calls.map(c => c[0]).find(f => String(f.texto || '').includes('Recebeu')) || {}).texto || '';
const stacks = () => ((ficha.condicoes || []).find(c => c.id === 'queimado') || {}).stacks;
const cheio = () => { montar({}); const v = receber(); const s = stacks(); cleanup(); vi.clearAllMocks(); return { v, s }; };

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('DefesaFormContext - golpe que bloqueei', () => {
    it.each([['reduzidos', 2], ['nenhum', undefined], ['inteiros', 4]])('%s: metade do dano, estados conforme, texto de Bloqueio', (bloqueado, esperado) => {
        const c = cheio();
        expect(c.v).toBeGreaterThan(0); expect(c.s).toBe(4);
        montar({ bloqueado, evasao: 50 });
        expect(receber()).toBe(Math.floor(c.v / 2));
        expect(stacks()).toBe(esperado);
        expect(texto()).toContain('Bloqueio: Heroi segurou 50% do golpe');
        expect(texto()).not.toContain('Evasão');
    });
    it('sem bloqueado, evasao 50 segue como Evasao', () => {
        montar({ evasao: 50 }); receber();
        expect(texto()).toContain('Evasão: Heroi');
        expect(texto()).not.toContain('Bloqueio:');
        expect(stacks()).toBe(4);
    });
});
