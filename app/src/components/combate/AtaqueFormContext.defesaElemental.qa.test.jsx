import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { gravarVidaDoAlvo } from '../../services/danoAlvo';
import { calcularDano } from '../../core/engine';
import { danoExibidoParaBruto } from '../../core/vitals';

// QA - Ataque contra alvo em defesa com elemento.
vi.mock('../../stores/useStore');
vi.mock('../../core/engine', async (o) => ({ ...(await o()), calcularDano: vi.fn() }));
vi.mock('../../core/disputaPoder', async (o) => ({ ...(await o()), calcularDisputaPoder: vi.fn(() => ({ ativa: false })), aplicarDisputaAoDano: vi.fn((d) => d) }));
vi.mock('../../core/danoProporcional', async (o) => ({ ...(await o()), escalarDanoPelaVida: vi.fn((d) => d) }));
vi.mock('../../services/danoAlvo', async (o) => ({ ...(await o()), gravarVidaDoAlvo: vi.fn(() => ({ textos: [] })) }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

let probe; let state;
function Harness() { probe = useAtaqueForm(); return null; }
const VIDA = 100000000;
const stat = (atual) => ({ base: VIDA, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const goblin = () => ({ vida: stat(VIDA), mana: stat(100000), iniciativa: 10, destreza: { base: 50 }, poderes: [] });
const resultado = (extra = {}) => ({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '', ...extra });

function montar({ ficha = {}, cenario = {}, feed = [], alvo = 'pj:Goblin' } = {}) {
    const minhaFicha = { poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(VIDA), mana: stat(100000), aura: stat(100000), ...ficha };
    state = {
        minhaFicha, meuNome: 'Heroi', personagens: { Goblin: goblin(), Vilao: goblin() }, alvoSelecionado: alvo, isMestre: false,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: feed,
        ignorarTravaAcerto: true, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [], ...cenario }, adicionarAviso: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}
const ultimo = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(f => f.tipo === 'dano').at(-1);
const rolar = () => act(() => { probe.rolarDano(); });
const acerto = { tipo: 'acerto', nome: 'Heroi', ts: 1, alvosArea: [{ alvoId: 'pj:Goblin', nome: 'Goblin', acertou: true }] };
const danoArea = () => (VIDA - gravarVidaDoAlvo.mock.calls.at(-1)[2]) / danoExibidoParaBruto(1);

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); calcularDano.mockImplementation(() => resultado()); });
afterEach(() => cleanup());

const fogo = { ataquesElementais: [{ id: 't', nome: 'Chama', elemento: 'Fogo', equipado: true }] };
const item = (nome, extra = {}) => ({ alvoId: `pj:${nome}`, nome, acertou: true, ...extra });
const acertoCom = (...alvosArea) => [{ tipo: 'acerto', nome: 'Heroi', ts: 1, alvosArea }];
const danoEm = (nome) => (VIDA - gravarVidaDoAlvo.mock.calls.filter(c => c[0] === `pj:${nome}`).at(-1)[2]) / danoExibidoParaBruto(1);

describe('Dano de Fogo x defesa do alvo', () => {
    it('defesa de Água = metade', () => { montar({ ficha: fogo, feed: acertoCom(item('Goblin', { defesaElemental: 'agua' })) }); rolar(); expect(danoEm('Goblin')).toBe(500); });
    it('sem defesa = inteiro', () => { montar({ ficha: fogo, feed: acertoCom(item('Goblin')) }); rolar(); expect(danoEm('Goblin')).toBe(1000); });
    it('área: cada alvo com o seu', () => {
        montar({ ficha: fogo, feed: acertoCom(item('Goblin', { defesaElemental: 'agua' }), item('Vilao')) });
        rolar();
        expect(danoEm('Goblin')).toBe(500);
        expect(danoEm('Vilao')).toBe(1000);
    });
    it('vantagens desligadas: inteiro', () => { montar({ ficha: fogo, cenario: { vantagensElementais: { ligado: false } }, feed: acertoCom(item('Goblin', { defesaElemental: 'agua' })) }); rolar(); expect(danoEm('Goblin')).toBe(1000); });
    it('Dano Verdadeiro ignora', () => {
        montar({ ficha: fogo, feed: acertoCom(item('Goblin', { defesaElemental: 'agua' })) });
        act(() => { probe.setDanoVerdadeiro(true); }); rolar();
        expect(danoEm('Goblin')).toBe(1000);
    });
});

describe('Fórmula livre x defesa do alvo', () => {
    const livre = (feed) => { montar({ feed }); act(() => { probe.setElementoAtivo('fogo'); probe.setDanoDeDado?.(false); }); act(() => { probe.rolarDanoCustomizado('1000', 0, 'nenhum', 0); }); return danoEm('Goblin'); };
    it('respeita a defesa do último Acerto', () => {
        const inteiro = livre(acertoCom(item('Goblin')));
        cleanup(); gravarVidaDoAlvo.mockClear();
        expect(livre(acertoCom(item('Goblin', { defesaElemental: 'agua' })))).toBe(inteiro / 2);
    });
});
