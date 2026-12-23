import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider, useDefesaForm } from './DefesaFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

// QA - Evasao em Defesa > Receber Dano: a % do Acerto do golpe vale UMA vez por golpe do Feed.

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn() }));
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularCA: vi.fn(() => 10) }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({ ...(await importOriginal()), getPoderParaDisputa: vi.fn(() => null) }));

const VIDA_BASE = 200000000;
function fichaReal(extra = {}) {
    return {
        vida: { base: VIDA_BASE, atual: VIDA_BASE, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' },
        mana: { base: 0 }, aura: { base: 0 }, chakra: { base: 0 }, corpo: { base: 0 },
        forca: { base: 0 }, destreza: { base: 0 }, inteligencia: { base: 0 }, sabedoria: { base: 0 },
        energiaEsp: { base: 0 }, carisma: { base: 0 }, stamina: { base: 0 }, constituicao: { base: 0 },
        ascensaoBase: 1, divisores: { vida: 0.0001 }, bio: {}, estetica: {}, labels: {}, statusPool: 0,
        afinidades: {}, inventario: [], poderes: [], combate: {},
        ...extra,
    };
}
const acerto = (ts, evasao, { nome = 'Vilao', alvo = 'Eu', acertou = true } = {}) => ({ tipo: 'acerto', nome, ts, alvosArea: [{ nome: alvo, acertou, ...(evasao !== undefined ? { evasao } : {}) }] });
const dano = (ts, golpeAcertoTs, nome = 'Vilao') => ({ tipo: 'dano', nome, ts, ...(golpeAcertoTs !== undefined ? { golpeAcertoTs } : {}) });

let probe; let state; let ficha;
function Harness() { probe = useDefesaForm(); return null; }
function montar({ feed, extra = {} }) {
    ficha = fichaReal(extra);
    state = {
        minhaFicha: ficha, meuNome: 'Eu', personagens: {}, feedCombate: feed, divisorPoderMesa: 1,
        updateFicha: vi.fn((cb) => cb(ficha)), setAbaAtiva: vi.fn(), cenario: { ativa: 'cena1', zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<DefesaFormProvider><Harness /></DefesaFormProvider>);
}
// Recebe `valor` de dano e devolve quanto de Vida foi perdida.
function receber(valor = 1000) {
    const antes = ficha.vida.atual;
    act(() => { probe.setDanoDeDado(false); });
    act(() => { probe.setDanoRecebidoInc(String(valor)); });
    act(() => { probe.sofrerDanoBruto(); });
    return antes - ficha.vida.atual;
}
const ultimoTexto = () => (enviarParaFeed.mock.calls.at(-1) || [{}])[0].texto || '';

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('DefesaFormContext - Evasao ao Receber Dano', () => {
    it('sem Evasao no Acerto o dano e inteiro', () => {
        montar({ feed: [acerto(5), dano(6, 5)] });
        const total = receber();
        expect(total).toBeGreaterThan(0);
        expect(ultimoTexto()).not.toMatch(/Evasão/);
    });
    it('com Evasao 50 recebe metade e avisa no Feed', () => {
        montar({ feed: [acerto(5, 50), dano(6, 5)] });
        const cheio = (() => { montar({ feed: [acerto(5), dano(6, 5)] }); return receber(); })();
        cleanup();
        montar({ feed: [acerto(5, 50), dano(6, 5)] });
        const metade = receber();
        expect(metade).toBe(Math.floor(cheio / 2));
        expect(ultimoTexto()).toMatch(/Evasão: Eu escapou de 50% do dano/);
        expect(ultimoTexto()).toMatch(/Recebeu \d+ de dano de Vilao/);
    });
    it('Evasao 100: nao perde Vida', () => {
        montar({ feed: [acerto(5, 100), dano(6, 5)] });
        expect(receber()).toBe(0);
    });
    it('aplica uma unica vez por golpe do Feed: o segundo Receber Dano do mesmo golpe vem inteiro', () => {
        montar({ feed: [acerto(5), dano(6, 5)] });
        const cheio = receber();
        cleanup();
        montar({ feed: [acerto(5, 50), dano(6, 5)] });
        const primeiro = receber();
        const segundo = receber();
        expect(primeiro).toBe(Math.floor(cheio / 2));
        expect(segundo).toBe(cheio);
        expect(ficha.combate.evasaoGolpeTs).toBe(6);
    });
    it('golpe novo no Feed (outro ts) volta a valer a Evasao', () => {
        montar({ feed: [acerto(5, 50), dano(6, 5)] });
        const primeiro = receber();
        state.feedCombate = [acerto(5, 50), dano(6, 5), acerto(7, 50), dano(8, 7)];
        cleanup(); render(<DefesaFormProvider><Harness /></DefesaFormProvider>);
        const terceiro = receber();
        expect(terceiro).toBe(primeiro);
        expect(ficha.combate.evasaoGolpeTs).toBe(8);
    });
    it('Dano sem golpeAcertoTs (nao ligado a um Acerto): dano inteiro', () => {
        montar({ feed: [acerto(5, 50), dano(6)] });
        const sem = receber();
        cleanup();
        montar({ feed: [acerto(5), dano(6, 5)] });
        expect(sem).toBe(receber());
    });
    it('Evasao de outro alvo do mesmo Acerto nao vale para mim', () => {
        montar({ feed: [acerto(5, 50, { alvo: 'Outro' }), dano(6, 5)] });
        const a = receber();
        cleanup();
        montar({ feed: [acerto(5), dano(6, 5)] });
        expect(a).toBe(receber());
    });
    it('eu nao fui atingido no Acerto (acertou false): dano inteiro', () => {
        montar({ feed: [acerto(5, 50, { acertou: false }), dano(6, 5)] });
        const a = receber();
        cleanup();
        montar({ feed: [acerto(5), dano(6, 5)] });
        expect(a).toBe(receber());
    });
    it('Acerto de outro atacante com o mesmo ts nao serve', () => {
        montar({ feed: [acerto(5, 50, { nome: 'Outro' }), dano(6, 5)] });
        const a = receber();
        cleanup();
        montar({ feed: [acerto(5), dano(6, 5)] });
        expect(a).toBe(receber());
    });
    it('atacante escolhido a mao diferente do autor do golpe: sem Evasao', () => {
        montar({ feed: [acerto(5, 50), dano(6, 5)] });
        act(() => { probe.setAtacanteInc('p:Outro'); });
        const a = receber();
        cleanup();
        montar({ feed: [acerto(5), dano(6, 5)] });
        expect(a).toBe(receber());
    });
    it('Imunidade total (God Mode): sem texto de Evasao e sem marcar o golpe', () => {
        montar({ feed: [acerto(5, 50), dano(6, 5)], extra: { combate: { imunidadeTotal: { turnosRestantes: 1, origem: 'Teste' } } } });
        receber();
        expect(ultimoTexto()).not.toMatch(/Evasão/);
        expect(ficha.combate.evasaoGolpeTs).toBeUndefined();
    });
    it('dano invalido (0) continua alertando e nao marca a Evasao', () => {
        montar({ feed: [acerto(5, 50), dano(6, 5)] });
        act(() => { probe.setDanoRecebidoInc('0'); });
        act(() => { probe.sofrerDanoBruto(); });
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(ficha.combate.evasaoGolpeTs).toBeUndefined();
    });
});
