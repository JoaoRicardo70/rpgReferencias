import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem, salvarCenarioCompleto } from '../../services/firebase-sync';

// Golpe em área do Mapa atinge os NPCs vizinhos; o Mestre mexe nas Ações de um NPC.

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../core/engine', async (importOriginal) => ({
    ...(await importOriginal()),
    calcularAcerto: vi.fn(() => ({ acertoTotal: 50, rolagem: '1d20' })),
}));
vi.mock('../../services/imagemFicha', () => ({
    imagemParaCenario: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
}));

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    salvarCenarioCompleto: vi.fn(),
    zerarIniciativaGlobal: vi.fn(),
    aplicarDanoDireto: vi.fn(),
    aplicarFadigaDireta: vi.fn(),
    aplicarElementoDireto: vi.fn(),
    aplicarElementoNivelDireto: vi.fn(),
    salvarCamposPersonagem: vi.fn(),
}));

function fichaBase(overrides = {}) {
    const barra = (b) => ({ base: b, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mAbsoluto: 1.0, mUnico: '1.0', atual: b, regeneracao: 0 });
    return {
        iniciativa: 0,
        posicao: { x: 0, y: 0, z: 0, cenaId: 'default' },
        acoes: { padrao: { max: 2, atual: 2 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } },
        vida: barra(5000000), mana: barra(1000000), aura: barra(1000000), chakra: barra(1000000), corpo: barra(1000000),
        forca: { base: 1000000 }, destreza: { base: 1000000 }, inteligencia: { base: 1000000 },
        sabedoria: { base: 1000000 }, energiaEsp: { base: 1000000 }, carisma: { base: 1000000 },
        stamina: { base: 1000000 }, constituicao: { base: 1000000 },
        multiplicadorVida: 1, multiplicadorMorte: 1, divisores: {},
        poderes: [], inventario: [], passivas: [], dominios: {},
        combate: { fadigaTurnos: 0, fadigaPorTurno: 5, fadigaExtra: 0 },
        ...overrides,
    };
}

let probe;
function Harness() { probe = useMapaForm(); return null; }

function montar({ ficha, nome = 'Mestre', isMestre = true, personagens = {}, alvoSelecionado = null, atorCombate = null }) {
    const state = {
        minhaFicha: ficha, meuNome: nome, personagens, atorCombate,
        updateFicha: vi.fn((cb) => cb(ficha)),
        feedCombate: [], isMestre, mesaCriador: 'Mestre', alvoSelecionado, abaAtiva: 'mapa',
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<MapaFormProvider><Harness /></MapaFormProvider>);
}

const npc = (x, y, extra = {}) => fichaBase({ isNPC: true, posicao: { x, y, z: 0, cenaId: 'default' }, ...extra });
const acertosNoFeed = () => enviarParaFeed.mock.calls.map(c => c[0]).filter(f => f.tipo === 'acerto');
const armaArea = (areaQuad) => [{ tipo: 'arma', equipado: true, areaQuad }];

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('MapaFormContext.rolarAcertoRapido - golpe em área sobre NPCs', () => {
    it('o alvo escolhido e os NPCs dentro do raio entram; NPC longe e jogador ficam de fora', () => {
        montar({
            ficha: fichaBase({ inventario: armaArea(2) }),
            personagens: { Orc: npc(10, 10), 'Orc (2)': npc(11, 10), Longe: npc(25, 25), Ana: fichaBase({ posicao: { x: 10, y: 11, z: 0, cenaId: 'default' } }) },
            alvoSelecionado: 'pj:Orc',
        });
        act(() => { probe.rolarAcertoRapido(); });
        const nomes = acertosNoFeed()[0].alvosArea.map(a => a.nome).sort();
        expect(nomes).toEqual(['Orc', 'Orc (2)']);
        expect(acertosNoFeed()[0].alvosArea.find(a => a.nome === 'Orc (2)').alvoId).toBe('pj:Orc (2)');
    });

    it('sem área, só o alvo escolhido', () => {
        montar({
            ficha: fichaBase(),
            personagens: { Orc: npc(10, 10), 'Orc (2)': npc(11, 10) },
            alvoSelecionado: 'pj:Orc',
        });
        act(() => { probe.rolarAcertoRapido(); });
        expect(acertosNoFeed()[0].alvosArea.map(a => a.nome)).toEqual(['Orc']);
    });

    it('NPC em outra cena não entra', () => {
        montar({
            ficha: fichaBase({ inventario: armaArea(3) }),
            personagens: { Orc: npc(10, 10), Outro: fichaBase({ isNPC: true, posicao: { x: 10, y: 11, z: 0, cenaId: 'outra' } }) },
            alvoSelecionado: 'pj:Orc',
        });
        act(() => { probe.rolarAcertoRapido(); });
        expect(acertosNoFeed()[0].alvosArea.map(a => a.nome)).toEqual(['Orc']);
    });
});

describe('MapaFormContext.toggleActionDot - Mestre e NPC', () => {
    it('Mestre gasta uma Ação do NPC: grava só o campo acoes dele', () => {
        const orc = npc(1, 1);
        montar({ ficha: fichaBase(), personagens: { Orc: orc } });
        act(() => { probe.toggleActionDot('padrao', true, 'Orc'); });
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        const [nome, campos] = salvarCamposPersonagem.mock.calls[0];
        expect(nome).toBe('Orc');
        expect(Object.keys(campos)).toEqual(['acoes']);
        expect(campos.acoes.padrao.atual).toBe(1);
        expect(orc.acoes.padrao.atual).toBe(2);
    });

    it('jogador comum não mexe nas Ações de um NPC', () => {
        montar({ ficha: fichaBase(), nome: 'Joao', isMestre: false, personagens: { Orc: npc(1, 1) } });
        act(() => { probe.toggleActionDot('padrao', true, 'Orc'); });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });

    it('Mestre não grava nas Ações de um jogador (não-NPC)', () => {
        montar({ ficha: fichaBase(), personagens: { Ana: fichaBase() } });
        act(() => { probe.toggleActionDot('padrao', true, 'Ana'); });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
});

describe('MapaFormContext - mover o NPC em que o Mestre atua', () => {
    it('com ator NPC: o clique marca o destino do NPC e confirmar grava só a posição dele', () => {
        const mestre = fichaBase({ posicao: undefined });
        montar({ ficha: mestre, personagens: { Toga: npc(1, 1) }, atorCombate: { nome: 'Toga' } });
        expect(probe.nomeMovimento).toBe('Toga');
        expect(probe.estouNoMapa).toBe(true);
        act(() => { probe.pedirMovimento(5, 6); });
        expect(probe.movimentoPendente).toEqual({ x: 5, y: 6 });
        act(() => { probe.confirmarMovimento(); });
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        const [nome, campos] = salvarCamposPersonagem.mock.calls[0];
        expect(nome).toBe('Toga');
        expect(campos['posicoes/default']).toEqual({ x: 5, y: 6, z: 0, cenaId: 'default' });
        expect(campos.posicao).toMatchObject({ x: 5, y: 6 });
    });

    it('NPC ainda fora do Mapa: o Mapa pede para colocar o NPC (não o Mestre) e o clique o coloca', () => {
        montar({ ficha: fichaBase(), personagens: { Toga: fichaBase({ isNPC: true, posicao: undefined }) }, atorCombate: { nome: 'Toga' } });
        expect(probe.nomeMovimento).toBe('Toga');
        expect(probe.estouNoMapa).toBe(false);
        act(() => { probe.pedirMovimento(2, 2); });
        act(() => { probe.confirmarMovimento(); });
        expect(salvarCamposPersonagem.mock.calls[0][0]).toBe('Toga');
    });

    it('sem ator: o movimento continua sendo do próprio personagem (ficha própria, sem gravar em NPC)', () => {
        const eu = fichaBase();
        montar({ ficha: eu, personagens: { Toga: npc(1, 1) } });
        expect(probe.nomeMovimento).toBe('Mestre');
        act(() => { probe.pedirMovimento(3, 3); });
        act(() => { probe.confirmarMovimento(); });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(eu.posicao).toMatchObject({ x: 3, y: 3 });
    });
});

describe('MapaFormContext - criar cena com cenário pronto', () => {
    it('sem nome: avisa e não cria', () => {
        montar({ ficha: fichaBase() });
        let r;
        act(() => { r = probe.criarCenaComCenario({ bioma: 'floresta', semente: 5, detalhe: 'simples' }); });
        expect(r).toBe(false);
        expect(window.alert).toHaveBeenCalled();
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });

    it('com nome: grava a cena só com { bioma, semente, detalhe } (sem imagem) e a deixa em vista', () => {
        montar({ ficha: fichaBase() });
        act(() => { probe.setNovaCenaNome('Floresta Sombria'); });
        let r;
        act(() => { r = probe.criarCenaComCenario({ bioma: 'floresta', semente: 5, detalhe: 'elaborado' }); });
        expect(r).toBe(true);
        expect(salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        const lista = salvarCenarioCompleto.mock.calls[0][0].lista;
        const nova = Object.values(lista).find(c => c.nome === 'Floresta Sombria');
        expect(nova).toMatchObject({ img: '', fundo: { bioma: 'floresta', semente: 5, detalhe: 'elaborado' } });
    });

    it('bioma inválido não cria nada', () => {
        montar({ ficha: fichaBase() });
        act(() => { probe.setNovaCenaNome('X'); });
        let r;
        act(() => { r = probe.criarCenaComCenario({ bioma: 'lua' }); });
        expect(r).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });

    it('jogador comum não cria cenas', () => {
        montar({ ficha: fichaBase(), nome: 'Joao', isMestre: false });
        let r;
        act(() => { r = probe.criarCenaComCenario({ bioma: 'neve', semente: 1 }); });
        expect(r).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });
});

describe('MapaFormContext - trocar o cenário de uma cena já criada', () => {
    const cenaDefault = () => useStore.getState().cenario.lista.default;

    it('grava só o fundo da cena e preserva o resto', () => {
        montar({ ficha: fichaBase() });
        act(() => { probe.definirFundoDaCena('default', { bioma: 'neve', semente: 3, detalhe: 'elaborado' }); });
        expect(salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        const salva = salvarCenarioCompleto.mock.calls[0][0].lista.default;
        expect(salva).toMatchObject({ nome: 'Cena', escala: 1.5, fundo: { bioma: 'neve', semente: 3, detalhe: 'elaborado' } });
    });

    it('bioma inválido, cena inexistente e jogador comum não gravam nada', () => {
        montar({ ficha: fichaBase() });
        let r1; let r2;
        act(() => { r1 = probe.definirFundoDaCena('default', { bioma: 'lua' }); r2 = probe.definirFundoDaCena('nao-existe', { bioma: 'neve' }); });
        expect(r1).toBe(false); expect(r2).toBe(false);
        cleanup();
        montar({ ficha: fichaBase(), nome: 'Joao', isMestre: false });
        let r3;
        act(() => { r3 = probe.definirFundoDaCena('default', { bioma: 'neve' }); });
        expect(r3).toBe(false);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });

    it('voltar à imagem sem imagem enviada: avisa e não grava', () => {
        montar({ ficha: fichaBase() });
        cenaDefault().fundo = { bioma: 'neve', semente: 1, detalhe: 'simples' };
        let r;
        act(() => { r = probe.definirFundoDaCena('default', null); });
        expect(r).toBe(false);
        expect(window.alert).toHaveBeenCalled();
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
    });

    it('voltar à imagem com imagem enviada: remove só o fundo gerado', () => {
        montar({ ficha: fichaBase() });
        cenaDefault().img = 'https://x/mapa.png';
        cenaDefault().fundo = { bioma: 'neve', semente: 1, detalhe: 'simples' };
        act(() => { probe.definirFundoDaCena('default', null); });
        const salva = salvarCenarioCompleto.mock.calls[0][0].lista.default;
        expect(salva.fundo).toBeUndefined();
        expect(salva.img).toBe('https://x/mapa.png');
    });
});
