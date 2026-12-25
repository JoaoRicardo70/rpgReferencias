import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useAurasNoChao, { ESPERA_CO_MESTRE_AURA_MS } from './useAurasNoChao';
import { enviarParaFeed, salvarFirebaseImediato, salvarFichaAlvoImediato } from '../services/firebase-sync';
import { aplicarAuraAoAbrir } from '../services/auraTurno';

vi.mock('../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
}));
vi.mock('../services/auraTurno', () => ({ aplicarAuraAoAbrir: vi.fn() }));

const area = (extra = {}) => ({ raio: 2, alvos: 'inimigos', fixa: true, efeitos: { dano: { valor: '10' } }, ...extra });
const item = (aura = area(), extra = {}) => ({ id: 'a1', nome: 'Bolha', ativa: true, auraTurno: aura, efeitos: [], ...extra });
const ficha = (x, y, extra = {}) => ({ bio: {}, posicoes: { c1: { x, y, z: 0 } }, poderes: [], ...extra });
const npc = (x, y, extra = {}) => ficha(x, y, { isNPC: true, ...extra });
const cenario = (extra = {}) => ({ ativa: 'c1', lista: { c1: { escala: 1.5 } }, ...extra });
const combate = (rodada) => cenario({ combates: { c1: { ativo: true, rodada } } });
const meu = () => useStore.getState().minhaFicha.poderes[0];
const npcItem = () => useStore.getState().personagens.Goblin.poderes[0];
const textos = () => enviarParaFeed.mock.calls.map(c => c[0].texto);
const avisos = () => useStore.getState().avisosAcao;

function preparar({ minha = ficha(5, 5, { poderes: [item()] }), personagens = {}, isMestre = false, cena = cenario(), alvo = null, user = 'u1', criador = 'u1', esperando = false } = {}) {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: minha, personagens, cenario: cena, isMestre, userLogado: user, mesaCriador: criador, alvoSelecionado: alvo, avisosAcao: [], esperandoCenario: esperando });
}
const usar = () => renderHook(() => useAurasNoChao(), { wrapper: React.StrictMode });
const mudar = (estado) => act(() => { useStore.setState(estado); });

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('useAurasNoChao: abrir', () => {
    it('grava o lugar uma vez so (StrictMode, re-render)', () => {
        preparar();
        const { rerender } = usar();
        const chao = meu().auraNoChao;
        expect(chao).toMatchObject({ cenaId: 'c1', x: 5, y: 5, z: 0, rodada: 0 });
        expect(chao).not.toHaveProperty('turnos');
        expect(chao).not.toHaveProperty('controlador');
        rerender(); rerender();
        mudar({ personagens: { Outro: ficha(1, 1) } });
        expect(meu().auraNoChao).toEqual(chao);
        expect(textos()).toEqual(['📍 Heroi abriu Bolha: área de 2 casa(s).']);
        expect(salvarFirebaseImediato).toHaveBeenCalled();
    });
    it('copia remota antiga sem o lugar devolve o mesmo, sem novo aviso nem novo dano', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item(area({ aoAbrir: true }))] }) });
        usar();
        const chao = meu().auraNoChao;
        mudar({ minhaFicha: ficha(9, 9, { poderes: [item(area({ aoAbrir: true }))] }) });
        expect(meu().auraNoChao).toEqual(chao);
        expect(textos()).toHaveLength(1);
        expect(aplicarAuraAoAbrir).toHaveBeenCalledTimes(1);
    });
    it('aoAbrir age uma vez com o lugar gravado', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item(area({ aoAbrir: true }))] }) });
        const { rerender } = usar(); rerender();
        expect(aplicarAuraAoAbrir).toHaveBeenCalledTimes(1);
        expect(aplicarAuraAoAbrir.mock.calls[0][0]).toBe('Heroi');
        expect(aplicarAuraAoAbrir.mock.calls[0][1].auraNoChao).toMatchObject({ x: 5, y: 5 });
    });
    it('sem aoAbrir nao age', () => { preparar(); usar(); expect(aplicarAuraAoAbrir).not.toHaveBeenCalled(); });
    it('grava as rodadas roladas e a rodada atual', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item(area({ turnos: 3 }))] }), cena: combate(2) });
        usar();
        expect(meu().auraNoChao).toMatchObject({ rodada: 2, turnos: 3 });
        expect(textos()[0]).toContain('por 3 rodada(s)');
    });
    it('no alvo: auraAlvo anotado vence o alvoSelecionado', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item(area({ onde: 'alvo' }), { auraAlvo: 'Goblin' })] }), personagens: { Goblin: npc(8, 8), Vilao: npc(2, 2) }, alvo: 'pj:Vilao' });
        usar();
        expect(meu().auraNoChao).toMatchObject({ x: 8, y: 8 });
    });
    it('no alvo sem anotacao usa o alvoSelecionado na minha ficha', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item(area({ onde: 'alvo' }))] }), personagens: { Vilao: npc(2, 2) }, alvo: 'pj:Vilao' });
        usar();
        expect(meu().auraNoChao).toMatchObject({ x: 2, y: 2 });
    });
    it.each([
        ['alvo noutra cena', { Vilao: { bio: {}, posicoes: {}, posicao: { x: 2, y: 2, cenaId: 'c2' } } }, 'pj:Vilao'],
        ['alvo sem posicao', { Vilao: { bio: {} } }, 'pj:Vilao'],
        ['alvo inexistente', {}, 'pj:Ninguem'],
        ['sem alvo', {}, null],
    ])('no alvo, %s: abre onde estou', (_n, personagens, alvo) => {
        preparar({ minha: ficha(5, 5, { poderes: [item(area({ onde: 'alvo' }))] }), personagens, alvo });
        usar();
        expect(meu().auraNoChao).toMatchObject({ x: 5, y: 5 });
    });
    it('onde=eu ignora o alvo', () => {
        preparar({ personagens: { Vilao: npc(2, 2) }, alvo: 'pj:Vilao' });
        usar();
        expect(meu().auraNoChao).toMatchObject({ x: 5, y: 5 });
    });
    it('sem posicao avisa uma vez e nao abre', () => {
        preparar({ minha: { bio: {}, poderes: [item()] } });
        const { rerender } = usar(); rerender();
        mudar({ personagens: { Outro: ficha(1, 1) } });
        expect(meu().auraNoChao).toBeUndefined();
        expect(avisos()).toHaveLength(1);
        expect(avisos()[0].texto).toMatch(/Mapa/);
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('area comum (nao fixa), item desligado: nada', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item(area({ fixa: false })), item(area(), { id: 'a2', ativa: false })] }) });
        usar();
        expect(useStore.getState().minhaFicha.poderes.every(p => !p.auraNoChao)).toBe(true);
        expect(salvarFirebaseImediato).not.toHaveBeenCalled();
    });
    it('Habilidade secreta abre mas nao anuncia', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item(area(), { oculta: true, secreta: true, visibilidade: 'secreta' })] }) });
        usar();
        expect(meu().auraNoChao).toBeTruthy();
        expect(textos()).toEqual([]);
    });
    it('dono oculto nao anuncia', () => {
        preparar({ cena: cenario({ tokensOcultos: ['Heroi'] }) });
        usar();
        expect(meu().auraNoChao).toBeTruthy();
        expect(textos()).toEqual([]);
    });
});

describe('useAurasNoChao: fechar', () => {
    it('desligar limpa o lugar e auraAlvo; religar abre de novo no lugar novo', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item(area({ onde: 'alvo' }), { auraAlvo: 'X' })] }) });
        usar();
        mudar({ minhaFicha: ficha(5, 5, { poderes: [item(area({ onde: 'alvo' }), { ativa: false, auraAlvo: 'X', auraNoChao: meu().auraNoChao })] }) });
        expect(meu()).not.toHaveProperty('auraNoChao');
        expect(meu()).not.toHaveProperty('auraAlvo');
        mudar({ minhaFicha: ficha(9, 9, { poderes: [item()] }) });
        expect(meu().auraNoChao).toMatchObject({ x: 9, y: 9 });
    });
    it('deixou de ter area fixa: o lugar some', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item(area({ fixa: false }), { auraNoChao: { cenaId: 'c1', x: 0, y: 0, z: 0, rodada: 1 } })] }) });
        usar();
        expect(meu()).not.toHaveProperty('auraNoChao');
        expect(meu().ativa).toBe(true);
    });
    it('fim das rodadas desliga e avisa uma vez', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item(area({ turnos: 2 }))] }), cena: combate(3) });
        const { rerender } = usar();
        mudar({ cenario: combate(4) });
        expect(meu().ativa).toBe(true);
        mudar({ cenario: combate(5) });
        rerender();
        expect(meu().ativa).toBe(false);
        expect(meu()).not.toHaveProperty('auraNoChao');
        expect(textos().filter(t => /se desfez/.test(t))).toEqual(['📍 A área de Bolha (Heroi) se desfez.']);
        expect(textos().filter(t => /abriu/.test(t))).toHaveLength(1);
    });
    it('combate encerrado desfaz a area aberta em combate', () => {
        preparar({ minha: ficha(5, 5, { poderes: [item(area({ turnos: 2 }))] }), cena: combate(3) });
        usar();
        mudar({ cenario: cenario() });
        expect(meu().ativa).toBe(false);
    });
    it('esperandoCenario nao abre nem fecha nada', () => {
        const chao = { cenaId: 'c1', x: 0, y: 0, z: 0, em: 1, rodada: 3, turnos: 2 };
        preparar({
            minha: ficha(5, 5, { poderes: [item(area({ turnos: 2 }), { auraNoChao: chao }), item(area(), { id: 'a2' }), item(area(), { id: 'a3', ativa: false, auraNoChao: chao })] }),
            cena: { ativa: 'default', lista: { default: {} } }, esperando: true,
        });
        usar();
        const ps = () => useStore.getState().minhaFicha.poderes;
        expect(ps()[0]).toMatchObject({ ativa: true, auraNoChao: chao });
        expect(ps()[1].auraNoChao).toBeUndefined();
        expect(ps()[2].auraNoChao).toEqual(chao);
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(salvarFirebaseImediato).not.toHaveBeenCalled();
        // chegou o cenario real, ainda na rodada 3: a area sobrevive
        mudar({ cenario: combate(3), esperandoCenario: false });
        expect(ps()[0].ativa).toBe(true);
        expect(ps()[0].auraNoChao).toEqual(chao);
    });
});

describe('useAurasNoChao: NPCs', () => {
    const comNpc = (extra, i = item()) => preparar({ minha: ficha(5, 5), personagens: { Goblin: npc(3, 3, { poderes: [i] }) }, ...extra });
    it('criador da mesa abre na hora e marca o controlador', () => {
        comNpc({ isMestre: true });
        usar();
        expect(npcItem().auraNoChao).toMatchObject({ x: 3, y: 3, controlador: 'u1' });
        expect(salvarFichaAlvoImediato).toHaveBeenCalledWith('Goblin');
        expect(textos()).toHaveLength(1);
    });
    it('jogador comum nao age pelo NPC', () => {
        comNpc({ isMestre: false, user: 'u2' });
        usar();
        expect(npcItem().auraNoChao).toBeUndefined();
    });
    it('Co-Mestre so age depois da espera', () => {
        vi.useFakeTimers();
        comNpc({ isMestre: true, user: 'u2' });
        usar();
        expect(npcItem().auraNoChao).toBeUndefined();
        act(() => { vi.advanceTimersByTime(ESPERA_CO_MESTRE_AURA_MS - 100); });
        expect(npcItem().auraNoChao).toBeUndefined();
        act(() => { vi.advanceTimersByTime(200); });
        expect(npcItem().auraNoChao).toMatchObject({ controlador: 'u2' });
        expect(textos()).toHaveLength(1);
    });
    it('controlador: o Co-Mestre nao fecha a area de outro', () => {
        comNpc({ isMestre: true, user: 'u2', cena: combate(9) }, item(area({ turnos: 1 }), { auraNoChao: { cenaId: 'c1', x: 0, y: 0, z: 0, rodada: 1, turnos: 1, controlador: 'u3' } }));
        usar();
        expect(npcItem().ativa).toBe(true);
        expect(npcItem().auraNoChao.controlador).toBe('u3');
    });
    it('controlador: o criador assume e depois fecha', () => {
        comNpc({ isMestre: true, cena: combate(9) }, item(area({ turnos: 1 }), { auraNoChao: { cenaId: 'c1', x: 0, y: 0, z: 0, rodada: 1, turnos: 1, controlador: 'u3' } }));
        usar();
        expect(npcItem().ativa).toBe(false);
        expect(npcItem().auraNoChao).toBeUndefined();
        expect(textos().filter(t => /se desfez/.test(t))).toHaveLength(1);
    });
});
