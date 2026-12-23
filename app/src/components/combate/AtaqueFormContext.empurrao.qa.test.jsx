import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { calcularDano } from '../../core/engine';
import { pedirEmpurrao } from '../../services/empurrao';

vi.mock('../../stores/useStore');
vi.mock('../../services/empurrao', () => ({ pedirEmpurrao: vi.fn(() => []) }));
vi.mock('../../core/engine', async (importOriginal) => ({ ...(await importOriginal()), calcularDano: vi.fn() }));
vi.mock('../../core/disputaPoder', async (importOriginal) => ({
    ...(await importOriginal()),
    calcularDisputaPoder: vi.fn(() => ({ ativa: false })),
    aplicarDisputaAoDano: vi.fn((dano) => dano),
}));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
    salvarCenarioCompleto: vi.fn(),
    salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(),
    aplicarFadigaDireta: vi.fn(),
    aplicarElementoDireto: vi.fn(),
    aplicarElementoNivelDireto: vi.fn(),
}));

let mockState;
let probe;
function Harness() { probe = useAtaqueForm(); return null; }

const stat = (atual, base = 1000000) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const outro = () => ({ vida: stat(1000000), mana: stat(100000), reducoesDano: [], iniciativa: 10, destreza: { base: 50 } });
const poder = (extra = {}) => ({ id: 'p1', nome: 'Palma', ativa: true, empurrao: 4, ...extra });

function montar({ alvoSelecionado = 'pj:Bruno', poderes = [poder()], feedCombate = [], iniciativaAlvo = 10 } = {}) {
    const minhaFicha = { poderes, inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(500000) };
    mockState = {
        minhaFicha, meuNome: 'Alice', personagens: { Bruno: { ...outro(), iniciativa: iniciativaAlvo }, Carla: outro() }, alvoSelecionado,
        updateFicha: vi.fn((cb) => cb(minhaFicha)),
        setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate,
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(),
        cenario: { zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    useStore.getState = () => mockState;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}
const atacar = () => act(() => { probe.rolarDano(); });
const area = (...alvos) => [{ tipo: 'acerto', nome: 'Alice', ts: 1, alvosArea: alvos.map(([n, acertou]) => ({ alvoId: `pj:${n}`, nome: n, acertou })) }];

beforeEach(() => {
    vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true);
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('ataque com Poder de empurrão', () => {
    it('alvo único: pede o empurrão com o nome sem o prefixo pj:', () => {
        montar();
        atacar();
        expect(pedirEmpurrao).toHaveBeenCalledTimes(1);
        expect(pedirEmpurrao).toHaveBeenCalledWith({ atacante: 'Alice', alvos: ['Bruno'], casas: 4, fonte: 'Palma', dados: { Bruno: expect.objectContaining({ pct: expect.any(Number), anulado: false }) }, marcas: [] });
    });
    it('vários Poderes: vale o maior, sem somar', () => {
        montar({ poderes: [poder(), poder({ id: 'p2', nome: 'Chute', empurrao: 7 })] });
        atacar();
        expect(pedirEmpurrao.mock.calls[0][0]).toMatchObject({ casas: 7, fonte: 'Chute' });
    });
    it('área: só quem foi atingido', () => {
        montar({ alvoSelecionado: null, feedCombate: area(['Bruno', true], ['Carla', false]) });
        atacar();
        expect(pedirEmpurrao).toHaveBeenCalledTimes(1);
        expect(pedirEmpurrao.mock.calls[0][0].alvos).toEqual(['Bruno']);
    });
    it('área em que todos se defenderam: sem pedido', () => {
        montar({ alvoSelecionado: null, feedCombate: area(['Bruno', false], ['Carla', false]) });
        atacar();
        expect(enviarParaFeed).toHaveBeenCalled();
        expect(pedirEmpurrao).not.toHaveBeenCalled();
    });
    it('sem alvo: sem pedido', () => {
        montar({ alvoSelecionado: null });
        atacar();
        expect(enviarParaFeed).toHaveBeenCalled();
        expect(pedirEmpurrao).not.toHaveBeenCalled();
    });
    // O golpe comum também é informado (casas 0): quem decide se ele arremessa é o pedido (core/arremessoAutomatico.js).
    it('Poder sem empurrão: informa o golpe sem casas', () => {
        montar({ poderes: [poder({ empurrao: undefined })] });
        atacar();
        expect(pedirEmpurrao.mock.calls[0][0]).toMatchObject({ casas: 0, alvos: ['Bruno'] });
    });
    it('Poder desligado não empurra', () => {
        montar({ poderes: [poder({ ativa: false })] });
        atacar();
        expect(pedirEmpurrao.mock.calls[0][0].casas).toBe(0);
    });
    it('PvP bloqueado: o golpe nem sai', () => {
        montar({ iniciativaAlvo: 0 });
        atacar();
        expect(window.alert).toHaveBeenCalled();
        expect(pedirEmpurrao).not.toHaveBeenCalled();
    });
    it('golpe com reusos pede o empurrão uma vez só', () => {
        montar({ poderes: [poder({ reutilizacao: { porAlvos: { 1: 3 } } })] });
        calcularDano.mockReturnValue({ ...calcularDano(), dano: 1 }); // alvo precisa sobreviver para haver reuso
        calcularDano.mockClear();
        atacar();
        expect(calcularDano.mock.calls.length).toBeGreaterThan(1);
        expect(pedirEmpurrao).toHaveBeenCalledTimes(1);
    });
});
