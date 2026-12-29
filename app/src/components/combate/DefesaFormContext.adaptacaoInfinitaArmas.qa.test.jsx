import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider, useDefesaForm } from './DefesaFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

// QA - Adaptação Infinita na aba Defesa: o golpe recebido leva armaRaridade do Feed (armas avançadas: 3 golpes 50%, 4 Imune).

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn() }));
vi.mock('../../services/danoAlvo', async (importOriginal) => ({ ...(await importOriginal()), gravarVidaDoAlvo: vi.fn(() => ({ textos: [] })) }));
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularCA: vi.fn(() => 10) }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({ ...(await importOriginal()), getPoderParaDisputa: vi.fn(() => null) }));

const FATOR = 1000; const VIDA = 200000000;
let probe; let state;
function Harness() { probe = useDefesaForm(); return null; }
const ficha = (adaptacaoTipos, regras = { resistencia: true }) => ({
    vida: { base: VIDA, atual: VIDA, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' },
    mana: { base: 0 }, aura: { base: 0 }, chakra: { base: 0 }, corpo: { base: 0 },
    forca: { base: 0 }, destreza: { base: 0 }, inteligencia: { base: 0 }, sabedoria: { base: 0 },
    energiaEsp: { base: 0 }, carisma: { base: 0 }, stamina: { base: 0 }, constituicao: { base: 0 },
    ascensaoBase: 1, divisores: { vida: 0.0001 }, bio: {}, estetica: {}, labels: {}, statusPool: 0,
    afinidades: {}, inventario: [], reducoesDano: [], poderes: [],
    combate: { adaptacaoRegras: regras, ...(adaptacaoTipos ? { adaptacaoTipos } : {}) },
});
const golpe = (extra = {}) => ({ tipo: 'dano', nome: 'Boss', ts: 100, dano: 1000, ...extra });

function montar({ f, feed = [golpe()], elemento = 'fisico' }) {
    state = { minhaFicha: f, meuNome: 'Ana', personagens: {}, feedCombate: feed, divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(f)), setAbaAtiva: vi.fn(), cenario: { zonas: [] } };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<DefesaFormProvider><Harness /></DefesaFormProvider>);
    act(() => { probe.setElementoInc(elemento); });
    return f;
}
function receber(dano = 1000) {
    act(() => { probe.setDanoDeDado(false); probe.setDanoRecebidoInc(String(dano)); });
    act(() => { probe.sofrerDanoBruto(); });
}
const perdeu = (f) => (VIDA - f.vida.atual) / FATOR;
const ultimo = () => enviarParaFeed.mock.calls.at(-1)[0];
const avancadas = (n, ultimoTs = 50) => ({ marco: 'k1', golpes: { fisico: n }, niveis: { 'armas_avancadas:avancada': n }, ultimo: { ts: ultimoTs, tipos: ['fisico'], nivel: 'armas_avancadas:avancada' } });

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('Defesa - Adaptação Infinita: armas avançadas', () => {
    it('3 golpes de arma avançada contados (outro ts): golpe de arma avançada -> Resistente 50%', () => {
        const f = montar({ f: ficha(avancadas(3)), feed: [golpe({ armaRaridade: 'avançada' })] });
        receber();
        expect(perdeu(f)).toBe(500);
        expect(ultimo().texto).toContain('Adaptação Infinita');
    });
    it('4 contados (outro ts): Imune', () => {
        const f = montar({ f: ficha(avancadas(4)), feed: [golpe({ armaRaridade: 'Avançada' })] });
        receber();
        expect(perdeu(f)).toBe(0);
    });
    it('o golpe sendo recebido já contado (mesmo ts): 4 contados valem 3 -> 50%, não Imune', () => {
        const f = montar({ f: ficha(avancadas(4, 100)), feed: [golpe({ armaRaridade: 'avançada' })] });
        receber();
        expect(perdeu(f)).toBe(500);
    });
    it('golpe sem armaRaridade no Feed (arma comum ou feed antigo): sem a redução das armas avançadas', () => {
        const f = montar({ f: ficha(avancadas(4)), feed: [golpe()] });
        receber();
        expect(perdeu(f)).toBe(1000);
    });
    it('golpe de arma comum não usa a contagem de armas avançadas', () => {
        const f = montar({ f: ficha(avancadas(4)), feed: [golpe({ armaRaridade: 'comum' })] });
        receber();
        expect(perdeu(f)).toBe(1000);
    });
    it('golpe com elemento (Fogo) e arma avançada: o elemento decide (sem redução)', () => {
        const f = montar({ f: ficha(avancadas(4)), feed: [golpe({ armaRaridade: 'avançada', elemento: 'fogo' })], elemento: 'fogo' });
        receber();
        expect(perdeu(f)).toBe(1000);
    });
    it('sem a regra resistencia ligada: sem redução', () => {
        const f = montar({ f: ficha(avancadas(4), { acerto: true }), feed: [golpe({ armaRaridade: 'avançada' })] });
        receber();
        expect(perdeu(f)).toBe(1000);
    });
    it('Dano Verdadeiro ignora', () => {
        const f = montar({ f: ficha(avancadas(4)), feed: [golpe({ armaRaridade: 'avançada' })] });
        act(() => { probe.setDanoVerdadeiro(true); });
        receber();
        expect(perdeu(f)).toBe(1000);
    });
    it('queda: imune a arma Lendária já usada', () => {
        const dados = { marco: 'k1', niveis: { 'outro:arma_lendari': 1 }, imunes: { 'outro:arma_lendari': true }, ultimo: { ts: 50, tipos: ['fisico'] } };
        const f = montar({ f: ficha(dados, { queda: true }), feed: [golpe({ armaRaridade: 'lendaria' })] });
        receber();
        expect(perdeu(f)).toBe(0);
    });
    it('não muta a contagem da ficha ao receber', () => {
        const f = montar({ f: ficha(avancadas(4, 100)), feed: [golpe({ armaRaridade: 'avançada' })] });
        receber();
        expect(f.combate.adaptacaoTipos.niveis).toEqual({ 'armas_avancadas:avancada': 4 });
    });
});
