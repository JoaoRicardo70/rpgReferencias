import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DefesaFormProvider, useDefesaForm } from './DefesaFormContext';
import useStore from '../../stores/useStore';
import * as fb from '../../services/firebase-sync';
import { registrarEstadosDaMesa } from '../../core/condicoes';

// QA - Defesa (sofrerDanoBruto): dano extra de estados meus (danoAtingido) so com atacante conhecido; Dormindo acorda uma unica vez.

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularCA: vi.fn(() => 10) }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({ ...(await importOriginal()), getPoderParaDisputa: vi.fn(() => null) }));

const F = 1000;
const VIDA_BASE = 200000000;
const GOLPE = (extra = {}) => ({ tipo: 'dano', nome: 'Vilao', ts: 111, ...extra });

function fichaReal(extra = {}) {
    return {
        vida: { base: VIDA_BASE, atual: VIDA_BASE, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' },
        mana: { base: 1000000, atual: 1000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' }, aura: { base: 0 }, chakra: { base: 0 }, corpo: { base: 0 },
        forca: { base: 0 }, destreza: { base: 0 }, inteligencia: { base: 0 }, sabedoria: { base: 0 }, energiaEsp: { base: 0 }, carisma: { base: 0 }, stamina: { base: 0 }, constituicao: { base: 0 },
        ascensaoBase: 1, divisores: { vida: 0.0001 }, bio: {}, estetica: {}, labels: {}, statusPool: 0, afinidades: {}, inventario: [], poderes: [],
        ...extra,
    };
}
let probe;
function montar(ficha, { feed = [], personagens = {} } = {}) {
    const Harness = () => { probe = useDefesaForm(); return null; };
    const state = { minhaFicha: ficha, meuNome: 'Heroi', personagens, feedCombate: feed, divisorPoderMesa: 1, updateFicha: vi.fn((cb) => cb(ficha)), setAbaAtiva: vi.fn(), cenario: { ativa: 'cena1', zonas: [] } };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<DefesaFormProvider><Harness /></DefesaFormProvider>);
    return ficha;
}
function receber(dano, { atacante } = {}) {
    act(() => { probe.setDanoDeDado(false); });
    act(() => { probe.setDanoRecebidoInc(String(dano)); });
    if (atacante) act(() => { probe.setAtacanteInc(atacante); });
    act(() => { probe.sofrerDanoBruto(); });
}
const feed = () => fb.enviarParaFeed.mock.calls.map(c => c[0]);
const textoFeed = () => feed().map(f => f.texto || '').join(' | ');
const stacksDormindo = (f) => ((f.condicoes || []).find(c => c.id === 'dormindo') || {}).stacks || 0;
const comVilao = { feed: [GOLPE()], personagens: { Vilao: fichaReal() } };

beforeEach(() => {
    vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true);
    registrarEstadosDaMesa({ cond_1: { nome: 'Marca', mecanica: { danoAtingido: '1d1' } } });
});
afterEach(() => { cleanup(); registrarEstadosDaMesa({}); });

describe('Defesa: dano extra de estados meus (danoAtingido)', () => {
    it('atacante conhecido: soma 1d1 por carga e avisa no feed', () => {
        const f = montar(fichaReal({ condicoes: [{ id: 'cond_1', stacks: 2 }] }), comVilao);
        receber(1000);
        expect(f.vida.atual).toBe(VIDA_BASE - 1002 * F);
        expect(textoFeed()).toContain('+2 de dano');
    });
    it('atacante escolhido manualmente tambem conta', () => {
        const f = montar(fichaReal({ condicoes: [{ id: 'cond_1', stacks: 3 }] }), comVilao);
        receber(1000, { atacante: 'p:Vilao' });
        expect(f.vida.atual).toBe(VIDA_BASE - 1003 * F);
    });
    it('sem atacante conhecido (feed vazio, queda e afins): nada extra', () => {
        const f = montar(fichaReal({ condicoes: [{ id: 'cond_1', stacks: 2 }] }), { feed: [], personagens: {} });
        receber(1000);
        expect(f.vida.atual).toBe(VIDA_BASE - 1000 * F);
        expect(textoFeed()).not.toContain('+2 de dano');
    });
    it('sem a condicao: dano normal', () => {
        const f = montar(fichaReal(), comVilao);
        receber(1000);
        expect(f.vida.atual).toBe(VIDA_BASE - 1000 * F);
    });
    it('Imunidade total: nada e sofrido', () => {
        const f = montar(fichaReal({ condicoes: [{ id: 'cond_1', stacks: 2 }], combate: { imunidadeTotal: { turnosRestantes: 1 } } }), comVilao);
        receber(1000);
        expect(f.vida.atual).toBe(VIDA_BASE);
    });
});

describe('Defesa: Dormindo acorda uma vez', () => {
    it('3 stacks: perde so 1 por golpe recebido', () => {
        const f = montar(fichaReal({ condicoes: [{ id: 'dormindo', stacks: 3 }] }), comVilao);
        receber(1000);
        expect(stacksDormindo(f)).toBe(2);
        expect(f.vida.atual).toBe(VIDA_BASE - 1000 * F);
    });
    it('1 stack: acorda, condicoes some e o feed avisa', () => {
        const f = montar(fichaReal({ condicoes: [{ id: 'dormindo', stacks: 1 }] }), comVilao);
        receber(1000);
        expect(f.condicoes).toBeUndefined();
        expect(textoFeed()).toContain('acordou');
    });
    it('escudo que absorve tudo ainda acorda (so 1 stack)', () => {
        const f = montar(fichaReal({ condicoes: [{ id: 'dormindo', stacks: 3 }], escudos: [{ id: 'a', nome: 'Domo', valor: 99999999999, tipo: 'escudo' }] }), comVilao);
        receber(1000);
        expect(f.vida.atual).toBe(VIDA_BASE);
        expect(stacksDormindo(f)).toBe(2);
    });
    it('sem atacante conhecido o dano tambem acorda', () => {
        const f = montar(fichaReal({ condicoes: [{ id: 'dormindo', stacks: 2 }] }), { feed: [], personagens: {} });
        receber(1000);
        expect(stacksDormindo(f)).toBe(1);
    });
    it('golpe que adormece nao acorda com o proprio dano', () => {
        const f = montar(fichaReal(), { feed: [GOLPE({ estadosGolpe: [{ id: 'dormindo', stacks: 2 }] })], personagens: { Vilao: fichaReal() } });
        receber(1000);
        expect(stacksDormindo(f)).toBe(2);
    });
    it('golpe que adormece quem ja dorme: tira 1 e soma os do golpe (2 - 1 + 1)', () => {
        const f = montar(fichaReal({ condicoes: [{ id: 'dormindo', stacks: 2 }] }), { feed: [GOLPE({ estadosGolpe: [{ id: 'dormindo', stacks: 1 }] })], personagens: { Vilao: fichaReal() } });
        receber(1000);
        expect(stacksDormindo(f)).toBe(2);
    });
    it('Imunidade total nao acorda', () => {
        const f = montar(fichaReal({ condicoes: [{ id: 'dormindo', stacks: 1 }], combate: { imunidadeTotal: { turnosRestantes: 1 } } }), comVilao);
        receber(1000);
        expect(stacksDormindo(f)).toBe(1);
    });
    it('quem nao dorme: nenhuma condicao criada', () => {
        const f = montar(fichaReal(), comVilao);
        receber(1000);
        expect(f.condicoes).toBeUndefined();
    });
});
