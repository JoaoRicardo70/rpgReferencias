import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('firebase/database', () => ({
    ref: vi.fn((db, caminho) => caminho),
    set: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve()),
    runTransaction: vi.fn(() => Promise.resolve()),
}));
vi.mock('./firebase-config', () => ({ db: {} }));
vi.mock('./firebase-sync', () => ({ salvarCamposPersonagem: vi.fn(), salvarCaminhosDoCenario: vi.fn(), enviarParaFeed: vi.fn() }));

import { set, remove, runTransaction } from 'firebase/database';
import { salvarCamposPersonagem, salvarCaminhosDoCenario } from './firebase-sync';
import useStore, { fichaPadrao } from '../stores/useStore';
import { criarPosGolpe } from './posGolpe';
import { pedirEmpurrao } from './empurrao';
import { invocarCopias, dispensarInvocacoes } from './invocacao';

const sombra = { combate: { imuneExceto: { marcas: ['selo'], origem: 'Limbo' } }, posicoes: { default: { x: 1, y: 1 } } };
const inicial = useStore.getState();
beforeEach(() => { vi.clearAllMocks(); useStore.setState(inicial, true); });
afterEach(() => useStore.setState(inicial, true));

describe('posGolpe com marcas', () => {
    const alvo = { isPersonagem: true, personagemNome: 'Sombra', nome: 'Sombra', ficha: sombra };
    const estados = [{ id: 'lento', stacks: 1 }];

    it('sem Selo: dano 0, sem estados, escrita ou acerto', () => {
        const p = criarPosGolpe({ estados });
        expect(p.aplicar('id', alvo, 500)).toBe(0);
        expect(p.causouDano()).toBe(false);
        expect(p.alvoAtingido()).toBeNull();
        expect(p.resultado().textos.join(' ')).toContain('Selo');
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('com Selo: o golpe passa', () => {
        const p = criarPosGolpe({ estados, marcas: ['selo'] });
        expect(p.aplicar('id', alvo, 500)).toBe(500);
        expect(p.causouDano()).toBe(true);
        expect(salvarCamposPersonagem).toHaveBeenCalled();
    });
    it('usa a ficha mais fresca do store', () => {
        useStore.setState({ personagens: { Sombra: sombra } });
        const p = criarPosGolpe({});
        expect(p.aplicar('id', { ...alvo, ficha: {} }, 10)).toBe(0);
    });
});

describe('pedirEmpurrao com marcas', () => {
    const montar = () => useStore.setState({ cenario: { arremessoManual: true }, personagens: { Sombra: sombra, Orc: { posicoes: { default: { x: 2, y: 2 } } } }, meuNome: 'Alice', minhaFicha: {} });
    const pedir = (marcas) => pedirEmpurrao({ atacante: 'Alice', alvos: ['Sombra', 'Orc'], casas: 2, fonte: 'G', marcas });

    it('sem a marca o imune fica de fora', () => {
        montar();
        expect(pedir(undefined)).toEqual(['Orc']);
        expect(Object.values(salvarCaminhosDoCenario.mock.calls[0][0]).map(p => p.alvo)).toEqual(['Orc']);
    });
    it('com Selo os dois entram', () => {
        montar();
        expect(pedir(['selo'])).toEqual(['Sombra', 'Orc']);
    });
});

describe('services/invocacao', () => {
    const dono = () => ({ ...JSON.parse(JSON.stringify(fichaPadrao)), posicoes: { default: { x: 3, y: 3 } } });
    const poder = { id: 9, nome: 'Limbo' };
    const chamar = (extra = {}) => invocarCopias({ dono: 'Natsu', fichaDono: dono(), poder, invoca: { quantidade: '1d4' }, rolar: () => 2, ...extra });

    it('sem mesa ou sem dados devolve erro e não escreve', async () => {
        useStore.setState({ mesaId: '' });
        expect((await chamar()).erro).toContain('conexão');
        useStore.setState({ mesaId: 'm' });
        expect((await chamar({ invoca: null })).erro).toBeTruthy();
        expect(set).not.toHaveBeenCalled();
    });
    it('rola o dado, grava cada cópia cheia e não mexe em ocultos se visível', async () => {
        useStore.setState({ mesaId: 'm', personagens: {} });
        const r = await chamar({ alvo: 'Orc' });
        expect(r).toEqual({ nomes: ['Sombra 1 de Natsu', 'Sombra 2 de Natsu'], quantidade: 2, rolagem: '1d4' });
        expect(set).toHaveBeenCalledTimes(2);
        expect(set.mock.calls[0][0]).toBe('mesas/m/personagens/Sombra 1 de Natsu');
        expect(set.mock.calls[0][1].vida.atual).toBeGreaterThan(0);
        expect(set.mock.calls[0][1].invocacao.alvo).toBe('Orc');
        expect(runTransaction).not.toHaveBeenCalled();
    });
    it('invisíveis entram nos ocultos ANTES da ficha, preservando os do Mestre', async () => {
        useStore.setState({ mesaId: 'm', personagens: {} });
        await chamar({ invoca: { quantidade: 1, invisivel: true } });
        expect(runTransaction.mock.invocationCallOrder[0]).toBeLessThan(set.mock.invocationCallOrder[0]);
        const atualizar = runTransaction.mock.calls[0][1];
        expect(atualizar(['Chefe'])).toEqual(['Chefe', 'Sombra 1 de Natsu']);
        expect(atualizar(null)).toEqual(['Sombra 1 de Natsu']);
    });
    it('dispensa só as da fonte e tira os nomes dos ocultos; a nova invocação substitui a antiga', async () => {
        const copia = (fonte) => ({ invocacao: { dono: 'Natsu', fonte: { id: fonte } } });
        useStore.setState({ mesaId: 'm', personagens: { 'Sombra 1 de Natsu': copia(9), 'Sombra 2 de Natsu': copia(8) } });
        expect(await dispensarInvocacoes('Natsu', 9)).toEqual(['Sombra 1 de Natsu']);
        expect(remove).toHaveBeenCalledTimes(1);
        expect(runTransaction.mock.calls[0][1]({ a: 'Sombra 1 de Natsu', b: 'Chefe' })).toEqual(['Chefe']);
        const r = await chamar({ invoca: { quantidade: 2 } });
        expect(r.nomes).toEqual(['Sombra 1 de Natsu', 'Sombra 3 de Natsu']);
    });
    it('nada para dispensar não escreve', async () => {
        useStore.setState({ mesaId: 'm', personagens: {} });
        expect(await dispensarInvocacoes('Natsu')).toEqual([]);
        expect(await dispensarInvocacoes('')).toEqual([]);
        expect(remove).not.toHaveBeenCalled();
    });
});
