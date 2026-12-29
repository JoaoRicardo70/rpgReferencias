import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { gravarVidaDoAlvo } from '../../services/danoAlvo';
import { pedirEmpurrao } from '../../services/empurrao';
import { calcularDano } from '../../core/engine';
import { danoExibidoParaBruto } from '../../core/vitals';

// QA - Modo Logia: golpe que gasta só Corpo, e Dano Verdadeiro na área.
vi.mock('../../stores/useStore');
vi.mock('../../services/empurrao', () => ({ pedirEmpurrao: vi.fn(() => []) }));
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
const vilao = () => ({ ...goblin(), logiaAtiva: null });
const resultado = (extra = {}) => ({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '', ...extra });
const CORPO = { drenos: [{ key: 'corpo', valor: 10 }] };
const efeitos = { ataqueConfig: { estadosGolpe: [{ id: 'envenenado', chance: 100 }] }, poderes: [{ id: 'p1', nome: 'Palma', ativa: true, empurrao: 4 }] };

function montar({ ficha = {}, feed = [], alvo = 'pj:Goblin' } = {}) {
    const minhaFicha = { poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(VIDA), mana: stat(100000), corpo: stat(100000), ...ficha };
    state = {
        minhaFicha, meuNome: 'Heroi', personagens: { Goblin: goblin(), Vilao: vilao() }, alvoSelecionado: alvo, isMestre: false,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate: feed,
        ignorarTravaAcerto: true, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [], logias: { Goblin: ['fogo'] } }, adicionarAviso: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}
const ultimo = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(f => f.tipo === 'dano').at(-1);
const rolar = () => act(() => { probe.rolarDano(); });
const livre = () => { act(() => { probe.setCustomFormula('1000'); }); act(() => { probe.rolarDanoCustomizado(undefined, undefined, 'corpo', 10); }); };
const acertoArea = (...n) => [{ tipo: 'acerto', nome: 'Heroi', ts: 1, alvosArea: n.map(x => ({ alvoId: `pj:${x}`, nome: x, acertou: true })) }];
const gravacao = (nome) => gravarVidaDoAlvo.mock.calls.filter(c => c[0] === `pj:${nome}`).at(-1);
const danoEm = (nome) => (VIDA - gravacao(nome)[2]) / danoExibidoParaBruto(1);
const semEstadoNemEmpurrao = () => {
    expect((gravacao('Goblin')[1].ficha.condicoes || []).map(c => c.id)).not.toContain('envenenado');
    pedirEmpurrao.mock.calls.forEach(([p]) => { if (p.alvos.includes('Goblin')) expect(p.dados.Goblin.anulado).toBe(true); });
    expect(JSON.stringify(ultimo().textoPosGolpe)).toContain('atravessou o corpo de Goblin');
    expect(JSON.stringify(ultimo().textoPosGolpe)).not.toMatch(/Goblin ficou com/);
};

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); calcularDano.mockImplementation(() => resultado(CORPO)); });
afterEach(() => cleanup());

describe('golpe que gasta só Corpo contra Logia', () => {
    it('controle: sem Logia, o mesmo golpe causa dano, envenena e empurra', () => {
        montar({ ficha: efeitos, alvo: 'pj:Vilao' }); rolar();
        expect(danoEm('Vilao')).toBe(1000);
        expect(JSON.stringify(ultimo().textoPosGolpe)).toMatch(/envenen/i);
        expect(pedirEmpurrao.mock.calls[0][0].dados.Vilao.anulado).toBe(false);
    });
    it('alvo único: 0, sem estados nem empurrão', () => {
        montar({ ficha: efeitos }); rolar();
        expect(danoEm('Goblin')).toBe(0);
        expect(ultimo().danoAplicado).toBe(0);
        semEstadoNemEmpurrao();
    });
    it('área: 0 no Logia, inteiro no outro', () => {
        montar({ ficha: efeitos, feed: acertoArea('Goblin', 'Vilao') }); rolar();
        expect(danoEm('Goblin')).toBe(0);
        expect(danoEm('Vilao')).toBe(1000);
        semEstadoNemEmpurrao();
    });
    it('fórmula livre com Corpo: 0, sem estados nem empurrão', () => {
        montar({ ficha: efeitos }); livre();
        expect(state.minhaFicha.corpo.atual).toBeLessThan(100000);
        expect(danoEm('Goblin')).toBe(0);
        expect(ultimo().danoAplicado).toBe(0);
        semEstadoNemEmpurrao();
    });
});

describe('Dano Verdadeiro contra Logia', () => {
    const verdadeiro = () => act(() => { probe.setDanoVerdadeiro(true); });
    it.each([['sem energia', {}], ['só Corpo', CORPO]])('área %s: 0 no Logia; fora do Logia, o Verdadeiro inteiro', (_, extra) => {
        calcularDano.mockImplementation(() => resultado(extra));
        montar({ ficha: efeitos, feed: acertoArea('Goblin', 'Vilao') });
        state.personagens.Vilao.reducoesDano = [{ nome: 'Casca', valor: 50, ativa: true }];
        verdadeiro(); rolar();
        expect(danoEm('Goblin')).toBe(0);
        expect(danoEm('Vilao')).toBe(1000);
        semEstadoNemEmpurrao();
    });
    it('área com Mana: o Logia sofre o Verdadeiro inteiro', () => {
        calcularDano.mockImplementation(() => resultado({ drenos: [{ key: 'mana', valor: 10 }] }));
        montar({ feed: acertoArea('Goblin') }); verdadeiro(); rolar();
        expect(danoEm('Goblin')).toBe(1000);
    });
    it('alvo único só Corpo: 0 e o texto é o do Modo Logia', () => {
        montar(); verdadeiro(); rolar();
        expect(danoEm('Goblin')).toBe(0);
        expect(ultimo().textoReducao).toContain('Modo Logia');
    });
    it('fórmula livre com Corpo: 0', () => {
        montar(); verdadeiro(); livre();
        expect(danoEm('Goblin')).toBe(0);
    });
});
