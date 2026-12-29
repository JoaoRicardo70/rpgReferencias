import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider, useDefesaForm, ATACANTE_NENHUM } from './DefesaFormContext';
import { DefesaSofrerDanoBox } from './DefesaSubComponents';
import useStore from '../../stores/useStore';

// QA - Defesa > Receber Dano em Modo Logia.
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
    afinidades: {}, inventario: [], poderes: [], combate: {}, logiaAtiva: 'fogo', ...extra,
});
const golpe = (extra = {}) => ({ tipo: 'dano', nome: 'Vilao', ts: 100, dano: 1000, elemento: 'fisico', tipoAtaque: 'Físico', energiasUsadas: [], ...extra });

function montar({ f = ficha(), feed = [golpe()], logias = { Heroi: ['fogo'] } } = {}) {
    state = { minhaFicha: f, meuNome: 'Heroi', personagens: {}, feedCombate: feed, divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(f)), setAbaAtiva: vi.fn(), cenario: { zonas: [], logias } };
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

describe('Defesa pelo Feed x Logia', () => {
    it('físico sem energia: 0', () => expect(caso()).toBe(0));
    it('Firebase remove lista vazia (energiasUsadas ausente): 0', () => expect(caso({ feed: [golpe({ energiasUsadas: undefined })] })).toBe(0));
    it('com energia visível ou escondida: dano', () => {
        expect(caso({ feed: [golpe({ energiasUsadas: ['mana'] })] })).toBe(1000);
        cleanup();
        expect(caso({ feed: [golpe({ energiasEscondidas: ['aura'] })] })).toBe(1000);
    });
    it('tipo mágico e elemento passam (Água +50%, Vento -50%)', () => {
        expect(caso({ feed: [golpe({ tiposDano: ['magico'] })] })).toBe(1000);
        cleanup();
        expect(caso({ feed: [golpe({ elemento: 'agua' })] })).toBe(1500);
        cleanup();
        expect(caso({ feed: [golpe({ elemento: 'vento' })] })).toBe(500);
    });
    it('nem Lacerante, nem Verdadeiro, nem só a energia Corpo acertam', () => {
        expect(caso({ feed: [golpe({ tiposDano: ['lacerante'] })] })).toBe(0);
        cleanup();
        expect(caso({ feed: [golpe({ energiasUsadas: ['corpo'] })] })).toBe(0);
        cleanup();
        expect(caso({ feed: [golpe({ energiasUsadas: ['corpo', 'aura'] })] })).toBe(1000);
        cleanup();
        const f = montar();
        act(() => { probe.setDanoVerdadeiro(true); });
        receber();
        expect(perdeu(f)).toBe(0);
    });
    it('energia desconhecida (sem golpe, golpe antigo, sem atacante): dano', () => {
        expect(caso({ feed: [] })).toBe(1000);
        cleanup();
        expect(caso({ feed: [golpe({ tipoAtaque: undefined, energiasUsadas: undefined })] })).toBe(1000);
        cleanup();
        const f = montar();
        act(() => { probe.setAtacanteInc(ATACANTE_NENHUM); });
        receber();
        expect(perdeu(f)).toBe(1000);
    });
    it('sem liberação ou desligado: nada muda', () => {
        expect(caso({ logias: {} })).toBe(1000);
        cleanup();
        expect(caso({ f: ficha({ logiaAtiva: null }) })).toBe(1000);
    });
    it('energias do Feed como objeto (malformado) não quebram', () => {
        expect(() => caso({ feed: [golpe({ energiasUsadas: { 0: 'mana' } })] })).not.toThrow();
    });
    it('dano digitado depois de o golpe físico já ter sido recebido é de energia desconhecida: causa dano', () => {
        const f = montar();
        receber();
        expect(perdeu(f)).toBe(0);
        receber();
        expect(perdeu(f)).toBe(1000);
    });
});

describe('Defesa x Logia: o golpe que atravessou fica para trás', () => {
    it('os estados dele não entram com o próximo dano (queda)', () => {
        const f = montar({ feed: [golpe({ estadosGolpe: [{ id: 'envenenado', stacks: 1, chance: 100, quando: 'sempre' }] })] });
        receber();
        expect(perdeu(f)).toBe(0);
        expect(f.condicoes || []).toEqual([]);
        receber();
        expect(perdeu(f)).toBe(1000);
        expect(f.condicoes || []).toEqual([]);
    });
});
