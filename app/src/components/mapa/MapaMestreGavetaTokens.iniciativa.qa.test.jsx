import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaMestreGavetaTokens } from './MapaFerramentasMestre';
import { useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import { salvarCenarioCompleto, salvarCamposPersonagem, enviarParaFeed } from '../../services/firebase-sync';
import { criarPersonagemNaMesa } from '../../services/midia-sync';
import { FAMILIA_SEM_CLA } from '../../core/gavetaNpc';

// ---------------------------------------------------------------------------
// QA — Gaveta de Tokens: "🎲 Já rola iniciativa" (padrão = combate iniciado), iniciativa gravada ao colocar,
// cópias criadas em paralelo e a linha do Feed (nunca para quem entra oculto ou já estava oculto).
// Mesmo padrão de mock de MapaMestreGavetaTokens.test.jsx.
// ---------------------------------------------------------------------------

vi.mock('./MapaFormContext', () => ({ useMapaForm: vi.fn() }));
vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarCenarioCompleto: vi.fn(() => Promise.resolve()),
    enviarParaFeed: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarCamposPersonagem: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('../../services/midia-sync', () => ({ criarPersonagemNaMesa: vi.fn(() => Promise.resolve(true)) }));

function mockUseStore(state) {
    useStore.mockImplementation((selector) => (typeof selector === 'function' ? selector(state) : state));
    useStore.getState = () => state;
}
const npc = (extra = {}) => ({ isNPC: true, bio: {}, poderes: [], inventario: [], passivas: [], combate: {}, dominios: {}, ...extra });
const mesa = () => ({
    Goblin: npc({ bio: { afiliacao: 'Tribo Verde' } }),
    Lobo: npc({ iniciativa: 14, condicoes: [{ id: 'sangrando', stacks: 1 }] }),
});
function configurar(ctx = {}, cenario = { ativa: 'cena_x', lista: {}, tokensOcultos: [] }) {
    mockUseStore({ divisorPoderMesa: 1, cenario });
    useMapaForm.mockReturnValue({ isMestre: true, isModoRP: false, mestreVendoRP: false, jogadores: mesa(), cenaRenderId: 'cena_x', ...ctx });
}
const checkOculto = () => screen.getByText(/Entrar oculto/).querySelector('input');
const checkIniciativa = () => screen.getByText(/Já rola iniciativa/).querySelector('input');
const linha = (nome) => { fireEvent.click(screen.getByText(nome === 'Lobo' ? FAMILIA_SEM_CLA : 'Tribo Verde', { exact: false }).closest('button')); return screen.getByText(nome).closest('.gaveta-npc'); };
const textosFeed = () => enviarParaFeed.mock.calls.map(c => c[0].texto);
const dado = (v) => vi.spyOn(Math, 'random').mockReturnValue((v - 0.5) / 20);

beforeEach(() => {
    vi.clearAllMocks();
    // clearAllMocks não desfaz mockImplementation: cada teste começa com a criação que dá certo na hora.
    criarPersonagemNaMesa.mockReset();
    criarPersonagemNaMesa.mockImplementation(() => Promise.resolve(true));
    vi.spyOn(Date, 'now').mockReturnValue(1700000000000);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Gaveta — "🎲 Já rola iniciativa": valor padrão', () => {
    it('desmarcado sem combate iniciado', () => {
        configurar({ combateAtivo: false });
        render(<MapaMestreGavetaTokens />);
        expect(checkIniciativa().checked).toBe(false);
    });
    it('desmarcado com combateAtivo ausente', () => {
        configurar();
        render(<MapaMestreGavetaTokens />);
        expect(checkIniciativa().checked).toBe(false);
    });
    it('marcado com combate iniciado', () => {
        configurar({ combateAtivo: true });
        render(<MapaMestreGavetaTokens />);
        expect(checkIniciativa().checked).toBe(true);
    });
    it('segue o combate até o Mestre escolher; depois a escolha dele vale', () => {
        configurar({ combateAtivo: false });
        const { rerender } = render(<MapaMestreGavetaTokens />);
        configurar({ combateAtivo: true });
        rerender(<MapaMestreGavetaTokens />);
        expect(checkIniciativa().checked).toBe(true);
        fireEvent.click(checkIniciativa());
        expect(checkIniciativa().checked).toBe(false);
        configurar({ combateAtivo: true });
        rerender(<MapaMestreGavetaTokens />);
        expect(checkIniciativa().checked).toBe(false);
    });
});

describe('Gaveta — 🧍 Colocar com iniciativa', () => {
    it('marcado: grava a iniciativa junto com a posição e anuncia no Feed', () => {
        dado(11);
        configurar({ combateAtivo: true });
        render(<MapaMestreGavetaTokens />);
        fireEvent.click(linha('Goblin').querySelector('.gaveta-npc-principal'));
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        const [nome, campos] = salvarCamposPersonagem.mock.calls[0];
        expect(nome).toBe('Goblin');
        expect(campos.iniciativa).toBe(11);
        expect(Object.keys(campos).some(k => k.startsWith('posicoes/cena_x'))).toBe(true);
        expect(textosFeed()).toEqual(['🎲 Iniciativa ao entrar: Goblin 11 = 11']);
    });
    it('desmarcado: só a posição, sem iniciativa e sem Feed', () => {
        configurar({ combateAtivo: false });
        render(<MapaMestreGavetaTokens />);
        fireEvent.click(linha('Goblin').querySelector('.gaveta-npc-principal'));
        expect(salvarCamposPersonagem.mock.calls[0][1].iniciativa).toBeUndefined();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('quem já tem iniciativa (>0) não rola de novo', () => {
        configurar({ combateAtivo: true });
        render(<MapaMestreGavetaTokens />);
        fireEvent.click(linha('Lobo').querySelector('.gaveta-npc-principal'));
        expect(salvarCamposPersonagem.mock.calls[0][1].iniciativa).toBeUndefined();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('"Entrar oculto": rola e grava, mas não vai para o Feed', () => {
        dado(4);
        configurar({ combateAtivo: true });
        render(<MapaMestreGavetaTokens />);
        fireEvent.click(checkOculto());
        fireEvent.click(linha('Goblin').querySelector('.gaveta-npc-principal'));
        expect(salvarCamposPersonagem.mock.calls[0][1].iniciativa).toBe(4);
        expect(salvarCenarioCompleto.mock.calls[0][0].tokensOcultos).toContain('Goblin');
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('NPC que já estava oculto no cenário: não vai para o Feed', () => {
        configurar({ combateAtivo: true }, { ativa: 'cena_x', lista: {}, tokensOcultos: ['Goblin'] });
        render(<MapaMestreGavetaTokens />);
        fireEvent.click(linha('Goblin').querySelector('.gaveta-npc-principal'));
        expect(salvarCamposPersonagem.mock.calls[0][1].iniciativa).toBeGreaterThanOrEqual(1);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
});

describe('Gaveta — + cópia com iniciativa', () => {
    const campoQtd = () => document.querySelector('input[type="number"]');

    it('cada cópia nasce com a própria iniciativa, e o Feed lista todas', async () => {
        const seq = [3, 17, 8];
        let i = 0;
        vi.spyOn(Math, 'random').mockImplementation(() => (seq[i++ % seq.length] - 0.5) / 20);
        configurar({ combateAtivo: true });
        render(<MapaMestreGavetaTokens />);
        fireEvent.change(campoQtd(), { target: { value: '3' } });
        fireEvent.click(linha('Goblin').querySelector('.gaveta-npc-copia'));
        await waitFor(() => expect(enviarParaFeed).toHaveBeenCalledTimes(1));
        const fichas = criarPersonagemNaMesa.mock.calls.map(c => [c[0], c[1].iniciativa]);
        expect(fichas).toEqual([['Goblin (2)', 3], ['Goblin (3)', 17], ['Goblin (4)', 8]]);
        expect(textosFeed()[0]).toBe('🎲 Iniciativa ao entrar: Goblin (2) 3 = 3 · Goblin (3) 17 = 17 · Goblin (4) 8 = 8');
    });
    it('desmarcado: a cópia nasce SEM a iniciativa e sem as condições do original', async () => {
        configurar({ combateAtivo: false });
        render(<MapaMestreGavetaTokens />);
        fireEvent.click(linha('Lobo').querySelector('.gaveta-npc-copia'));
        await waitFor(() => expect(criarPersonagemNaMesa).toHaveBeenCalledTimes(1));
        const copia = criarPersonagemNaMesa.mock.calls[0][1];
        expect(copia.iniciativa).toBeUndefined();
        expect(copia.condicoes).toBeUndefined();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('as cópias são criadas em paralelo (todas pedidas antes de qualquer uma terminar)', async () => {
        const resolvers = [];
        criarPersonagemNaMesa.mockImplementation(() => new Promise((res) => { resolvers.push(res); }));
        configurar({ combateAtivo: true });
        render(<MapaMestreGavetaTokens />);
        fireEvent.change(campoQtd(), { target: { value: '4' } });
        fireEvent.click(linha('Goblin').querySelector('.gaveta-npc-copia'));
        await waitFor(() => expect(criarPersonagemNaMesa).toHaveBeenCalledTimes(4));
        expect(enviarParaFeed).not.toHaveBeenCalled();
        await act(async () => { resolvers.forEach(r => r(true)); });
        await waitFor(() => expect(enviarParaFeed).toHaveBeenCalledTimes(1));
    });
    it('falha parcial: o Feed só cita as cópias criadas', async () => {
        dado(10);
        window.alert = vi.fn();
        criarPersonagemNaMesa.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
        configurar({ combateAtivo: true });
        render(<MapaMestreGavetaTokens />);
        fireEvent.change(campoQtd(), { target: { value: '2' } });
        fireEvent.click(linha('Goblin').querySelector('.gaveta-npc-copia'));
        await waitFor(() => expect(window.alert).toHaveBeenCalled());
        expect(textosFeed()).toEqual(['🎲 Iniciativa ao entrar: Goblin (2) 10 = 10']);
    });
    it('"Entrar oculto": cópias com iniciativa, ocultas e fora do Feed', async () => {
        configurar({ combateAtivo: true });
        render(<MapaMestreGavetaTokens />);
        fireEvent.click(checkOculto());
        fireEvent.change(campoQtd(), { target: { value: '2' } });
        fireEvent.click(linha('Goblin').querySelector('.gaveta-npc-copia'));
        await waitFor(() => expect(salvarCenarioCompleto).toHaveBeenCalledTimes(1));
        expect(salvarCenarioCompleto.mock.calls[0][0].tokensOcultos).toEqual(expect.arrayContaining(['Goblin (2)', 'Goblin (3)']));
        expect(criarPersonagemNaMesa.mock.calls.every(c => c[1].iniciativa >= 1)).toBe(true);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('clique duplo enquanto cria não duplica as cópias', async () => {
        const resolvers = [];
        criarPersonagemNaMesa.mockImplementation(() => new Promise((res) => { resolvers.push(res); }));
        configurar({ combateAtivo: true });
        render(<MapaMestreGavetaTokens />);
        const btn = linha('Goblin').querySelector('.gaveta-npc-copia');
        fireEvent.click(btn);
        fireEvent.click(btn);
        await waitFor(() => expect(criarPersonagemNaMesa).toHaveBeenCalledTimes(1));
        await act(async () => { resolvers.forEach(r => r(true)); });
        expect(criarPersonagemNaMesa).toHaveBeenCalledTimes(1);
    });
});
