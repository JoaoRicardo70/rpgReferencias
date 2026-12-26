import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ElementosFormProvider, useElementosForm } from './ElementosFormContext';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, default: vi.fn() };
});
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(),
}));

let probe;
function Harness() { probe = useElementosForm(); return null; }
function montar(elemEditandoId = null, isMestre = false) {
    const ficha = { ataquesElementais: [] };
    const state = {
        minhaFicha: ficha, personagens: {}, meuNome: 'Heroi', updateFicha: vi.fn((cb) => cb(ficha)), updateFichaAlvo: vi.fn(),
        setAbaAtiva: vi.fn(), elemEditandoId, setElemEditandoId: vi.fn(), isMestre,
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    render(<ElementosFormProvider><Harness /></ElementosFormProvider>);
}
const escolher = (nome) => act(() => { probe.selecionarElemento(nome); });

beforeEach(() => { window.alert = vi.fn(); });
afterEach(() => { cleanup(); probe = undefined; });

// 💠 Custo padrão da categoria (core/custoPadrao.js): o campo segue o custo calculado; só o Mestre marca custo manual.
describe('ElementosFormContext - custo padrao automatico', () => {
    it('Magias de Ciclo pelo Ciclo (3º = 12%, 10º = 20%)', () => {
        montar();
        escolher('Magias de 3º Ciclo');
        expect(Number(probe.custoValor)).toBe(12);
        expect(probe.custoSugerido.custo).toBe(12);
        expect(probe.custoAutomatico).toBe(true);
        escolher('Magias de 10º Ciclo');
        expect(Number(probe.custoValor)).toBe(20);
    });
    it('Kekkei Genkai 25% e Kekkei Touta 45% sem dados', () => {
        montar();
        escolher('Elemento Madeira');
        expect(Number(probe.custoValor)).toBe(25);
        escolher('Elemento Velocidade');
        expect(Number(probe.custoValor)).toBe(45);
    });
    it('Fogo segue o dano dos dados (0 = 1%, 5d10 = 10%)', () => {
        montar();
        escolher('Fogo');
        expect(Number(probe.custoValor)).toBe(1);
        act(() => { probe.setDadosQtd(5); probe.setDadosFaces(10); });
        expect(Number(probe.custoValor)).toBe(10);
    });
    it('saindo para categoria sem faixa limpa so o valor preenchido pelo padrao', () => {
        montar();
        escolher('Magias de 1º Ciclo');
        escolher('Neutro');
        expect(Number(probe.custoValor)).toBe(0);
        expect(probe.custoSugerido).toBeNull();
    });
    it('categoria sem faixa mantem o digitado', () => {
        montar();
        act(() => { probe.setCustoValor(7); });
        escolher('Neutro');
        expect(Number(probe.custoValor)).toBe(7);
    });
    it('jogador nao marca custo manual', () => {
        montar();
        escolher('Magias de 2º Ciclo');
        act(() => { probe.setCustoManual(true); });
        expect(probe.custoManual).toBe(false);
        expect(probe.custoAutomatico).toBe(true);
    });
    it('Mestre com custo manual: o digitado fica', () => {
        montar(null, true);
        escolher('Magias de 1º Ciclo');
        act(() => { probe.setCustoManual(true); });
        act(() => { probe.setCustoValor(33); });
        escolher('Magias de 2º Ciclo');
        expect(probe.custoAutomatico).toBe(false);
        expect(Number(probe.custoValor)).toBe(33);
    });
});
