import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { calcularDano } from '../../core/engine';

vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularDano: vi.fn() }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({
    ...(await importOriginal()),
    calcularDisputaPoder: vi.fn(() => ({ ativa: false })),
    aplicarDisputaAoDano: vi.fn((dano) => dano),
}));
vi.mock('../../core/danoProporcional', async (importOriginal) => ({ ...(await importOriginal()), escalarDanoPelaVida: vi.fn((dano) => dano) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

let probe;
function Harness() { probe = useAtaqueForm(); return null; }
let minhaFicha;
const arma = { id: 'a1', nome: 'Espada', tipo: 'arma', equipado: true, dadosQtd: 1, dadosFaces: 6, armaTipo: 'espada' };
const afinidade = { id: 'af', nome: 'Afinidade', ativa: true, efeitos: [{ atributo: 'imbuir_arma', propriedade: 'base', valor: 50 }] };

function montar({ poderes = [], ataquesElementais = [], inventario = [arma] }) {
    minhaFicha = { poderes: [afinidade, ...poderes], inventario, passivas: [], ataquesElementais, hierarquia: {}, combate: {}, iniciativa: 10 };
    const state = {
        minhaFicha, meuNome: 'Heroi', personagens: {}, alvoSelecionado: null,
        updateFicha: vi.fn((cb) => cb(minhaFicha)),
        setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: [], adicionarAviso: vi.fn(),
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}
const tecnica = (extra = {}) => ({ id: 't1', nome: 'Rajada', equipado: true, elemento: 'Fogo', dadosExtraQtd: 4, dadosExtraFaces: 6, ...extra });
const imbuidas = () => (minhaFicha.buffsTemporarios || []).filter(b => b.nome === 'Arma imbuída');

beforeEach(() => {
    vi.clearAllMocks();
    window.alert = vi.fn();
    window.confirm = vi.fn(() => true);
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
});
afterEach(() => cleanup());

describe('Ataque > Afinidade Elemental (imbuir arma)', () => {
    it('Técnica elemental imbui a arma para os golpes seguintes', () => {
        montar({ ataquesElementais: [tecnica()] });
        act(() => { probe.rolarDano(); });
        expect(imbuidas()).toHaveLength(1);
        expect(imbuidas()[0].efeitos[0].valor).toBe('2d6');
        // o próprio golpe não recebe o bônus: a ficha enviada ao cálculo ainda não tinha o buff
        expect(calcularDano).toHaveBeenCalledTimes(1);
    });
    it.each(['ataque', 'infusao'])('Poder elemental com uso %s imbui', (uso) => {
        montar({ poderes: [{ id: 'p1', nome: 'Chama', ativa: true, uso, elemento: 'Fogo', dadosQtd: 6, dadosFaces: 6 }] });
        act(() => { probe.rolarDano(); });
        expect(imbuidas()[0].efeitos[0].valor).toBe('3d6');
    });
    it.each(['ligar', undefined])('Poder que fica ligado (uso %s) não imbui', (uso) => {
        montar({ poderes: [{ id: 'p1', nome: 'Aura', ativa: true, uso, elemento: 'Fogo', dadosQtd: 6, dadosFaces: 6 }] });
        act(() => { probe.rolarDano(); });
        expect(imbuidas()).toHaveLength(0);
    });
    it('sem arma não imbui', () => {
        montar({ ataquesElementais: [tecnica()], inventario: [] });
        act(() => { probe.rolarDano(); });
        expect(imbuidas()).toHaveLength(0);
    });
});
