import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AtaqueFormProvider, useAtaqueForm } from './AtaqueFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed, aplicarDanoDireto, salvarCamposPersonagem } from '../../services/firebase-sync';
import { calcularDano } from '../../core/engine';
import { aplicarDisputaAoDano } from '../../core/disputaPoder';
import { registrarEstadosDaMesa } from '../../core/condicoes';

// QA - estados do alvo no Ataque: danoAtingido soma ANTES da Disputa (alvo unico e area), Dormindo perde 1 stack por golpe/reuso.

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

let mockState; let probe;
function Harness() { probe = useAtaqueForm(); return null; }

const FATOR = 1000;
const V = 100000000;
const stat = (atual, base = 1000000) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const alvoFicha = (extra = {}) => ({ vida: stat(V), mana: stat(100000), reducoesDano: [], iniciativa: 10, destreza: { base: 50 }, ...extra });
const comMarca = (stacks) => alvoFicha({ condicoes: [{ id: 'cond_1', stacks }] });
const comSono = (stacks) => alvoFicha({ condicoes: [{ id: 'dormindo', stacks }] });
const poder = (extra = {}) => ({ id: 'p1', nome: 'Palma', ativa: true, ...extra });
const area = (...alvos) => [{ tipo: 'acerto', nome: 'Heroi', ts: 1, alvosArea: alvos.map(([n, acertou]) => ({ alvoId: `pj:${n}`, nome: n, acertou })) }];

function montar({ alvoSelecionado = 'pj:Bruno', personagens = { Bruno: alvoFicha() }, poderes = [], feedCombate = [] } = {}) {
    const minhaFicha = { poderes, inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, combate: {}, iniciativa: 10, vida: stat(500000) };
    mockState = {
        minhaFicha, meuNome: 'Heroi', personagens, alvoSelecionado,
        updateFicha: vi.fn((cb) => cb(minhaFicha)), setAbaAtiva: vi.fn(), abaAtiva: 'aba-ataque', feedCombate,
        ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), cenario: { zonas: [] },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    useStore.getState = () => mockState;
    render(<AtaqueFormProvider><Harness /></AtaqueFormProvider>);
}
const atacar = () => act(() => { probe.rolarDano(); });
const camposDe = (nome) => salvarCamposPersonagem.mock.calls.filter(c => c[0] === nome).map(c => c[1]);
const vidaGravada = (nome) => aplicarDanoDireto.mock.calls.filter(c => c[0] === nome).map(c => c[1]);

beforeEach(() => {
    vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true);
    registrarEstadosDaMesa({ cond_1: { nome: 'Marca', mecanica: { danoAtingido: '1d1' } } });
    calcularDano.mockReturnValue({ dano: 1000, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); registrarEstadosDaMesa({}); });

describe('Ataque: dano extra de estados do alvo (danoAtingido)', () => {
    it('alvo unico com 2 cargas: +2 de dano, somado antes da Disputa', () => {
        montar({ personagens: { Bruno: comMarca(2) } });
        atacar();
        expect(aplicarDisputaAoDano).toHaveBeenCalledWith(1002, expect.anything());
        expect(vidaGravada('Bruno')).toEqual([V - 1002 * FATOR]);
        const textos = JSON.stringify(enviarParaFeed.mock.calls);
        expect(textos).toContain('+2 de dano');
    });
    it('alvo sem a condicao: dano normal', () => {
        montar();
        atacar();
        expect(aplicarDisputaAoDano).toHaveBeenCalledWith(1000, expect.anything());
        expect(vidaGravada('Bruno')).toEqual([V - 1000 * FATOR]);
    });
    it('alvo com Imunidade total nao soma', () => {
        montar({ personagens: { Bruno: { ...comMarca(2), combate: { imunidadeTotal: { turnosRestantes: 2 } } } } });
        atacar();
        expect(vidaGravada('Bruno')).toEqual([V]); // vida intocada, nem o dano nem o extra entram
        expect(aplicarDisputaAoDano).not.toHaveBeenCalledWith(1002, expect.anything());
    });
    it('formula livre (rolarDanoCustomizado) tambem soma', () => {
        montar({ personagens: { Bruno: comMarca(3) } });
        act(() => { probe.rolarDanoCustomizado('1000'); });
        expect(vidaGravada('Bruno')).toEqual([V - 1003 * FATOR]);
    });
    it('area: soma so no alvo que tem a condicao', () => {
        montar({ alvoSelecionado: null, personagens: { Bruno: comMarca(2), Carla: alvoFicha() }, feedCombate: area(['Bruno', true], ['Carla', true]) });
        atacar();
        expect(vidaGravada('Bruno')).toEqual([V - 1002 * FATOR]);
        expect(vidaGravada('Carla')).toEqual([V - 1000 * FATOR]);
        expect(aplicarDisputaAoDano).toHaveBeenCalledWith(1002, expect.anything());
        expect(aplicarDisputaAoDano).toHaveBeenCalledWith(1000, expect.anything());
    });
    it('area: alvo que nao foi acertado nao soma nem sofre', () => {
        montar({ alvoSelecionado: null, personagens: { Bruno: comMarca(2), Carla: alvoFicha() }, feedCombate: area(['Bruno', false], ['Carla', true]) });
        atacar();
        expect(vidaGravada('Bruno')).toEqual([]);
    });
});

describe('Ataque: Dormindo', () => {
    it('golpe comum em quem dorme (3) tira 1 stack e grava uma vez', () => {
        montar({ personagens: { Bruno: comSono(3) } });
        atacar();
        expect(camposDe('Bruno')).toEqual([{ condicoes: [{ id: 'dormindo', stacks: 2 }] }]);
    });
    it('1 stack: acorda (condicoes apagadas)', () => {
        montar({ personagens: { Bruno: comSono(1) } });
        atacar();
        expect(camposDe('Bruno')).toEqual([{ condicoes: null }]);
    });
    it('golpe que adormece nao acorda com o proprio dano', () => {
        montar({ poderes: [poder({ aplicaEstados: [{ id: 'dormindo', stacks: 2 }] })] });
        atacar();
        const c = camposDe('Bruno');
        expect(c).toHaveLength(1);
        expect(c[0].condicoes.find(x => x.id === 'dormindo').stacks).toBe(2);
        expect(vidaGravada('Bruno')).toEqual([V - 1000 * FATOR]);
    });
    it('reusos tiram 1 stack por reuso (3 -> 2 -> 1 -> acorda), sem reler o store', () => {
        calcularDano.mockReturnValue({ dano: 1, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
        montar({ personagens: { Bruno: comSono(3) }, poderes: [poder({ reutilizacao: { porAlvos: { 1: 3 } } })] });
        atacar();
        expect(calcularDano.mock.calls.length).toBe(4);
        expect(camposDe('Bruno')).toEqual([
            { condicoes: [{ id: 'dormindo', stacks: 2 }] },
            { condicoes: [{ id: 'dormindo', stacks: 1 }] },
            { condicoes: null },
        ]);
    });
    it('reusos em area: cada alvo perde 1 stack por golpe', () => {
        calcularDano.mockReturnValue({ dano: 1, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
        montar({
            alvoSelecionado: null, personagens: { Bruno: comSono(3), Carla: comSono(3) },
            poderes: [poder({ reutilizacao: { porAlvos: { 2: 1 } } })], feedCombate: area(['Bruno', true], ['Carla', true]),
        });
        atacar();
        expect(calcularDano.mock.calls.length).toBe(2);
        [ 'Bruno', 'Carla' ].forEach(n => expect(camposDe(n)).toEqual([
            { condicoes: [{ id: 'dormindo', stacks: 2 }] },
            { condicoes: [{ id: 'dormindo', stacks: 1 }] },
        ]));
    });
    it('reusos com danoAtingido: cada reuso soma de novo', () => {
        calcularDano.mockReturnValue({ dano: 1, letalidade: 0, rolagem: '', rolagemMagica: '', atributosUsados: '', detalheEnergia: '', armaStr: '', detalheConta: '' });
        montar({ personagens: { Bruno: comMarca(2) }, poderes: [poder({ reutilizacao: { porAlvos: { 1: 1 } } })] });
        atacar();
        const vidas = vidaGravada('Bruno');
        expect(vidas).toHaveLength(2);
        expect(vidas[0]).toBe(V - 3 * FATOR);
        expect(vidas[1]).toBe(V - 6 * FATOR);
    });
});
