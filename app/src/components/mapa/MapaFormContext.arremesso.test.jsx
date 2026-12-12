import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso, enviarParaFeed, aplicarDanoDireto, salvarCamposPersonagem, salvarCenarioCompleto } from '../../services/firebase-sync';
import { getVidaMaxExibidaFicha } from '../../core/danoProporcional';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), uploadImagem: vi.fn(), salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarCaminhosDoCenario: vi.fn(),
}));

const VIDA = 5000000;
const barra = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b });
const ficha = (extra = {}) => ({
    iniciativa: 0, posicao: { x: 0, y: 0, z: 0, cenaId: 'default' }, vida: barra(VIDA), mana: barra(1e6), aura: barra(1e6), chakra: barra(1e6), corpo: barra(1e6),
    forca: { base: 1e6 }, destreza: { base: 1e6 }, inteligencia: { base: 1e6 }, sabedoria: { base: 1e6 }, energiaEsp: { base: 1e6 }, carisma: { base: 1e6 }, stamina: { base: 1e6 }, constituicao: { base: 1e6 },
    divisores: {}, poderes: [], inventario: [], passivas: [], dominios: {}, combate: {}, ...extra,
});
const REDUCAO_FISICA = { id: 'r', nome: 'Couraça', percentual: 40, elementos: ['fisico'], tipo: 'passiva' };

let probe; let state;
function Harness() { probe = useMapaForm(); return null; }
function montar({ alice = ficha(), minha = ficha(), isMestre = true, tokensOcultos } = {}) {
    state = {
        minhaFicha: minha, meuNome: 'Mestre1', personagens: { Alice: alice }, updateFicha: vi.fn((cb) => cb(minha)), feedCombate: [], isMestre, mesaCriador: 'Mestre1', alvoSelecionado: null, abaAtiva: 'mapa',
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0, ...(tokensOcultos ? { tokensOcultos } : {}) },
    };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(state) : state));
    useStore.getState = () => state;
    render(<MapaFormProvider><Harness /></MapaFormProvider>);
    return { alice, minha };
}
const voo = (impacto = { tipo: 'obstaculo', nome: 'Muro' }) => ({ destino: { x: 4, y: 5, z: 0 }, impacto });
const arremessar = (nome, resultado, pct) => { let r; act(() => { r = probe.arremessarPersonagem(nome, resultado, pct); }); return r; };
const textos = () => enviarParaFeed.mock.calls.map(c => c[0]);
// Dano bruto esperado para N% da Vida máxima, com um fator de redução.
const perdaEsperada = (f, pct, fator = 1) => Math.floor(Math.floor(getVidaMaxExibidaFicha(f) * pct / 100) * fator) * 1000;

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('arremessarPersonagem', () => {
    it('move o token de outro personagem, manda o feed e aplica dano proporcional', () => {
        const { alice } = montar();
        expect(arremessar('Alice', voo(), 20)).toBe(true);
        const pos = { x: 4, y: 5, z: 0, cenaId: 'default' };
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Alice', { 'posicoes/default': pos, posicao: pos });
        expect(textos()[0].texto).toBe('💥 Alice voou pelos ares e se chocou contra: Muro!');
        expect(textos()[0].privado).toBeUndefined();
        expect(aplicarDanoDireto).toHaveBeenCalledTimes(1);
        expect(aplicarDanoDireto.mock.calls[0][0]).toBe('Alice');
        expect(VIDA - aplicarDanoDireto.mock.calls[0][1]).toBe(perdaEsperada(alice, 20));
    });
    it('Redução de Dano Físico do alvo diminui o impacto', () => {
        const { alice } = montar({ alice: ficha({ reducoesDano: [REDUCAO_FISICA] }) });
        arremessar('Alice', voo(), 20);
        expect(VIDA - aplicarDanoDireto.mock.calls[0][1]).toBe(perdaEsperada(alice, 20, 0.6));
    });
    it('o próprio Mestre: grava na ficha dele e perde Vida', () => {
        const { minha } = montar({ minha: ficha({ reducoesDano: [REDUCAO_FISICA] }) });
        const esperado = perdaEsperada(minha, 10, 0.6);
        arremessar('Mestre1', voo(), 10);
        expect(minha.posicoes.default).toEqual({ x: 4, y: 5, z: 0, cenaId: 'default' });
        expect(minha.posicao).toEqual({ x: 4, y: 5, z: 0, cenaId: 'default' });
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(VIDA - minha.vida.atual).toBe(esperado);
    });
    it('não-Mestre não faz nada', () => {
        montar({ isMestre: false });
        expect(arremessar('Alice', voo(), 20)).toBe(false);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it('sem impacto: só move, sem dano', () => {
        montar();
        expect(arremessar('Alice', voo(null), 30)).toBe(true);
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        expect(textos()).toHaveLength(1);
        expect(textos()[0].texto).toBe('💨 Alice voou pelos ares!');
        expect(aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it.each([[0], [-5], [''], ['abc']])('porcentagem %j não aplica dano', (pct) => {
        montar();
        arremessar('Alice', voo(), pct);
        expect(aplicarDanoDireto).not.toHaveBeenCalled();
    });
    it('porcentagem acima de 100 é limitada a 100', () => {
        const { alice } = montar();
        arremessar('Alice', voo(), 500);
        expect(VIDA - aplicarDanoDireto.mock.calls[0][1]).toBe(Math.min(VIDA, perdaEsperada(alice, 100)));
    });
    it('chão tem texto próprio', () => {
        montar();
        arremessar('Alice', voo({ tipo: 'chao', nome: 'Chão' }), 0);
        expect(textos()[0].texto).toContain('se chocou contra o chão');
    });
    it('personagem inexistente ou sem destino não faz nada', () => {
        montar();
        expect(arremessar('Bruno', voo(), 20)).toBe(false);
        expect(arremessar('Alice', { impacto: null }, 20)).toBe(false);
        expect(arremessar('', voo(), 20)).toBe(false);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('token oculto: NENHUMA mensagem pública cita o personagem (voo e dano privados)', () => {
        montar({ tokensOcultos: ['Alice'] });
        arremessar('Alice', voo(), 20);
        expect(textos().length).toBe(2);
        textos().forEach(m => expect(m.privado).toBe(true));
    });
    it('token visível: as mensagens continuam públicas', () => {
        montar({ tokensOcultos: ['Bruno'] });
        arremessar('Alice', voo(), 20);
        textos().forEach(m => expect(m.privado).toBeUndefined());
    });
});

describe('arremessarPersonagem - destruição', () => {
    const vooQuebrando = (extra = {}) => ({
        destino: { x: 4, y: 5, z: 0 }, impacto: null,
        atravessou: [{ nome: 'Muro', classe: 'duro', pct: 15 }], destruidas: [{ x: 2, y: 5 }, { x: 3, y: 5 }], ...extra,
    });
    const comMarcas = () => {
        state.cenario.lista.default.obstaculos = { '2_5': { t: 'duro', h: 20 }, '9_9': { t: 'leve', h: 6 } };
        state.cenario.lista.outra = { nome: 'Outra' };
    };

    it('grava os escombros na cena com salvarCenarioCompleto, sem perder o resto', () => {
        montar();
        comMarcas();
        arremessar('Alice', vooQuebrando(), 15);
        expect(salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        const salvo = salvarCenarioCompleto.mock.calls[0][0];
        expect(salvo.lista.default.obstaculos).toEqual({
            '2_5': { t: 'escombros', antes: { t: 'duro', h: 20 } }, '3_5': { t: 'escombros' }, '9_9': { t: 'leve', h: 6 },
        });
        expect(salvo.lista.default.nome).toBe('Cena');
        expect(salvo.lista.outra).toEqual({ nome: 'Outra' });
        expect(salvo.ativa).toBe('default');
        expect(state.cenario.lista.default.obstaculos['2_5']).toEqual({ t: 'duro', h: 20 });
    });
    it('só atravessou (sem impacto final): manda o feed e aplica o dano', () => {
        const { alice } = montar();
        arremessar('Alice', vooQuebrando(), 15);
        expect(textos()[0].texto).toBe('💥 Alice voou pelos ares e atravessou: Muro!');
        expect(aplicarDanoDireto).toHaveBeenCalledTimes(1);
        expect(VIDA - aplicarDanoDireto.mock.calls[0][1]).toBe(perdaEsperada(alice, 15));
    });
    it('atravessou e bateu: o feed cita os dois', () => {
        montar();
        arremessar('Alice', vooQuebrando({ impacto: { tipo: 'obstaculo', nome: 'Rocha' } }), 30);
        expect(textos()[0].texto).toContain('atravessou: Muro e se chocou contra: Rocha');
    });
    it('sem nada destruído não grava o cenário', () => {
        montar();
        arremessar('Alice', voo(), 20);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('não-Mestre não destrói nada', () => {
        montar({ isMestre: false });
        expect(arremessar('Alice', vooQuebrando(), 15)).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('token oculto que atravessa: mensagens privadas', () => {
        montar({ tokensOcultos: ['Alice'] });
        arremessar('Alice', vooQuebrando(), 15);
        textos().forEach(m => expect(m.privado).toBe(true));
    });
});
