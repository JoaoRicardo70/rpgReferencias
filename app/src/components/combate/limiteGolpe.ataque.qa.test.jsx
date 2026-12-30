import React from 'react';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import { AtaqueDanoCustomizado } from './AtaqueSubComponents';
import useStore from '../../stores/useStore';
import { enviarParaFeed, aplicarDanoDireto, salvarCamposPersonagem } from '../../services/firebase-sync';
import { calcularDano } from '../../core/engine';
import { fatorVidaCombate } from '../../core/vidaCombate';

// QA - limite por alvo do bonus de Poder das Classes (ataque em area) e Formula Livre.
vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularDano: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));
vi.mock('../../core/disputaPoder', async (importOriginal) => {
    const real = await importOriginal();
    const { getFatorPoderDoGolpe } = await import('../../core/classesMecanicas');
    return { ...real, getPoderParaDisputa: vi.fn((f, d, golpe) => (f && f.__poder !== undefined ? f.__poder * (golpe ? getFatorPoderDoGolpe(f, golpe).fator : 1) : null)) };
});

let mockState; let probe;
function Harness() { probe = useAtaqueForm(); return null; }
const VIDA = 1000000000; // bruta (1.000.000 na tela)
const stat = (v) => ({ base: v, atual: v, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const npc = (poder, extra = {}) => ({ __poder: poder, tipoPersonagem: 'npc', bio: { mesa: 'npc' }, vida: stat(VIDA), poderes: [], inventario: [], passivas: [], ...extra });

function montar({ personagens, alvo = null, alvosArea = null, ocultacao = 50, classe = 'assassin', cenario = { zonas: [] }, formulasSalvas, ui = false }) {
    const minhaFicha = {
        __poder: 1000, bio: { classe }, ocultacaoPoder: ocultacao, poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {},
        mana: stat(100000), vida: stat(VIDA), ...(formulasSalvas ? { ataqueConfig: { formulasSalvas } } : {}),
    };
    mockState = {
        minhaFicha, meuNome: 'Heroi', personagens, divisorPoderMesa: 1,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque',
        feedCombate: alvosArea ? [{ tipo: 'acerto', nome: 'Heroi', alvosArea, areaEf: 3 }] : [],
        alvoSelecionado: alvo, ignorarTravaAcerto: true, setIgnorarTravaAcerto: vi.fn(), cenario,
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    useStore.getState = () => mockState;
    render(<AtaqueFormProvider><Harness />{ui ? <AtaqueDanoCustomizado /> : null}</AtaqueFormProvider>);
}
const feed = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(e => e.tipo === 'dano').at(-1);
// Quanto saiu da Vida (na escala da tela) de cada alvo.
const perdas = () => Object.fromEntries(aplicarDanoDireto.mock.calls.map(([n, novo]) => [n, (VIDA - novo) / 1000]));

beforeEach(() => {
    vi.clearAllMocks(); window.alert = vi.fn();
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
});
afterEach(() => cleanup());

const quatro = () => ({ Igual: npc(1000), Triplo: npc(3000), Dez: npc(10000), Vinte: npc(20000) });
const area = () => Object.keys(quatro()).map(n => ({ nome: n, acertou: true, alvoId: `pj:${n}` }));

describe('Ataque em area do Assassin: o limite vale alvo por alvo', () => {
    it('ocultado: 1,5x / 1,5x / 1x / 0 do dano', () => {
        montar({ personagens: quatro(), alvosArea: area() });
        act(() => { probe.rolarDano(); });
        const p = perdas();
        expect(p.Igual).toBe(1500);
        expect(p.Triplo).toBe(1500);
        expect(p.Dez).toBe(1000);
        expect(p.Vinte || 0).toBe(0);
        expect(feed().alvosSemDano).toEqual(['Vinte']);
        expect(feed().limitePoder).toEqual({ fator: 10, limite: 1.5 });
        expect(feed().poderAtacante).toBe(10000);
        expect(feed().detalheDisputa).toContain('Igual: 1.500');
        expect(feed().detalheDisputa).toContain('Dez: 1.000');
    });
    it('sem ocultacao: sem bonus e sem limitePoder no Feed', () => {
        montar({ personagens: { ...quatro(), Fraco: npc(500) }, alvosArea: [...area(), { nome: 'Fraco', acertou: true, alvoId: 'pj:Fraco' }], ocultacao: 0 });
        act(() => { probe.rolarDano(); });
        const p = perdas();
        expect(p.Igual).toBe(1000);
        expect(p.Triplo || 0).toBe(0);
        expect(p.Fraco).toBe(2000); // sem limite: 2x o Poder do alvo = dobro
        expect('limitePoder' in feed()).toBe(false);
    });
    it('alvo unico: o mesmo limite, e a previa (disputaAlvo) tambem', () => {
        montar({ personagens: quatro(), alvo: 'pj:Igual' });
        expect(probe.disputaAlvo.fator).toBe(1.5);
        act(() => { probe.rolarDano(); });
        expect(feed().danoAplicado).toBe(1500);
    });
});

describe('Formula Livre', () => {
    it('o Assassin tambem tem o limite e manda limitePoder no Feed', () => {
        montar({ personagens: quatro(), alvo: 'pj:Igual' });
        act(() => { probe.rolarDanoCustomizado('1000'); });
        expect(feed()).toMatchObject({ dano: 1000, danoAplicado: 1500, limitePoder: { fator: 10, limite: 1.5 } });
    });
    it('Vida de Combate no alvo: 5000 sao 5000 pontos, convertidos na barra como num ataque comum', () => {
        const cenario = { zonas: [], vidaCombate: { ativa: true, golpeReferencia: 4000, golpes: 20, vidaMediana: 1000000 } };
        const alvo = { Goblin: npc(1000, { vidaCombate: { modo: 'sim' } }) };
        const fator = fatorVidaCombate(alvo.Goblin, cenario);
        expect(fator).toBeGreaterThan(1);
        montar({ personagens: alvo, alvo: 'pj:Goblin', cenario, classe: '' });
        act(() => { probe.rolarDanoCustomizado('5000'); });
        expect(feed()).toMatchObject({ dano: 5000, danoAplicado: 5000, fatorVida: 1, danoNaBarra: Math.floor(Math.round(5000 * fator)) });
        expect(perdas().Goblin).toBe(Math.round(5000 * fator));
        const livre = perdas().Goblin;
        vi.clearAllMocks();
        calcularDano.mockReturnValue({ dano: 5000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
        act(() => { probe.rolarDano(); });
        expect(perdas().Goblin).toBe(livre);
    });
    it('escudo absorve o numero rolado', () => {
        const alvo = { Goblin: npc(1000, { escudos: [{ id: 'e', nome: 'Domo', valor: 3000, tipo: 'escudo' }] }) };
        montar({ personagens: alvo, alvo: 'pj:Goblin', classe: '' });
        act(() => { probe.rolarDanoCustomizado('5000'); });
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Goblin', { escudos: null });
        expect(perdas().Goblin).toBe(2000);
    });
    it('formula salva: rola o numero puro; com a caixa, proporcional so uma vez', () => {
        montar({ personagens: { Goblin: npc(1000) }, alvo: 'pj:Goblin', classe: '', formulasSalvas: [{ id: 1, versao: 2, nome: 'Golpao', formula: '10', letalidade: 0 }], ui: true });
        const caixa = () => screen.getByRole('checkbox', { name: /Proporcional à Vida do alvo/ });
        const rolarSalva = () => fireEvent.click(screen.getByRole('button', { name: /▶ Golpao/ }));
        expect(caixa().checked).toBe(false);
        rolarSalva();
        expect(feed()).toMatchObject({ danoAplicado: 10, fatorVida: 1 });
        fireEvent.click(caixa());
        expect(caixa().checked).toBe(true);
        rolarSalva();
        expect(feed().fatorVida).toBeGreaterThan(1000); // 1 ponto = 0,5% da Vida
        expect(feed().danoAplicado).toBe(10 * feed().fatorVida);
        expect(caixa().checked).toBe(false);
        rolarSalva();
        expect(feed().danoAplicado).toBe(10);
    });
    it('a caixa pode ser desmarcada antes de rolar (botao ROLAR)', () => {
        montar({ personagens: { Goblin: npc(1000) }, alvo: 'pj:Goblin', classe: '', ui: true });
        const caixa = screen.getByRole('checkbox', { name: /Proporcional à Vida do alvo/ });
        fireEvent.click(caixa); fireEvent.click(caixa);
        fireEvent.change(screen.getByLabelText('Fórmula customizada'), { target: { value: '7' } });
        fireEvent.click(screen.getByRole('button', { name: /ROLAR/ }));
        expect(feed().danoAplicado).toBe(7);
    });
});
