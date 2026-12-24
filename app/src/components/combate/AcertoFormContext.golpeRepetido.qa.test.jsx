import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AcertoFormProvider, useAcertoForm } from './AcertoFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { calcularAcerto } from '../../core/engine';
import { assinaturaDoGolpe } from '../../core/golpeRepetido';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../core/engine', () => ({ calcularAcerto: vi.fn(() => ({ acertoTotal: 15, rolagem: '1d20' })), calcularCA: vi.fn(() => 10) }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn() }));

let probe; let ficha;
function Harness() { probe = useAcertoForm(); return null; }
const vilao = () => ({ iniciativa: 5, posicao: { x: 1, y: 0, z: 0, cenaId: 'c' }, inventario: [], poderes: [{ id: 'd', nome: 'Postura', ativa: true, efeitos: [{ atributo: 'golpe_repetido', propriedade: 'base', valor: 2 }] }] });
function montar({ repetido = true, area = 0, marcadas = 0 } = {}) {
    ficha = { iniciativa: 10, ataqueConfig: { desvantagens: marcadas }, inventario: [{ id: 'a', tipo: 'arma', equipado: true, alcance: 100, ...(area ? { areaQuad: area } : {}) }], poderes: [], ataquesElementais: [], posicao: { x: 0, y: 0, z: 0, cenaId: 'c' } };
    const state = {
        minhaFicha: ficha, meuNome: 'Heroi', personagens: { Vilao: vilao() }, alvoSelecionado: 'pj:Vilao', isMestre: false, divisorPoderMesa: 1,
        feedCombate: repetido ? [{ tipo: 'acerto', nome: 'Heroi', ts: Date.now() - 1000, assinaturaGolpe: assinaturaDoGolpe(ficha), alvosArea: [{ nome: 'Vilao', acertou: true }] }] : [],
        setAbaAtiva: vi.fn(), updateFicha: vi.fn((cb) => cb(ficha)), cenario: { ativa: 'c', lista: { c: { escala: 1.5 } }, zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AcertoFormProvider><Harness /></AcertoFormProvider>);
}
const rolar = () => act(() => { probe.rolarAcerto(); });
const feeds = () => enviarParaFeed.mock.calls.map(c => c[0]);
const aviso = () => feeds().filter(f => String(f.texto || '').includes('🔂'));
const desv = () => calcularAcerto.mock.calls.at(-1)[0].desvantagens;

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('AcertoFormContext - golpe repetido', () => {
    it('golpe novo: assinatura no Feed, sem desvantagem nem aviso', () => {
        montar({ repetido: false }); rolar();
        expect(feeds().find(f => f.tipo === 'acerto').assinaturaGolpe).toBe(assinaturaDoGolpe(ficha));
        expect(desv()).toBe(0); expect(aviso()).toHaveLength(0);
    });
    it('repetido: desvantagem a mais e aviso', () => {
        montar(); rolar();
        expect(desv()).toBe(2);
        expect(aviso()).toHaveLength(1);
        expect(aviso()[0].texto).toContain('Vilao já conhece este golpe');
    });
    it('soma as desvantagens marcadas', () => {
        montar({ marcadas: 1 }); rolar();
        expect(desv()).toBe(3);
    });
    it('em area: nada disso', () => {
        montar({ area: 3 }); rolar();
        expect(desv()).toBe(0); expect(aviso()).toHaveLength(0);
        expect(feeds().find(f => f.tipo === 'acerto').areaEf).toBe(3);
    });
});
