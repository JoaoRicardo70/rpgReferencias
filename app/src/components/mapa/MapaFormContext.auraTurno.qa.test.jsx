import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import * as firebaseSync from '../../services/firebase-sync';
import { aplicarAurasNoTurno } from '../../services/auraTurno';

// Passar o turno chama a Aura por turno (services/auraTurno.js) do jogador que COMECA o turno; um erro nela nunca impede o turno.

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
    salvarCamposPersonagem: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)),
    zerarIniciativaGlobal: vi.fn(),
}));
vi.mock('../../services/auraTurno', () => ({ aplicarAurasNoTurno: vi.fn() }));

let storeState;
function mockUseStore(state) {
    storeState = state;
    useStore.mockImplementation((selector) => (typeof selector === 'function' ? selector(storeState) : storeState));
    useStore.getState = () => storeState;
}
function ficha(overrides = {}) {
    return {
        iniciativa: 0, posicao: { x: 0, y: 0, z: 0 },
        acoes: { padrao: { max: 1, atual: 0 }, bonus: { max: 1, atual: 0 }, reacao: { max: 1, atual: 0 } },
        vida: { base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mAbsoluto: 1.0, mUnico: '1.0', atual: 1, regeneracao: 0 },
        poderes: [], inventario: [], passivas: [], combate: { fadigaTurnos: 0, fadigaPorTurno: 5 },
        ...overrides,
    };
}
function baseState(overrides = {}) {
    const minhaFicha = ficha({ iniciativa: 20 });
    return {
        minhaFicha, meuNome: 'Heroi',
        personagens: { Vilao: ficha({ iniciativa: 10, posicao: { x: 2, y: 2, z: 0 } }), Capanga: ficha({ iniciativa: 5, posicao: { x: 3, y: 3, z: 0 }, isNPC: true }) },
        updateFicha: vi.fn((cb) => cb(minhaFicha)),
        feedCombate: [], isMestre: false, mesaCriador: '', alvoSelecionado: null, abaAtiva: 'mapa',
        cenario: { ativa: 'default', combates: { default: { ativo: true, rodada: 1 } }, lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
        ...overrides,
    };
}
let probe;
function Harness() { probe = useMapaForm(); return null; }
function montar(state) { mockUseStore(state); probe = undefined; return render(<MapaFormProvider><Harness /></MapaFormProvider>); }

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('MapaFormContext: passar o turno aplica a aura do proximo da vez', () => {
    it('passa de Heroi para Vilao: chama aplicarAurasNoTurno("Vilao", cena) uma unica vez', () => {
        montar(baseState());
        act(() => { probe.avancarTurno(); });
        expect(aplicarAurasNoTurno).toHaveBeenCalledTimes(1);
        expect(aplicarAurasNoTurno).toHaveBeenCalledWith('Vilao', 'default');
    });
    it('segue a ordem: do Vilao (indice 1) vai para o Capanga', () => {
        const s = baseState();
        s.cenario.turnoAtualIndex = 1;
        montar(s);
        act(() => { probe.avancarTurno(); });
        expect(aplicarAurasNoTurno).toHaveBeenCalledTimes(1);
        expect(aplicarAurasNoTurno).toHaveBeenCalledWith('Capanga', 'default');
    });
    it('a volta da rodada chama para o primeiro (eu mesmo)', () => {
        const s = baseState();
        s.cenario.turnoAtualIndex = 2;
        montar(s);
        act(() => { probe.avancarTurno(); });
        expect(aplicarAurasNoTurno).toHaveBeenCalledTimes(1);
        expect(aplicarAurasNoTurno).toHaveBeenCalledWith('Heroi', 'default');
    });
    it('roda DEPOIS do inicio de turno gravado na ficha do proximo (leitura fresca)', () => {
        montar(baseState());
        act(() => { probe.avancarTurno(); });
        const gravou = firebaseSync.salvarCamposPersonagem.mock.invocationCallOrder[0];
        const aura = aplicarAurasNoTurno.mock.invocationCallOrder[0];
        expect(gravou).toBeDefined();
        expect(aura).toBeGreaterThan(gravou);
    });
    it('a cena usada e a da tela (cenaRenderId), nao outra', () => {
        const s = baseState();
        s.cenario = { ...s.cenario, ativa: 'outra', combates: { outra: { ativo: true, rodada: 1 } }, lista: { outra: { nome: 'Outra', escala: 1.5 }, default: { nome: 'Cena' } } };
        [s.minhaFicha, s.personagens.Vilao, s.personagens.Capanga].forEach(f => { f.posicao = { ...f.posicao, cenaId: 'outra' }; });
        montar(s);
        act(() => { probe.avancarTurno(); });
        expect(aplicarAurasNoTurno).toHaveBeenCalledWith('Vilao', expect.any(String));
        expect(aplicarAurasNoTurno.mock.calls[0][1]).toBe('outra');
    });
    it('sem combate ativo: o turno nao passa e nenhuma aura age', () => {
        const s = baseState();
        s.cenario.combates = {};
        montar(s);
        act(() => { probe.avancarTurno(); });
        expect(aplicarAurasNoTurno).not.toHaveBeenCalled();
    });
    it('ordem vazia: nada', () => {
        montar(baseState({ minhaFicha: ficha({ iniciativa: 0 }), personagens: {} }));
        act(() => { probe.avancarTurno(); });
        expect(aplicarAurasNoTurno).not.toHaveBeenCalled();
    });
    it('duas chamadas seguidas (duplo clique) passam UM turno so e aplicam a aura uma vez', () => {
        montar(baseState());
        act(() => { probe.avancarTurno(); probe.avancarTurno(); });
        expect(aplicarAurasNoTurno).toHaveBeenCalledTimes(1);
    });
});

describe('MapaFormContext: um erro na aura nunca impede o turno', () => {
    it('erro sincrono: o turno passa (cenario salvo, aviso "E a vez de"), o erro e registrado e nada estoura', () => {
        const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
        aplicarAurasNoTurno.mockImplementation(() => { throw new Error('aura quebrou'); });
        montar(baseState());
        expect(() => act(() => { probe.avancarTurno(); })).not.toThrow();
        expect(erro).toHaveBeenCalledWith('Aura por turno falhou', expect.any(Error));
        expect(firebaseSync.salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        expect(firebaseSync.salvarCenarioCompleto.mock.calls[0][0].turnoAtualIndex).toBe(1);
        const textos = firebaseSync.enviarParaFeed.mock.calls.map(c => c[0].texto);
        expect(textos).toContain('🔄 É a vez de Vilao agir!');
        // o inicio de turno do proximo (Acoes etc.) ja tinha sido gravado antes
        expect(firebaseSync.salvarCamposPersonagem).toHaveBeenCalledWith('Vilao', expect.anything());
    });
    it('depois de um erro o proximo turno passa normalmente (trava interna liberada)', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        aplicarAurasNoTurno.mockImplementationOnce(() => { throw new Error('aura quebrou'); });
        montar(baseState());
        await act(async () => { probe.avancarTurno(); });
        await act(async () => { await Promise.resolve(); });
        firebaseSync.salvarCenarioCompleto.mockClear();
        await act(async () => { probe.avancarTurno(); });
        expect(firebaseSync.salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        expect(aplicarAurasNoTurno).toHaveBeenCalledTimes(2);
    });
    it('quando o proximo e outro jogador a aura tambem roda (nao so quando sou eu)', () => {
        montar(baseState());
        act(() => { probe.avancarTurno(); });
        expect(storeState.meuNome).toBe('Heroi');
        expect(aplicarAurasNoTurno.mock.calls[0][0]).not.toBe('Heroi');
    });
});

describe('MapaFormContext: iniciarCombate tambem aplica a aura do primeiro da ordem', () => {
    it('Mestre inicia o combate: a aura age em quem abre a ordem', () => {
        const s = baseState({ isMestre: true });
        s.cenario.combates = {};
        montar(s);
        let ok;
        act(() => { ok = probe.iniciarCombate(); });
        expect(ok).toBe(true);
        expect(aplicarAurasNoTurno).toHaveBeenCalledTimes(1);
        expect(aplicarAurasNoTurno).toHaveBeenCalledWith('Heroi', 'default');
    });
    it('erro na aura nao impede o combate de comecar', () => {
        const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
        aplicarAurasNoTurno.mockImplementation(() => { throw new Error('aura quebrou'); });
        const s = baseState({ isMestre: true });
        s.cenario.combates = {};
        montar(s);
        let ok;
        act(() => { ok = probe.iniciarCombate(); });
        expect(ok).toBe(true);
        expect(erro).toHaveBeenCalledWith('Aura por turno falhou', expect.any(Error));
        expect(firebaseSync.salvarCenarioCompleto).toHaveBeenCalledTimes(1);
    });
});
