import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { gravarVidaDoAlvo } from '../../services/danoAlvo';
import { calcularDano } from '../../core/engine';
import { danoExibidoParaBruto } from '../../core/vitals';

// QA - Ataque contra alvo em Modo Logia (alvo único, área e fórmula livre).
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
const goblin = () => ({ vida: stat(VIDA), mana: stat(100000), iniciativa: 10, destreza: { base: 50 }, poderes: [], logiaAtiva: 'fogo' });
const resultado = (extra = {}) => ({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '', ...extra });

function montar({ ficha = {}, logias = { Goblin: ['fogo'] }, feed = [], alvo = 'pj:Goblin' } = {}) {
    const minhaFicha = { poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(VIDA), mana: stat(100000), aura: stat(100000), ...ficha };
    state = {
        minhaFicha, meuNome: 'Heroi', personagens: { Goblin: goblin() }, alvoSelecionado: alvo, isMestre: false,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: feed,
        ignorarTravaAcerto: true, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [], logias }, adicionarAviso: vi.fn(),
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

describe('alvo único', () => {
    it('físico sem energia: 0', () => { montar(); rolar(); expect(ultimo().danoAplicado).toBe(0); });
    it('sem liberação: nada muda', () => { montar({ logias: {} }); rolar(); expect(ultimo().danoAplicado).toBe(1000); });
    it('com energia: dano', () => {
        calcularDano.mockImplementation(() => resultado({ drenos: [{ key: 'mana', valor: 10 }] }));
        montar(); rolar(); expect(ultimo().danoAplicado).toBe(1000);
    });
    it('energia escondida: dano', () => {
        calcularDano.mockImplementation(() => resultado({ drenos: [{ key: 'aura', valor: 10 }] }));
        montar({ ficha: { passivas: [{ nome: 'Ocultar', efeitos: [{ atributo: 'esconder_aura', propriedade: 'base', valor: 1 }] }] } });
        rolar();
        expect(ultimo().energiasEscondidas).toEqual(['aura']);
        expect(ultimo().danoAplicado).toBe(1000);
    });
    it('nem o Dano Verdadeiro acerta sem energia', () => {
        montar();
        act(() => { probe.setDanoVerdadeiro(true); }); rolar();
        expect(ultimo().danoAplicado).toBe(0);
    });
});

describe('área', () => {
    it('físico sem energia: 0', () => { montar({ feed: [acerto] }); rolar(); expect(danoArea()).toBe(0); });
    it('com energia: dano', () => {
        calcularDano.mockImplementation(() => resultado({ drenos: [{ key: 'mana', valor: 10 }] }));
        montar({ feed: [acerto] }); rolar(); expect(danoArea()).toBe(1000);
    });
});

describe('fórmula livre', () => {
    const livre = () => { act(() => { probe.setCustomFormula('1000'); }); act(() => { probe.rolarDanoCustomizado(); }); };
    it('sem energia: 0', () => { montar(); livre(); expect(ultimo().danoAplicado).toBe(0); });
});
