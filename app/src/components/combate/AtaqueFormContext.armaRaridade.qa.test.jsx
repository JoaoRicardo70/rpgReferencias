import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { calcularDano } from '../../core/engine';

// QA - Ataque: a entrada de dano do Feed leva a raridade da arma (armaRaridade) e o alvo com Adaptação Infinita reduz pelas armas avançadas.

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
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

let probe; let state;
function Harness() { probe = useAtaqueForm(); return null; }
const VIDA = 100000000;
const stat = (atual, base = VIDA) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const alvoInfinito = (niveis = {}) => ({
    vida: stat(VIDA), mana: stat(100000), iniciativa: 10, destreza: { base: 50 }, poderes: [], reducoesDano: [],
    combate: { adaptacaoRegras: { resistencia: true }, adaptacaoTipos: { marco: 'k1', niveis } },
});

function montar({ ficha = {}, personagens = { Ana: alvoInfinito({ 'armas_avancadas:avancada': 3 }) }, alvo = 'pj:Ana' } = {}) {
    const minhaFicha = { poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(VIDA), bio: {}, ...ficha };
    state = {
        minhaFicha, meuNome: 'Boss', personagens, alvoSelecionado: alvo, isMestre: false,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: [],
        ignorarTravaAcerto: true, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [] }, adicionarAviso: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}
const feeds = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(f => f.tipo === 'dano');
const ultimo = () => feeds().at(-1);
const rolar = () => act(() => { probe.rolarDano(); });
const arma = (raridade, extra = {}) => ({ id: 'a1', nome: 'Espada', tipo: 'arma', equipado: true, ...(raridade !== undefined ? { raridade } : {}), ...extra });

beforeEach(() => {
    vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true);
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
});
afterEach(() => cleanup());

describe('Ataque - armaRaridade no Feed e Adaptação Infinita do alvo', () => {
    it('arma Avançada: feed leva armaRaridade e o alvo (3 golpes contados) reduz 50%', () => {
        montar({ ficha: { inventario: [arma('avançada')] } }); rolar();
        expect(ultimo().armaRaridade).toBe('avançada');
        expect(ultimo().danoAplicado).toBe(500);
    });
    it('arma Avançada com alvo Imune (4 contados): dano 0', () => {
        montar({ ficha: { inventario: [arma('avançada')] }, personagens: { Ana: alvoInfinito({ 'armas_avancadas:avancada': 4 }) } }); rolar();
        expect(ultimo().danoAplicado).toBe(0);
    });
    it('arma comum: feed leva "comum" e o alvo não reduz pela contagem de armas avançadas', () => {
        montar({ ficha: { inventario: [arma('comum')] } }); rolar();
        expect(ultimo().armaRaridade).toBe('comum');
        expect(ultimo().danoAplicado).toBe(1000);
    });
    it('arma sem raridade: feed sem armaRaridade', () => {
        montar({ ficha: { inventario: [arma(undefined)] } }); rolar();
        expect('armaRaridade' in ultimo()).toBe(false);
        expect(ultimo().danoAplicado).toBe(1000);
    });
    it('sem arma equipada: feed sem armaRaridade', () => {
        montar({ ficha: { inventario: [arma('avançada', { equipado: false })] } }); rolar();
        expect('armaRaridade' in ultimo()).toBe(false);
        expect(ultimo().danoAplicado).toBe(1000);
    });
    it('Arma Espiritual (virtual, sem raridade) conta como "espiritual"', () => {
        montar({ ficha: { armaEspiritual: { acessoArma: true, nome: 'Excalibur', danoBase: '10d8' } } }); rolar();
        expect(ultimo().armaRaridade).toBe('espiritual');
        expect(ultimo().danoAplicado).toBe(1000);
    });
    it('arma Lendária: feed leva a raridade; sem redução por contagem no alvo', () => {
        montar({ ficha: { inventario: [arma('lendaria')] }, personagens: { Ana: alvoInfinito({ 'outro:arma_lendari': 20 }) } }); rolar();
        expect(ultimo().armaRaridade).toBe('lendaria');
        expect(ultimo().danoAplicado).toBe(1000);
    });
});
