import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import { MARCA_FANTASMA } from '../../core/ilusoes';

// Integracao leve: `jogadores` (o que se ve no Mapa) e a visao enganada; `ordemIniciativa` (mecanica de turno) usa as fichas REAIS.
vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), uploadImagem: vi.fn(() => Promise.resolve('x')),
    salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
}));

let storeState;
function mockUseStore(state) {
    storeState = state;
    useStore.mockImplementation((selector) => (typeof selector === 'function' ? selector(storeState) : storeState));
    useStore.getState = () => storeState;
}
const pos = (x, y) => ({ cena1: { x, y, z: 0, cenaId: 'cena1' } });
const fichaDe = (nome, x, y, iniciativa = 10) => ({ nome, bio: { nome }, iniciativa, posicoes: pos(x, y) });
const ilusao = (extra = {}) => ({
    id: 'i1', usuario: 'Itachi', poderId: 'p1', poderNome: 'Tsukuyomi', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1,
    alvos: [{ nome: 'Naruto', estado: 'oculta', cd: 10 }],
    mapa: {
        e1: { id: 'e1', tipo: 'esconder', quem: 'Sakura', cena: 'cena1', criadoEm: 1 },
        e2: { id: 'e2', tipo: 'deslocar', quem: 'Sasuke', cena: 'cena1', x: 20, y: 21, criadoEm: 2 },
        e3: { id: 'e3', tipo: 'fantasma', nome: 'Vulto', imitar: 'Sakura', x: 7, y: 8, cena: 'cena1', criadoEm: 3 },
    },
    ...extra,
});
function estado({ meuNome = 'Naruto', isMestre = false, il = ilusao(), ativa = true } = {}) {
    const personagens = {
        Itachi: { ...fichaDe('Itachi', 1, 1, 0), poderes: [{ id: 'p1', nome: 'Tsukuyomi', ativa }] },
        Naruto: fichaDe('Naruto', 2, 2, 15),
        Sasuke: fichaDe('Sasuke', 3, 3, 12),
        Sakura: fichaDe('Sakura', 4, 4, 9),
    };
    return {
        minhaFicha: personagens[meuNome], meuNome, personagens, updateFicha: vi.fn(), feedCombate: [], isMestre,
        mesaCriador: 'Itachi', alvoSelecionado: null, abaAtiva: 'mapa',
        cenario: { ativa: 'cena1', lista: { cena1: { nome: 'Cena 1' } }, ilusoes: il ? { i1: il } : undefined },
    };
}
let probe;
function Harness() { probe = useMapaForm(); return null; }
const montar = () => render(<MapaFormProvider><Harness /></MapaFormProvider>);

beforeEach(() => { vi.clearAllMocks(); probe = undefined; });
afterEach(cleanup);

describe('MapaFormContext - visao enganada x iniciativa real', () => {
    it('jogador enganado: esconde, desloca e cria figura falsa em `jogadores`', () => {
        mockUseStore(estado());
        montar();
        const j = probe.jogadores;
        expect(j.Sakura).toBeUndefined();
        expect(j.Sasuke.posicoes.cena1).toMatchObject({ x: 20, y: 21 });
        const falsa = j[`Vulto${MARCA_FANTASMA}`];
        expect(falsa).toBeTruthy();
        expect(falsa.posicoes.cena1).toMatchObject({ x: 7, y: 8 });
        expect(falsa.iniciativa).toBeUndefined();
        expect(j.Naruto).toBeTruthy();
    });
    it('ordemIniciativa continua com as fichas REAIS (inclui escondido, posicao real, sem fantasma)', () => {
        mockUseStore(estado());
        montar();
        const nomes = probe.ordemIniciativa.map(o => o.nome);
        expect(nomes).toEqual(['Naruto', 'Sasuke', 'Sakura']);
        expect(nomes.some(n => n.endsWith(MARCA_FANTASMA))).toBe(false);
        const sasuke = probe.ordemIniciativa.find(o => o.nome === 'Sasuke');
        expect(sasuke.ficha.posicoes.cena1).toMatchObject({ x: 3, y: 3 });
    });
    it('Mestre nao e enganado: jogadores = fichas reais', () => {
        mockUseStore(estado({ meuNome: 'Itachi', isMestre: true }));
        montar();
        const j = probe.jogadores;
        expect(Object.keys(j).sort()).toEqual(['Itachi', 'Naruto', 'Sakura', 'Sasuke']);
        expect(j.Sasuke.posicoes.cena1).toMatchObject({ x: 3, y: 3 });
        expect(probe.ordemIniciativa.map(o => o.nome)).toEqual(['Naruto', 'Sasuke', 'Sakura']);
    });
    it('Poder desligado, ou alvo ja livre/pendente: nada muda', () => {
        mockUseStore(estado({ ativa: false }));
        montar();
        expect(probe.jogadores.Sakura).toBeTruthy();
        expect(probe.jogadores.Sasuke.posicoes.cena1).toMatchObject({ x: 3, y: 3 });
        expect(Object.keys(probe.jogadores).some(n => n.endsWith(MARCA_FANTASMA))).toBe(false);
        cleanup();
        mockUseStore(estado({ il: ilusao({ alvos: [{ nome: 'Naruto', estado: 'quebrada', cd: 10 }] }) }));
        montar();
        expect(probe.jogadores.Sakura).toBeTruthy();
    });
    it('jogador que nao e alvo ve tudo normal', () => {
        mockUseStore(estado({ meuNome: 'Sakura' }));
        montar();
        expect(Object.keys(probe.jogadores).sort()).toEqual(['Itachi', 'Naruto', 'Sakura', 'Sasuke']);
    });
    it('sem ilusoes no cenario: jogadores sem alteracao', () => {
        mockUseStore(estado({ il: null }));
        montar();
        expect(Object.keys(probe.jogadores).sort()).toEqual(['Itachi', 'Naruto', 'Sakura', 'Sasuke']);
    });
    it('efeito de outra cena nao se aplica na cena atual', () => {
        const il = ilusao({ mapa: { e1: { id: 'e1', tipo: 'esconder', quem: 'Sakura', cena: 'outra', criadoEm: 1 } } });
        mockUseStore(estado({ il }));
        montar();
        expect(probe.jogadores.Sakura).toBeTruthy();
    });
});
