import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { aplicarDanoDireto } from '../../services/firebase-sync';
import { calcularDano } from '../../core/engine';

// O Dano num alvo que está ajustando o Poder (Reação padrão) espera a confirmação dele.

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
    salvarFichaSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
    salvarCenarioCompleto: vi.fn(),
    aplicarDanoDireto: vi.fn(),
    aplicarFadigaDireta: vi.fn(),
    aplicarElementoDireto: vi.fn(),
    aplicarElementoNivelDireto: vi.fn(),
}));

let probe;
function Harness() { probe = useAtaqueForm(); return null; }

const stat = (atual, base) => ({ atual, base, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const fichaAna = (combate = {}) => ({ vida: stat(1000000, 1000000), reducoesDano: [], iniciativa: 10, combate });

function montar({ personagens, feedCombate = [] }) {
    const minhaFicha = { poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10 };
    const mockState = {
        minhaFicha, meuNome: 'Heroi', personagens, alvoSelecionado: 'pj:Ana',
        updateFicha: vi.fn((cb) => cb(minhaFicha)),
        setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate,
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(),
        cenario: { zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    useStore.getState = () => mockState;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}

beforeEach(() => {
    vi.clearAllMocks();
    window.alert = vi.fn();
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
});
afterEach(() => cleanup());

describe('Dano em alvo que está ajustando o Poder', () => {
    it('rolarDano espera: avisa e não grava nada na ficha do alvo', () => {
        montar({ personagens: { Ana: fichaAna({ ajustePoderReacao: { estado: 'ajustando', atacante: 'Heroi' } }) } });
        act(() => { probe.rolarDano(); });
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(window.alert.mock.calls[0][0]).toMatch(/Ana está ajustando/);
        expect(aplicarDanoDireto).not.toHaveBeenCalled();
    });

    it('a fórmula livre também espera', () => {
        montar({ personagens: { Ana: fichaAna({ ajustePoderReacao: { estado: 'ajustando', atacante: 'Heroi' } }) } });
        act(() => { probe.rolarDanoCustomizado('1000'); });
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(aplicarDanoDireto).not.toHaveBeenCalled();
    });

    it('depois de confirmar, o Dano é aplicado normalmente', () => {
        montar({ personagens: { Ana: fichaAna({ ajustePoderReacao: { estado: 'confirmado', poderConfirmado: 5 } }) } });
        act(() => { probe.rolarDano(); });
        expect(window.alert).not.toHaveBeenCalled();
        expect(aplicarDanoDireto).toHaveBeenCalledTimes(1);
    });

    it('golpe em área: um atingido ajustando segura o golpe todo', () => {
        const acerto = { tipo: 'acerto', nome: 'Heroi', ts: 1, alvosArea: [{ nome: 'Ana', alvoId: 'pj:Ana', acertou: true }] };
        montar({ feedCombate: [acerto], personagens: { Ana: fichaAna({ ajustePoderReacao: { estado: 'ajustando', atacante: 'Heroi' } }) } });
        act(() => { probe.rolarDano(); });
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(aplicarDanoDireto).not.toHaveBeenCalled();
    });
});
