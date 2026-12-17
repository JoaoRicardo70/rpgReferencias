import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso, salvarCamposPersonagem } from '../../services/firebase-sync';

// QA - etapa 2 da Expansao de Dominio: o bloco de movimento de handleCellClick consulta barreiraNoCaminho.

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
vi.mock('./Tabuleiro3D', () => ({ default: () => <div /> }));
vi.mock('./MapaMundi', () => ({ default: ({ children }) => <div>{children}</div> }));
vi.mock('./MapaVoz', () => ({ MapaSessaoRP: () => null }));

let state;
function mockUseStore(s) {
    state = s;
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
}
const expansaoItem = (tipo = 'fechada', extra = {}) => ({
    id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansao: { tipo },
    expansaoAtiva: { cenaId: 'default', x: 10, y: 10, z: 0, raio: 5, liberados: [], ...extra },
});
const fichaEm = (x, y, extra = {}) => ({
    iniciativa: 0, posicoes: { default: { x, y, z: 0, cenaId: 'default' } }, posicao: { x, y, z: 0, cenaId: 'default' },
    vida: { atual: 100 }, combate: {}, dominios: {}, poderes: [], inventario: [], passivas: [], ...extra,
});
function baseState({ minha, personagens = {}, ...over } = {}) {
    const minhaFicha = minha || fichaEm(14, 10);
    return {
        minhaFicha, meuNome: 'Aliado', personagens, divisorPoderMesa: 1,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), feedCombate: [], isMestre: false, mesaCriador: 'Mestre',
        alvoSelecionado: null, abaAtiva: 'mapa', escolhendoCasa: null, atorCombate: null, adicionarAviso: vi.fn(),
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
        ...over,
    };
}
let probe;
function Harness() { probe = useMapaForm(); return null; }
const montar = (s) => { mockUseStore(s); return render(<MapaFormProvider><Harness /></MapaFormProvider>); };
const chefe = (tipo, extra) => fichaEm(10, 10, { isNPC: true, poderes: [expansaoItem(tipo, extra)] });

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('handleCellClick: barreira de Expansao', () => {
    it('jogador sair de uma Fechada: recusa, nao move, avisa', () => {
        const s = baseState({ personagens: { Chefe: chefe('fechada') } });
        montar(s);
        act(() => { probe.handleCellClick(20, 10); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 14, y: 10 });
        expect(s.updateFicha).not.toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(s.adicionarAviso).toHaveBeenCalledTimes(1);
        expect(s.adicionarAviso.mock.calls[0][0]).toMatch(/barreira da Expansão Dominio impede a saída/);
        expect(s.adicionarAviso.mock.calls[0][1]).toBe('alerta');
    });
    it('jogador entrar numa Fechada: recusa com mensagem de entrada', () => {
        const s = baseState({ minha: fichaEm(20, 10), personagens: { Chefe: chefe('fechada') } });
        montar(s);
        act(() => { probe.handleCellClick(14, 10); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 20, y: 10 });
        expect(s.adicionarAviso.mock.calls[0][0]).toMatch(/impede a entrada/);
    });
    it('movimento dentro da area ou totalmente fora passa', () => {
        const s = baseState({ personagens: { Chefe: chefe('fechada') } });
        montar(s);
        act(() => { probe.handleCellClick(12, 12); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 12, y: 12 });
        const f = baseState({ minha: fichaEm(30, 30), personagens: { Chefe: chefe('fechada') } });
        cleanup(); montar(f);
        act(() => { probe.handleCellClick(31, 31); });
        expect(f.minhaFicha.posicoes.default).toMatchObject({ x: 31, y: 31 });
        expect(f.adicionarAviso).not.toHaveBeenCalled();
    });
    it('Aberta: entrar passa, sair e recusado', () => {
        const s = baseState({ minha: fichaEm(20, 10), personagens: { Chefe: chefe('aberta') } });
        montar(s);
        act(() => { probe.handleCellClick(14, 10); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 14, y: 10 });
        act(() => { probe.handleCellClick(20, 10); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 14, y: 10 });
        expect(s.adicionarAviso).toHaveBeenCalledTimes(1);
    });
    it('o dono atravessa a propria barreira', () => {
        const s = baseState({ minha: fichaEm(14, 10, { poderes: [expansaoItem('fechada')] }), meuNome: 'Aliado' });
        montar(s);
        act(() => { probe.handleCellClick(20, 10); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 20, y: 10 });
        expect(s.adicionarAviso).not.toHaveBeenCalled();
    });
    it('personagem liberado pelo Mestre atravessa', () => {
        const s = baseState({ personagens: { Chefe: chefe('fechada', { liberados: ['Aliado'] }) } });
        montar(s);
        act(() => { probe.handleCellClick(20, 10); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 20, y: 10 });
    });
    it('o proprio Mestre (sem ator) passa livre', () => {
        const s = baseState({ isMestre: true, meuNome: 'Mestre', personagens: { Chefe: chefe('fechada') } });
        montar(s);
        act(() => { probe.handleCellClick(20, 10); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 20, y: 10 });
        expect(s.adicionarAviso).not.toHaveBeenCalled();
    });
    it('Mestre atuando como NPC obedece a barreira', () => {
        const vilao = fichaEm(14, 10, { isNPC: true });
        const s = baseState({ isMestre: true, meuNome: 'Mestre', minha: fichaEm(50, 50), atorCombate: { nome: 'Vilao' }, personagens: { Chefe: chefe('fechada'), Vilao: vilao } });
        montar(s);
        act(() => { probe.handleCellClick(20, 10); });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(s.adicionarAviso).toHaveBeenCalledTimes(1);
    });
    it('Mestre atuando como NPC: movimento permitido grava a posicao do NPC', () => {
        const vilao = fichaEm(14, 10, { isNPC: true });
        const s = baseState({ isMestre: true, meuNome: 'Mestre', minha: fichaEm(50, 50), atorCombate: { nome: 'Vilao' }, personagens: { Chefe: chefe('fechada'), Vilao: vilao } });
        montar(s);
        act(() => { probe.handleCellClick(12, 12); });
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        expect(salvarCamposPersonagem.mock.calls[0][0]).toBe('Vilao');
    });
    it('Mestre atuando como o dono do dominio: passa', () => {
        const s = baseState({ isMestre: true, meuNome: 'Mestre', minha: fichaEm(50, 50), atorCombate: { nome: 'Chefe' }, personagens: { Chefe: chefe('fechada') } });
        montar(s);
        act(() => { probe.handleCellClick(20, 10); });
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
    });
    it('o aviso nao se repete em menos de 3 segundos', () => {
        const s = baseState({ personagens: { Chefe: chefe('fechada') } });
        montar(s);
        act(() => { probe.handleCellClick(20, 10); });
        act(() => { probe.handleCellClick(21, 10); });
        act(() => { probe.handleCellClick(20, 11); });
        expect(s.adicionarAviso).toHaveBeenCalledTimes(1);
        const t = Date.now();
        const spy = vi.spyOn(Date, 'now').mockReturnValue(t + 3500);
        act(() => { probe.handleCellClick(20, 10); });
        expect(s.adicionarAviso).toHaveBeenCalledTimes(2);
        spy.mockRestore();
    });
    it('Expansao de outra cena ou desligada nao barra', () => {
        const outraCena = chefe('fechada', { cenaId: 'outra' });
        const s = baseState({ personagens: { Chefe: outraCena } });
        montar(s);
        act(() => { probe.handleCellClick(20, 10); });
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 20, y: 10 });
        const desl = chefe('fechada'); desl.poderes[0].ativa = false;
        const s2 = baseState({ personagens: { Chefe: desl } });
        cleanup(); montar(s2);
        act(() => { probe.handleCellClick(20, 10); });
        expect(s2.minhaFicha.posicoes.default).toMatchObject({ x: 20, y: 10 });
    });
    it('sem posicao anterior na cena: nao quebra e nao barra', () => {
        const s = baseState({ minha: { ...fichaEm(14, 10), posicoes: {}, posicao: undefined }, personagens: { Chefe: chefe('fechada') } });
        montar(s);
        expect(() => act(() => { probe.handleCellClick(20, 10); })).not.toThrow();
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 20, y: 10 });
    });
    it('sem adicionarAviso no store nao quebra a recusa', () => {
        const s = baseState({ personagens: { Chefe: chefe('fechada') } });
        delete s.adicionarAviso;
        montar(s);
        expect(() => act(() => { probe.handleCellClick(20, 10); })).not.toThrow();
        expect(s.minhaFicha.posicoes.default).toMatchObject({ x: 14, y: 10 });
    });
});
