import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { gravarVidaDoAlvo } from '../../services/danoAlvo';
import { calcularDano } from '../../core/engine';

// QA - Evasao no Dano em area: o alvo `pj:` que escolheu Esquiva e foi atingido perde so o resto do dano.

vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularDano: vi.fn() }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({
    ...(await importOriginal()),
    calcularDisputaPoder: vi.fn(() => ({ ativa: false })),
    aplicarDisputaAoDano: vi.fn((dano) => dano),
}));
vi.mock('../../services/danoAlvo', async (importOriginal) => ({ ...(await importOriginal()), gravarVidaDoAlvo: vi.fn(() => ({ textos: [] })) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

let probe; let state;
function Harness() { probe = useAtaqueForm(); return null; }
const VIDA = 100000000;
const stat = (atual, base = VIDA) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const outro = () => ({ vida: stat(VIDA), mana: stat(100000), reducoesDano: [], iniciativa: 10, destreza: { base: 50 } });
const acerto = (...alvos) => ({ tipo: 'acerto', nome: 'Heroi', ts: 1, alvosArea: alvos.map(([n, acertou, evasao]) => ({ alvoId: `pj:${n}`, nome: n, acertou, ...(evasao !== undefined ? { evasao } : {}) })) });

function montar({ feed = [] } = {}) {
    const minhaFicha = { poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(500000) };
    state = {
        minhaFicha, meuNome: 'Heroi', personagens: { Vilao1: outro(), Vilao2: outro(), Vilao3: outro() }, alvoSelecionado: null,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: feed,
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}
const rolar = () => act(() => { probe.rolarDano(); });
// Quanto de Vida cada alvo `pj:` perdeu, pela gravacao.
const perdas = () => Object.fromEntries(gravarVidaDoAlvo.mock.calls.map(([id, , novoHp]) => [id, VIDA - novoHp]));
const feedTexto = () => JSON.stringify(enviarParaFeed.mock.calls);

beforeEach(() => {
    vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true);
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('AtaqueFormContext - Evasao em area', () => {
    it('sem evasao no item: cada atingido perde o total', () => {
        montar({ feed: [acerto(['Vilao1', true], ['Vilao2', true])] });
        rolar();
        const p = perdas();
        expect(p['pj:Vilao1']).toBeGreaterThan(0);
        expect(p['pj:Vilao1']).toBe(p['pj:Vilao2']);
        expect(feedTexto()).not.toMatch(/Evasão/);
    });
    it('evasao 50 num alvo: ele perde metade e o outro, o total', () => {
        montar({ feed: [acerto(['Vilao1', true, 50], ['Vilao2', true])] });
        rolar();
        const p = perdas();
        expect(p['pj:Vilao2']).toBeGreaterThan(0);
        expect(Math.abs(p['pj:Vilao1'] - p['pj:Vilao2'] / 2)).toBeLessThanOrEqual(p['pj:Vilao2'] * 0.001 + 1);
        expect(feedTexto()).toMatch(/Evasão: Vilao1 escapou de 50% do dano/);
        expect(feedTexto()).not.toMatch(/Evasão: Vilao2/);
    });
    it('evasao 100: o alvo nao perde nada', () => {
        montar({ feed: [acerto(['Vilao1', true, 100], ['Vilao2', true])] });
        rolar();
        expect(perdas()['pj:Vilao1']).toBe(0);
        expect(perdas()['pj:Vilao2']).toBeGreaterThan(0);
    });
    it('evasao em quem NAO foi atingido e ignorada (nada gravado nele)', () => {
        montar({ feed: [acerto(['Vilao1', false, 50], ['Vilao2', true])] });
        rolar();
        expect(perdas()['pj:Vilao1']).toBeUndefined();
        expect(feedTexto()).not.toMatch(/Evasão/);
    });
    it('evasao 0, negativa ou lixo no item equivale a nenhuma', () => {
        montar({ feed: [acerto(['Vilao1', true, 0], ['Vilao2', true, -20], ['Vilao3', true, 'abc'])] });
        rolar();
        const p = perdas();
        expect(p['pj:Vilao1']).toBe(p['pj:Vilao2']);
        expect(p['pj:Vilao2']).toBe(p['pj:Vilao3']);
        expect(feedTexto()).not.toMatch(/Evasão/);
    });
    it('evasao acima de 100 e tratada como 100', () => {
        montar({ feed: [acerto(['Vilao1', true, 500])] });
        rolar();
        expect(perdas()['pj:Vilao1']).toBe(0);
    });
    it('vale so o Acerto mais recente do atacante', () => {
        const antigo = { ...acerto(['Vilao1', true, 100]), ts: 1 };
        const novo = { ...acerto(['Vilao1', true]), ts: 2 };
        montar({ feed: [antigo, novo] });
        rolar();
        expect(perdas()['pj:Vilao1']).toBeGreaterThan(0);
    });
});
