import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { calcularDano } from '../../core/engine';

vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularDano: vi.fn() }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({
    ...(await importOriginal()),
    calcularDisputaPoder: vi.fn(() => ({ ativa: false })),
    aplicarDisputaAoDano: vi.fn((dano) => dano),
}));
vi.mock('../../core/danoProporcional', async (importOriginal) => ({
    ...(await importOriginal()),
    escalarDanoPelaVida: vi.fn((dano) => dano),
}));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

let probe;
function Harness() { probe = useAtaqueForm(); return null; }
let minhaFicha;

function montar({ poderes = [], ataquesElementais = [] }) {
    minhaFicha = { poderes, inventario: [], passivas: [], ataquesElementais, hierarquia: {}, combate: {}, iniciativa: 10 };
    const state = {
        minhaFicha, meuNome: 'Heroi', personagens: {}, alvoSelecionado: null,
        updateFicha: vi.fn((cb) => cb(minhaFicha)),
        setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: [],
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}

beforeEach(() => {
    vi.clearAllMocks();
    window.alert = vi.fn();
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
});
afterEach(() => cleanup());

describe('Ataque > Como se usa', () => {
    it('apos rolarDano: ataque e infusao desligam, ligar continua; tecnica de infusao desequipa', () => {
        montar({
            poderes: [
                { id: 'a', nome: 'Golpe', ativa: true, uso: 'ataque' },
                { id: 'b', nome: 'Carga', ativa: true, uso: 'infusao' },
                { id: 'c', nome: 'Aura', ativa: true, uso: 'ligar' },
                { id: 'd', nome: 'Sem uso', ativa: true },
            ],
            ataquesElementais: [
                { id: 't1', nome: 'Rajada', equipado: true, uso: 'infusao' },
                { id: 't2', nome: 'Memo', equipado: true, uso: '' },
            ],
        });
        act(() => { probe.rolarDano(); });
        expect(minhaFicha.poderes.map(p => p.ativa)).toEqual([false, false, true, true]);
        expect(minhaFicha.ataquesElementais.map(t => t.equipado)).toEqual([false, true]);
        const textos = enviarParaFeed.mock.calls.map(c => c[0].texto || '').join('|');
        expect(textos).toMatch(/Usada\(s\) neste golpe: Golpe, Carga, Rajada/);
    });
    it('poder de ataque que ja estava desligado nao entra nem aparece', () => {
        montar({ poderes: [{ id: 'a', nome: 'Golpe', ativa: false, uso: 'ataque' }] });
        act(() => { probe.rolarDano(); });
        expect(minhaFicha.poderes[0].ativa).toBe(false);
        expect(enviarParaFeed.mock.calls.map(c => c[0].texto || '').join('|')).not.toMatch(/Usada/);
    });
    it('so ligar: nada e desligado e nao ha aviso', () => {
        montar({ poderes: [{ id: 'c', nome: 'Aura', ativa: true, uso: 'ligar' }] });
        act(() => { probe.rolarDano(); });
        expect(minhaFicha.poderes[0].ativa).toBe(true);
        expect(enviarParaFeed.mock.calls.map(c => c[0].texto || '').join('|')).not.toMatch(/Usada/);
    });
});
