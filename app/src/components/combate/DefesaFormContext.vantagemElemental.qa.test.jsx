import React from 'react';
import { render, screen, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider, useDefesaForm, ATACANTE_NENHUM } from './DefesaFormContext';
import { DefesaSofrerDanoBox } from './DefesaSubComponents';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

// QA - Defesa > Receber Dano: elemento pelo Feed e vantagem elemental.

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn() }));
vi.mock('../../services/danoAlvo', async (importOriginal) => ({ ...(await importOriginal()), gravarVidaDoAlvo: vi.fn(() => ({ textos: [] })) }));
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularCA: vi.fn(() => 10) }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({ ...(await importOriginal()), getPoderParaDisputa: vi.fn(() => null) }));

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
const golpe = (extra = {}) => ({ tipo: 'dano', nome: 'Vilao', ts: 100, dano: 1000, elemento: 'fogo', ...extra });
const manto = (elemento) => ({ id: 'p', nome: 'Manto', ativa: true, vertente: 'Elemental', elemento });
const cena = (marcas = [], extra = {}) => ({ zonas: [], vantagensElementais: { marcas, ...extra } });

function montar({ f = ficha(), feed = [golpe()], cenario = cena(), personagens = {} } = {}) {
    state = { minhaFicha: f, meuNome: 'Heroi', personagens, feedCombate: feed, divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(f)), setAbaAtiva: vi.fn(), cenario };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    const ui = () => <DefesaFormProvider><Harness /><DefesaSofrerDanoBox /></DefesaFormProvider>;
    const r = render(ui());
    return { f, atualizar: () => r.rerender(ui()) };
}
function receber() {
    act(() => { probe.setDanoDeDado(false); probe.setDanoRecebidoInc('1000'); });
    act(() => { probe.sofrerDanoBruto(); });
}
const ultimo = () => enviarParaFeed.mock.calls.at(-1)[0];
const perdeu = (f) => (VIDA - f.vida.atual) / FATOR;

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('Defesa - elemento automático', () => {
    it('vem do último golpe do Feed', () => {
        montar({ feed: [golpe({ ts: 1, elemento: 'agua' }), golpe({ elemento: 'fogo verdadeiro' })] });
        expect(probe.elementoInc).toBe('fogo verdadeiro');
    });
    it('sem golpe, sem elemento no golpe ou "Sem Disputa": físico', () => {
        montar({ feed: [] });
        expect(probe.elementoInc).toBe('fisico');
        cleanup();
        montar({ feed: [golpe({ elemento: undefined })] });
        expect(probe.elementoInc).toBe('fisico');
        cleanup();
        montar();
        act(() => { probe.setAtacanteInc(ATACANTE_NENHUM); });
        expect(probe.elementoInc).toBe('fisico');
    });
    it('só vale o golpe do atacante escolhido', () => {
        montar({ personagens: { Goblin: ficha() } });
        act(() => { probe.setAtacanteInc('p:Goblin'); });
        expect(probe.elementoInc).toBe('fisico');
        act(() => { probe.setAtacanteInc('p:Vilao'); });
        expect(probe.elementoInc).toBe('fogo');
    });
    it('escolha manual prevalece sobre golpe novo e volta ao automático depois de receber; o golpe já recebido não empresta o elemento', () => {
        const m = montar();
        act(() => { probe.setElementoInc('raio'); });
        state.feedCombate = [golpe({ ts: 200, elemento: 'gelo' })];
        m.atualizar();
        expect(probe.elementoInc).toBe('raio');
        receber();
        expect(probe.elementoInc).toBe('fisico');
        state.feedCombate = [golpe({ ts: 300, elemento: 'gelo' })];
        m.atualizar();
        expect(probe.elementoInc).toBe('gelo');
    });
});

describe('Defesa - vantagem contra o que está em mim', () => {
    it('Fogo contra meu Vento: +50%, aplicado uma vez', () => {
        const { f } = montar({ f: ficha({ poderes: [manto('Vento')] }) });
        receber();
        expect(perdeu(f)).toBe(1500);
        expect(ultimo().texto).toContain('Vantagem: Fogo contra Vento');
        expect(ultimo().texto.match(/Vantagem: Fogo/g)).toHaveLength(1);
    });
    it('marca do Mestre em volta: -25%', () => {
        const { f } = montar({ cenario: cena([{ id: 'm', nome: 'Heroi', elemento: 'agua', onde: 'volta' }]) });
        receber();
        expect(perdeu(f)).toBe(750);
    });
    it('Domínio do atacante reduz a desvantagem dele', () => {
        const { f } = montar({ f: ficha({ poderes: [manto('Água')] }), personagens: { Vilao: ficha({ dominios: { Fogo: { nivel: 2 } } }) } });
        receber();
        expect(perdeu(f)).toBe(750);
    });
    it('Dano Verdadeiro e desligado ignoram', () => {
        const a = montar({ f: ficha({ poderes: [manto('Vento')] }) });
        act(() => { probe.setDanoVerdadeiro(true); });
        receber();
        expect(perdeu(a.f)).toBe(1000);
        cleanup();
        const b = montar({ f: ficha({ poderes: [manto('Vento')] }), cenario: cena([], { ligado: false }) });
        receber();
        expect(perdeu(b.f)).toBe(1000);
    });
    it('aviso "Concentrado" aparece só quando há algo', () => {
        montar();
        expect(screen.queryByText(/Concentrado/)).toBeNull();
        cleanup();
        montar({ f: ficha({ poderes: [manto('Vento')] }) });
        expect(screen.getByText(/Concentrado em você: Vento \(Manto\)/)).toBeTruthy();
        cleanup();
        montar({ cenario: cena([{ id: 'm', nome: 'Heroi', elemento: 'agua', onde: 'volta' }]) });
        expect(screen.getByText(/à sua volta: Água \(em volta, Mestre\)/)).toBeTruthy();
    });
});
