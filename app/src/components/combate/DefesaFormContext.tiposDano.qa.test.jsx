import React from 'react';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider, useDefesaForm, ATACANTE_NENHUM } from './DefesaFormContext';
import { DefesaSofrerDanoBox } from './DefesaSubComponents';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { gravarVidaDoAlvo } from '../../services/danoAlvo';

// QA - Tipos de Dano na Defesa > Receber Dano.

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
    afinidades: {}, inventario: [], poderes: [], combate: {},
    reducoesDano: [{ id: 'c', nome: 'Placas', percentual: 40, elementos: ['dano:cortante'], tipo: 'passiva' }],
    ...extra,
});
const golpe = (extra = {}) => ({ tipo: 'dano', nome: 'Boss', ts: 100, dano: 1000, ...extra });
const cena = (bonus = 100) => ({ zonas: [], ativa: 'c1', lista: { c1: { modificadoresDano: [{ id: 'a', nome: 'Chuva', alvo: 'todos', bonus, ligado: true }] } } });

function montar({ f = ficha(), feed = [golpe()], cenario = { zonas: [] }, personagens = {} } = {}) {
    state = { minhaFicha: f, meuNome: 'Ana', personagens, feedCombate: feed, divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(f)), setAbaAtiva: vi.fn(), cenario };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    const ui = () => <DefesaFormProvider><Harness /><DefesaSofrerDanoBox /></DefesaFormProvider>;
    const r = render(ui());
    return { f, atualizar: () => r.rerender(ui()) };
}
const chip = (nome) => screen.getByRole('button', { name: new RegExp(nome) });
const marcado = (nome) => chip(nome).getAttribute('aria-pressed') === 'true';
function receber(dano = 1000) {
    act(() => { probe.setDanoDeDado(false); probe.setDanoRecebidoInc(String(dano)); });
    act(() => { probe.sofrerDanoBruto(); });
}
const ultimo = () => enviarParaFeed.mock.calls.at(-1)[0];
const perdeu = (f, antes = VIDA) => (antes - f.vida.atual) / FATOR;

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('Defesa - preenchimento pelo Feed', () => {
    it('vem com os Tipos do golpe do Feed e aplica a Reducao', () => {
        const { f } = montar({ feed: [golpe({ tiposDano: ['cortante'] })] });
        expect(marcado('Cortante')).toBe(true);
        receber();
        expect(perdeu(f)).toBe(600);
        expect(ultimo().texto).toContain('Cortante');
        expect(ultimo().texto).toContain('Placas');
    });
    it('golpe sem Tipos e sem Cena: igual a antes', () => {
        const { f } = montar(); receber();
        expect(perdeu(f)).toBe(1000);
        expect(ultimo().texto).not.toContain('[');
        expect(ultimo().textoMestre || '').not.toMatch(/%/);
    });
    it('o jogador pode desmarcar; depois de receber volta ao golpe do Feed', () => {
        const { f } = montar({ feed: [golpe({ tiposDano: ['cortante'] })] });
        fireEvent.click(chip('Cortante'));
        expect(marcado('Cortante')).toBe(false);
        receber();
        expect(perdeu(f)).toBe(1000);
        expect(probe.tiposDanoInc).toBeNull();
        expect(marcado('Cortante')).toBe(true);
    });
    it('golpe novo no Feed descarta a marcacao manual', () => {
        const m = montar({ feed: [golpe({ tiposDano: ['cortante'] })] });
        fireEvent.click(chip('Mágico'));
        expect(marcado('Mágico')).toBe(true);
        state.feedCombate = [golpe({ ts: 200, tiposDano: ['perfurante'] })];
        m.atualizar();
        expect(marcado('Mágico')).toBe(false);
        expect(marcado('Perfurante')).toBe(true);
    });
    it('"Sem Disputa de Poder" (sem atacante) nao herda Tipos nem ajuste', () => {
        const { f } = montar({ feed: [golpe({ tiposDano: ['cortante'], ajusteGolpe: 100 })] });
        act(() => { probe.setAtacanteInc(ATACANTE_NENHUM); });
        expect(marcado('Cortante')).toBe(false);
        receber();
        expect(perdeu(f)).toBe(1000);
        expect(f.combate.ajusteGolpeTs).toBeUndefined();
    });
    it('escolher pelo nome o autor do ultimo golpe mantem Tipos e ajuste', () => {
        const { f } = montar({ feed: [golpe({ tiposDano: ['cortante'], ajusteGolpe: 100 })] });
        act(() => { probe.setAtacanteInc('p:Boss'); });
        expect(marcado('Cortante')).toBe(true);
        receber();
        expect(perdeu(f)).toBe(1200);
    });
});

describe('Defesa - ajuste de circunstancia e Cena', () => {
    it('ajuste vale uma vez por golpe do Feed; o segundo dano digitado nao herda', () => {
        const { f, atualizar } = montar({ feed: [golpe({ ajusteGolpe: 50 })] });
        receber();
        expect(perdeu(f)).toBe(1500);
        expect(f.combate.ajusteGolpeTs).toBe(100);
        const antes = f.vida.atual; atualizar();
        receber();
        expect(perdeu(f, antes)).toBe(1000);
    });
    it('golpe novo com ajuste vale de novo', () => {
        const m = montar({ feed: [golpe({ ajusteGolpe: 50 })] });
        receber();
        state.feedCombate = [golpe({ ts: 200, ajusteGolpe: -50 })]; m.atualizar();
        const antes = m.f.vida.atual; receber();
        expect(perdeu(m.f, antes)).toBe(500);
    });
    it('texto publico sem percentuais nem a palavra Circunstancia; detalhe vai so em textoMestre', () => {
        montar({ feed: [golpe({ ajusteGolpe: 50, tiposDano: ['cortante'] })], cenario: cena(100) });
        receber();
        expect(ultimo().texto).not.toMatch(/%|Circunst|Chuva|Placas/);
        expect(ultimo().textoMestre).toMatch(/\+50% Circunstância/);
        expect(ultimo().textoMestre).toMatch(/Placas/);
    });
    it('Cena sem ajuste: aplica uma vez e aparece no texto publico', () => {
        const { f } = montar({ cenario: cena(100) }); receber();
        expect(perdeu(f)).toBe(2000);
        expect(ultimo().texto).toMatch(/\+100% Chuva/);
    });
    it('Dano Verdadeiro ignora Cena, ajuste e Tipos, e NAO consome o ajuste', () => {
        const { f } = montar({ feed: [golpe({ ajusteGolpe: 50, tiposDano: ['cortante'] })], cenario: cena(100) });
        act(() => { probe.setDanoVerdadeiro(true); }); receber();
        expect(perdeu(f)).toBe(1000);
        expect(f.combate.ajusteGolpeTs).toBeUndefined();
    });
    it('cancelar um confirm (Reflexo sem atacante) nao consome o ajuste', () => {
        window.confirm = vi.fn(() => false);
        const { f } = montar({ feed: [golpe({ ajusteGolpe: 50 })], f: ficha({ poderes: [{ id: 'r', nome: 'Espelho', ativa: true, reflexo: { modo: 'devolver' } }] }) });
        act(() => { probe.setAtacanteInc(ATACANTE_NENHUM); probe.setReflexoEscolhido('poder:r'); });
        receber();
        expect(window.confirm).toHaveBeenCalled();
        expect(f.combate.ajusteGolpeTs).toBeUndefined();
        expect(f.vida.atual).toBe(VIDA);
    });
});

describe('Defesa - Reflexo escolhido e Cena no atacante', () => {
    const boss = { vida: { base: VIDA, atual: VIDA }, reducoesDano: [] };
    it.each(['devolver', 'compartilhar', 'contra'])('modo %s: o atacante recebe 1500 (Cena uma unica vez)', (modo) => {
        montar({ cenario: cena(50), personagens: { Boss: boss }, f: ficha({ reducoesDano: [], poderes: [{ id: 'r', nome: 'Espelho', ativa: true, reflexo: { modo, mult: 100 } }] }) });
        act(() => { probe.setReflexoEscolhido('poder:r'); });
        receber();
        expect((VIDA - gravarVidaDoAlvo.mock.calls[0][2]) / FATOR).toBe(1500);
    });
});
