import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import { MapaVisao } from './MapaGrelha';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso, salvarFirebaseImediato, salvarCamposPersonagem } from '../../services/firebase-sync';
import { INTERVALO_DO_PASSO_NPC } from '../../core/teclado3D';

// QA - passo do teclado do 3D: moverPorTeclado(x, y, z) / handleCellClick(x, y, zForcado) / movendoNpc / MapaGrelha.

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    enviarParaFeed: vi.fn(),
    salvarCamposPersonagem: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    salvarCenarioCompleto: vi.fn(() => Promise.resolve()),
    zerarIniciativaGlobal: vi.fn(),
    aplicarDanoDireto: vi.fn(),
    aplicarFadigaDireta: vi.fn(),
    aplicarElementoDireto: vi.fn(),
    aplicarElementoNivelDireto: vi.fn(),
}));
vi.mock('../../App', async () => {
    const { createContext } = await import('react');
    return { VoiceContext: createContext(null) };
});
const g = vi.hoisted(() => ({ tab: [] }));
vi.mock('./Tabuleiro3D', () => ({ default: (p) => { g.tab.push(p); return <div data-testid="tab3d" />; } }));
vi.mock('./MapaMundi', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./MapaVoz', () => ({ MapaSessaoRP: () => null }));

let state;
function mockUseStore(s) {
    state = s;
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
}
function baseState(over = {}) {
    const minhaFicha = over.minhaFicha || {
        iniciativa: 0, posicoes: { default: { x: 2, y: 2, z: 0, cenaId: 'default' } }, posicao: { x: 2, y: 2, z: 0, cenaId: 'default' },
        vida: { atual: 100 }, combate: {}, dominios: {}, poderes: [], inventario: [], passivas: [],
    };
    const s = {
        minhaFicha, meuNome: 'Heroi', personagens: {}, divisorPoderMesa: 1,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), feedCombate: [], isMestre: false, mesaCriador: 'Mestre',
        alvoSelecionado: null, abaAtiva: 'mapa', escolhendoCasa: null, atorCombate: null,
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
        ...over,
    };
    return s;
}
let probe;
function Harness() { probe = useMapaForm(); return null; }
const montar = (s, children = null) => { mockUseStore(s); g.tab.length = 0; return render(<MapaFormProvider><Harness />{children}</MapaFormProvider>); };

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); vi.useRealTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('handleCellClick(x, y, zForcado)', () => {
    it('sem zForcado usa o campo Z; com zForcado usa o dele (arredondado)', () => {
        const s = baseState(); montar(s);
        act(() => { probe.setAltitudeInput('7'); });
        act(() => { probe.handleCellClick(3, 3); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 3, y: 3, z: 7 });
        act(() => { probe.handleCellClick(4, 4, 3.6); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 4, y: 4, z: 4 });
        expect(s.minhaFicha.posicao).toMatchObject({ x: 4, y: 4, z: 4 });
    });
    it('zForcado 0 vale (não cai no campo Z)', () => {
        const s = baseState(); montar(s);
        act(() => { probe.setAltitudeInput('9'); });
        act(() => { probe.handleCellClick(4, 4, 0); });
        expect(s.minhaFicha.posicoes.default.z).toBe(0);
    });
    it.each([[NaN], [undefined], ['3'], [null], [Infinity]])('zForcado %j não finito cai no campo Z', (zf) => {
        const s = baseState(); montar(s);
        act(() => { probe.setAltitudeInput('5'); });
        act(() => { probe.handleCellClick(4, 4, zf); });
        expect(s.minhaFicha.posicoes.default.z).toBe(5);
    });
});

describe('moverPorTeclado - ficha própria', () => {
    it('move direto (sem barra), grava a posição, limpa o pendente e salva no servidor na hora', () => {
        const s = baseState(); montar(s);
        act(() => { probe.pedirMovimento(9, 9); });
        expect(probe.movimentoPendente).toEqual({ x: 9, y: 9 });
        act(() => { probe.moverPorTeclado(5, 6, 4); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 5, y: 6, z: 4, cenaId: 'default' });
        expect(probe.movimentoPendente).toBeNull();
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(salvarFirebaseImediato).toHaveBeenCalledTimes(1);
    });
    it('z ausente/ inválido vira 0, não o campo Z', () => {
        const s = baseState(); montar(s);
        act(() => { probe.setAltitudeInput('8'); });
        act(() => { probe.moverPorTeclado(5, 6); });
        expect(s.minhaFicha.posicoes.default.z).toBe(0);
        act(() => { probe.moverPorTeclado(5, 7, NaN); });
        expect(s.minhaFicha.posicoes.default.z).toBe(0);
    });
    it('x ou y inválidos: ignora', () => {
        const s = baseState(); montar(s);
        act(() => { probe.moverPorTeclado(NaN, 1, 0); });
        act(() => { probe.moverPorTeclado(1, undefined, 0); });
        act(() => { probe.moverPorTeclado('a', 1, 0); });
        expect(s.updateFicha).not.toHaveBeenCalled();
        expect(salvarFirebaseImediato).not.toHaveBeenCalled();
    });
    it('salvarFirebaseImediato no máximo 1x por segundo', () => {
        vi.useFakeTimers(); vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
        const s = baseState(); montar(s);
        act(() => { probe.moverPorTeclado(3, 2, 0); });
        expect(salvarFirebaseImediato).toHaveBeenCalledTimes(1);
        vi.setSystemTime(Date.now() + 300);
        act(() => { probe.moverPorTeclado(3, 3, 0); });
        vi.setSystemTime(Date.now() + 300);
        act(() => { probe.moverPorTeclado(3, 4, 0); });
        expect(salvarFirebaseImediato).toHaveBeenCalledTimes(1);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(3); // o debounce normal sempre é pedido
        vi.setSystemTime(Date.now() + 500); // 1100 ms depois do primeiro
        act(() => { probe.moverPorTeclado(3, 5, 0); });
        expect(salvarFirebaseImediato).toHaveBeenCalledTimes(2);
        vi.setSystemTime(Date.now() + 999);
        act(() => { probe.moverPorTeclado(3, 6, 0); });
        expect(salvarFirebaseImediato).toHaveBeenCalledTimes(2);
        vi.setSystemTime(Date.now() + 1);
        act(() => { probe.moverPorTeclado(3, 7, 0); });
        expect(salvarFirebaseImediato).toHaveBeenCalledTimes(3);
    });
    it('falha do salvamento imediato não vira erro (o debounce tenta de novo)', async () => {
        salvarFirebaseImediato.mockImplementationOnce(() => Promise.reject(new Error('rede')));
        const s = baseState(); montar(s);
        act(() => { probe.moverPorTeclado(3, 2, 0); });
        await act(async () => { await Promise.resolve(); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 3, y: 2 });
    });
    it('conta quadrados do turno em combate (movimento normal): 1 passo = 1 quadrado', () => {
        const minhaFicha = { iniciativa: 10, posicoes: { default: { x: 2, y: 2, z: 0, cenaId: 'default' } }, posicao: { x: 2, y: 2, z: 0, cenaId: 'default' }, vida: { atual: 1 }, combate: {}, dominios: {}, poderes: [], inventario: [], passivas: [] };
        const s = baseState({ minhaFicha }); montar(s);
        act(() => { probe.moverPorTeclado(3, 2, 0); });
        expect(minhaFicha.combate.quadradosNoTurno).toBe(1);
        act(() => { probe.moverPorTeclado(3, 2, 2); }); // só subir 2 m (escala 1,5) também conta
        expect(minhaFicha.combate.quadradosNoTurno).toBe(2);
    });
});

describe('moverPorTeclado - Mestre escolhendo casa de ilusão', () => {
    it('Mestre com escolhendoCasa: ignora (nada move, nada salva)', () => {
        const s = baseState({ isMestre: true, escolhendoCasa: { tipo: 'ilusao' } });
        montar(s);
        act(() => { probe.moverPorTeclado(5, 6, 0); });
        expect(s.updateFicha).not.toHaveBeenCalled();
        expect(salvarFirebaseImediato).not.toHaveBeenCalled();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('Mestre sem escolhendoCasa: move normal', () => {
        const s = baseState({ isMestre: true });
        montar(s);
        act(() => { probe.moverPorTeclado(5, 6, 0); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 5, y: 6 });
    });
    it('Jogador com escolhendoCasa (não deveria existir): não é bloqueado', () => {
        const s = baseState({ isMestre: false, escolhendoCasa: { tipo: 'ilusao' } });
        montar(s);
        act(() => { probe.moverPorTeclado(5, 6, 0); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 5, y: 6 });
    });
    it('lê escolhendoCasa na hora (pode mudar sem remontar)', () => {
        const s = baseState({ isMestre: true });
        montar(s);
        s.escolhendoCasa = { tipo: 'ilusao' };
        act(() => { probe.moverPorTeclado(5, 6, 0); });
        expect(s.updateFicha).not.toHaveBeenCalled();
        s.escolhendoCasa = null;
        act(() => { probe.moverPorTeclado(5, 6, 0); });
        expect(s.updateFicha).toHaveBeenCalledTimes(1);
    });
});

describe('moverPorTeclado - NPC em que o Mestre atua', () => {
    const npc = () => ({ isNPC: true, posicao: { x: 1, y: 1, z: 0, cenaId: 'default' }, posicoes: { default: { x: 1, y: 1, z: 0, cenaId: 'default' } }, vida: { atual: 1 }, combate: {}, poderes: [], inventario: [], passivas: [], dominios: {} });
    const comAtor = () => baseState({ isMestre: true, personagens: { Toga: npc() }, atorCombate: { nome: 'Toga' } });
    it('movendoNpc é true com ator e false sem', () => {
        montar(comAtor());
        expect(probe.movendoNpc).toBe(true);
        cleanup();
        montar(baseState());
        expect(probe.movendoNpc).toBe(false);
    });
    it('grava só os campos de posição do NPC, a cada passo, sem salvarFirebaseImediato nem mexer na ficha do Mestre', () => {
        const s = comAtor(); montar(s);
        act(() => { probe.moverPorTeclado(5, 6, 2); });
        act(() => { probe.moverPorTeclado(5, 7, 2); });
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(2);
        const [nome, campos] = salvarCamposPersonagem.mock.calls[0];
        expect(nome).toBe('Toga');
        expect(campos['posicoes/default']).toEqual({ x: 5, y: 6, z: 2, cenaId: 'default' });
        expect(salvarFirebaseImediato).not.toHaveBeenCalled();
        expect(s.updateFicha).not.toHaveBeenCalled();
    });
    it('NPC + escolhendoCasa (Mestre): também ignora', () => {
        const s = comAtor(); s.escolhendoCasa = { tipo: 'ilusao' };
        montar(s);
        act(() => { probe.moverPorTeclado(5, 6, 0); });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
});

describe('moverPorTeclado - valor de retorno (aceitou ou não)', () => {
    it('true num movimento normal', () => {
        const s = baseState(); montar(s);
        let r; act(() => { r = probe.moverPorTeclado(5, 6, 0); });
        expect(r).toBe(true);
    });
    it('true também para NPC em que o Mestre atua', () => {
        const npc = { isNPC: true, posicao: { x: 1, y: 1, z: 0, cenaId: 'default' }, posicoes: { default: { x: 1, y: 1, z: 0, cenaId: 'default' } }, vida: { atual: 1 }, combate: {}, poderes: [], inventario: [], passivas: [], dominios: {} };
        const s = baseState({ isMestre: true, personagens: { Toga: npc }, atorCombate: { nome: 'Toga' } }); montar(s);
        let r; act(() => { r = probe.moverPorTeclado(5, 6, 0); });
        expect(r).toBe(true);
    });
    it.each([[NaN, 1], [1, undefined], ['a', 1], [Infinity, 1], [1, NaN]])('coordenadas inválidas (%j, %j): false', (x, y) => {
        const s = baseState(); montar(s);
        let r; act(() => { r = probe.moverPorTeclado(x, y, 0); });
        expect(r).toBe(false);
        expect(s.updateFicha).not.toHaveBeenCalled();
    });
    it('Mestre escolhendo casa: false', () => {
        const s = baseState({ isMestre: true, escolhendoCasa: { tipo: 'ilusao' } }); montar(s);
        let r; act(() => { r = probe.moverPorTeclado(5, 6, 0); });
        expect(r).toBe(false);
        expect(s.updateFicha).not.toHaveBeenCalled();
    });
    it('Jogador com escolhendoCasa não é bloqueado: true', () => {
        const s = baseState({ isMestre: false, escolhendoCasa: { tipo: 'ilusao' } }); montar(s);
        let r; act(() => { r = probe.moverPorTeclado(5, 6, 0); });
        expect(r).toBe(true);
    });
    it('recusado: não mexe na ficha nem salva', () => {
        const s = baseState({ isMestre: true, escolhendoCasa: { tipo: 'ilusao' } }); montar(s);
        act(() => { probe.moverPorTeclado(5, 6, 0); });
        expect(salvarFirebaseImediato).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});

describe('MapaGrelha (visão 3D) passa o teclado ao Tabuleiro3D', () => {
    const entrar3D = () => { act(() => { probe.setModo3D(true); }); };
    it('moverPorTeclado do contexto e intervalo padrão (undefined) para a própria ficha', () => {
        montar(baseState(), <MapaVisao />);
        entrar3D();
        const p = g.tab.at(-1);
        expect(p).toBeTruthy();
        expect(p.moverPorTeclado).toBe(probe.moverPorTeclado);
        expect(p.intervaloDoTeclado).toBeUndefined();
    });
    it('com NPC: intervalo 0,5 s', () => {
        const s = baseState({ isMestre: true, personagens: { Toga: { isNPC: true, posicoes: { default: { x: 1, y: 1, z: 0 } }, vida: { atual: 1 } } }, atorCombate: { nome: 'Toga' } });
        montar(s, <MapaVisao />);
        entrar3D();
        expect(g.tab.at(-1).intervaloDoTeclado).toBe(INTERVALO_DO_PASSO_NPC);
        expect(INTERVALO_DO_PASSO_NPC).toBe(0.5);
    });
    it('o passo repassado chega na ficha pelo contexto', () => {
        const s = baseState();
        montar(s, <MapaVisao />);
        entrar3D();
        act(() => { g.tab.at(-1).moverPorTeclado(6, 6, 2); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 6, y: 6, z: 2 });
    });
});
