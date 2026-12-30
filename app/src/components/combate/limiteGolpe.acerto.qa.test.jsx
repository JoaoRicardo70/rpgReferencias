import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AcertoFormProvider, useAcertoForm } from './AcertoFormContext';
import { MapaFormProvider, useMapaForm } from '../mapa/MapaFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

// QA - o Acerto (aba e Mapa) e o dano da Zona usam o limite do bonus de Classe.
vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../core/engine', async (importOriginal) => ({
    ...(await importOriginal()),
    calcularAcerto: vi.fn(() => ({ acertoTotal: 5, rolagem: '1d20' })),
    calcularCA: vi.fn(() => 12),
}));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarCenarioCompleto: vi.fn(() => Promise.resolve()),
    uploadImagem: vi.fn(), zerarIniciativaGlobal: vi.fn(), aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));
vi.mock('../../core/disputaPoder', async (importOriginal) => {
    const real = await importOriginal();
    const { getFatorPoderDoGolpe } = await import('../../core/classesMecanicas');
    return { ...real, getPoderParaDisputa: vi.fn((f, d, golpe) => (f && f.__poder !== undefined ? f.__poder * (golpe ? getFatorPoderDoGolpe(f, golpe).fator : 1) : null)) };
});

const VIDA = 1e9;
const stat = (v) => ({ base: v, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: v, regeneracao: 0 });
const ficha = (poder, extra = {}) => ({ __poder: poder, iniciativa: 10, posicao: { x: 0, y: 0, z: 0, cenaId: 'default' }, vida: stat(VIDA), combate: {}, dominios: {}, poderes: [], inventario: [], passivas: [], ataquesElementais: [], ...extra });
const assassino = (ocultacao) => ficha(1000, { bio: { classe: 'assassin' }, ocultacaoPoder: ocultacao });
let probe; let state;
const usar = (s) => { state = s; useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state)); useStore.getState = () => state; };
const base = (minha, extra = {}) => ({
    minhaFicha: minha, meuNome: 'Heroi', isMestre: false, divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(minha)), setAbaAtiva: vi.fn(), abaAtiva: 'mapa', feedCombate: [], mesaCriador: 'X',
    personagens: { Goblin: ficha(1000, { tipoPersonagem: 'npc', bio: { mesa: 'npc' } }) }, alvoSelecionado: 'pj:Goblin',
    cenario: { ativa: 'default', combates: { default: { ativo: true, rodada: 1 } }, lista: { default: { nome: 'C', escala: 1.5 } }, turnoAtualIndex: 0, zonas: [] }, ...extra,
});
const acerto = () => enviarParaFeed.mock.calls.map(c => c[0]).find(e => e.tipo === 'acerto').alvosArea[0];

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

// Acerto 5 contra Defesa 12: o bonus sem limite (+10) acertaria; limitado a x1,5 (+2) erra.
describe('Acerto com o bonus de Classe limitado', () => {
    function Aba() { probe = useAcertoForm(); return null; }
    function Mapa() { probe = useMapaForm(); return null; }
    it('aba Acerto: Assassin ocultado erra quem tem o mesmo Poder', () => {
        usar(base(assassino(50)));
        render(<AcertoFormProvider><Aba /></AcertoFormProvider>);
        act(() => { probe.rolarAcerto(); });
        expect(acerto()).toMatchObject({ nome: 'Goblin', acertou: false, defesa: 12, poderAcerto: 'favor' });
    });
    it('Mapa: Assassin ocultado erra quem tem o mesmo Poder', () => {
        usar(base(assassino(50)));
        render(<MapaFormProvider><Mapa /></MapaFormProvider>);
        act(() => { probe.rolarAcertoRapido(); });
        expect(acerto()).toMatchObject({ nome: 'Goblin', acertou: false, defesa: 12, poderAcerto: 'favor' });
    });
    it('controle: sem Classe e com 10x o Poder de verdade, acerta', () => {
        usar(base(ficha(10000)));
        render(<AcertoFormProvider><Aba /></AcertoFormProvider>);
        act(() => { probe.rolarAcerto(); });
        expect(acerto().acertou).toBe(true);
    });
});

describe('Zona de um Caster', () => {
    function Mapa() { probe = useMapaForm(); return null; }
    const entrar = (meuPoder, classe = 'caster') => {
        const minha = { ...ficha(meuPoder), posicao: undefined, posicoes: { default: { x: 0, y: 0, z: 0, cenaId: 'default' } } };
        const zona = { id: 'z1', nome: 'Gelo', cenaId: 'default', conjurador: 'Mago', duracao: 3, danoOriginal: 100, x: 5, y: 5, z: 0, raio: 1 };
        usar(base(minha, { alvoSelecionado: null, personagens: { Mago: ficha(1000, { bio: { classe } }) }, cenario: { ...base(minha).cenario, zonas: [zona] } }));
        render(<MapaFormProvider><Mapa /></MapaFormProvider>);
        act(() => { probe.handleCellClick(5, 5); });
        return (VIDA - minha.vida.atual) / 1000;
    };
    it.each([[1000, 150], [3000, 150], [10000, 100], [20000, 0]])('meu Poder %i: sofro %i', (meu, esperado) => {
        expect(entrar(meu)).toBe(esperado);
    });
    it('conjurador sem Classe: sem bonus', () => {
        expect(entrar(1000, '')).toBe(100);
    });
});
