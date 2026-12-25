import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import ReacaoPrompt from './ReacaoPrompt';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), salvarCamposPersonagem: vi.fn(),
}));

const cenario = (extra = {}) => ({ ativa: 'c1', lista: { c1: { escala: 1.5 } }, turnoAtualIndex: 0, ...extra });
const pos = (x, y) => ({ x, y, z: 0, cenaId: 'c1' });
const inimigo = (x, y = 0) => ({ bio: {}, isNPC: true, posicao: pos(x, y), iniciativa: 5, vida: { atual: 10 }, poderes: [] });
const acoes = (r) => ({ padrao: { max: 2, atual: 2, extra: 0 }, bonus: { max: 2, atual: 2, extra: 0 }, reacao: { max: 2, atual: r, extra: 0 } });
const heroi = (reacoes = 2) => ({
    bio: {}, posicao: pos(0, 0), iniciativa: 10, vida: { atual: 10 }, combate: {}, ataquesElementais: [], acoes: acoes(reacoes),
    poderes: [{ id: 1, nome: 'Circulo', ativa: true, dominioSimples: { raio: 2 }, efeitos: [], efeitosPassivos: [] }],
});
const st = () => useStore.getState();
const dialogo = () => screen.queryByRole('dialog');
const texto = () => (dialogo() ? dialogo().textContent : '');
const mover = (mapa, extra = {}) => act(() => { useStore.setState({ personagens: Object.fromEntries(Object.entries(mapa).map(([n, x]) => [n, inimigo(...[].concat(x))])), ...extra }); });
function montar({ reacoes = 2, mapa = { Goblin: 9 } } = {}) {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: heroi(reacoes), personagens: {}, cenario: cenario(), feedCombate: [], avisosAcao: [], cegueira: null, isMestre: false });
    mover(mapa);
    return render(<ReacaoPrompt />);
}
const recusar = () => fireEvent.click(screen.getByText('Não reagir'));
const reagir = () => fireEvent.click(screen.getByText(/REAGIR/));

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('ReacaoPrompt: movimento no Dominio Simples', () => {
    it('primeira vista dentro nao pergunta; mover pergunta; entrar usa outra frase', () => {
        montar({ mapa: { Goblin: 1 } });
        expect(dialogo()).toBeNull();
        mover({ Goblin: 2 });
        expect(texto()).toContain('Goblin se moveu dentro do seu Domínio Simples.');
        expect(screen.getByRole('checkbox').checked).toBe(true);
    });
    it('entrou', () => {
        montar();
        mover({ Goblin: 2 });
        expect(texto()).toContain('Goblin entrou no seu Domínio Simples.');
    });
    it('reagir gasta 1 Reacao e publica "contra o movimento de"', () => {
        montar();
        mover({ Goblin: 2 });
        reagir();
        expect(st().minhaFicha.acoes.reacao.atual).toBe(1);
        const feed = enviarParaFeed.mock.calls.map(c => c[0].texto);
        expect(feed).toHaveLength(1);
        expect(feed[0]).toContain('Heroi usou Reação contra o movimento de Goblin: Domínio Simples (Circulo)');
        expect(st().minhaFicha.combate.reacoesPendentes).toEqual([]);
        expect(dialogo()).toBeNull();
    });
    it('uma pergunta por inimigo por turno; turno novo pergunta de novo', () => {
        montar();
        mover({ Goblin: 2 }); recusar();
        mover({ Goblin: 1 });
        expect(dialogo()).toBeNull();
        act(() => { useStore.setState({ cenario: cenario({ turnoAtualIndex: 1 }) }); });
        expect(dialogo()).toBeNull();
        mover({ Goblin: 2 });
        expect(texto()).toContain('Goblin se moveu');
    });
    it('dois juntos: um depois do outro', () => {
        montar({ mapa: { Goblin: 9, Vilao: [9, 1] } });
        mover({ Goblin: 2, Vilao: [2, 1] });
        expect(texto()).toContain('Goblin entrou');
        recusar();
        expect(texto()).toContain('Vilao entrou');
        recusar();
        expect(dialogo()).toBeNull();
    });
    it('quem saiu enquanto esperava nao e oferecido', () => {
        montar({ mapa: { Goblin: 9, Vilao: [9, 1] } });
        mover({ Goblin: 2, Vilao: [2, 1] });
        mover({ Goblin: 2, Vilao: [9, 1] });
        recusar();
        expect(dialogo()).toBeNull();
    });
    it('sem Reacao nao pergunta', () => {
        montar({ reacoes: 0 });
        mover({ Goblin: 2 });
        expect(dialogo()).toBeNull();
    });
    it('gastou a ultima Reacao: o segundo nao e perguntado', () => {
        montar({ reacoes: 1, mapa: { Goblin: 9, Vilao: [9, 1] } });
        mover({ Goblin: 2, Vilao: [2, 1] });
        reagir();
        expect(dialogo()).toBeNull();
    });
    it('token oculto nao pergunta', () => {
        montar();
        mover({ Goblin: 2 }, { cenario: cenario({ tokensOcultos: ['Goblin'] }) });
        expect(dialogo()).toBeNull();
    });
    it('ataque e movimento no mesmo instante: ataque primeiro, movimento depois', () => {
        montar();
        act(() => {
            useStore.setState({
                personagens: { Goblin: inimigo(2), Vilao: inimigo(9) },
                feedCombate: [{ tipo: 'acerto', nome: 'Vilao', ts: Date.now(), alvosArea: [{ nome: 'Heroi', acertou: true }] }],
            });
        });
        expect(screen.getAllByRole('dialog')).toHaveLength(1);
        expect(texto()).toContain('Vilao atacou você e ACERTOU');
        recusar();
        expect(texto()).toContain('Goblin entrou no seu Domínio Simples.');
    });
    it('movimento aberto, ataque depois: o ataque nao se perde', () => {
        montar();
        mover({ Goblin: 2 });
        act(() => { useStore.setState({ feedCombate: [{ tipo: 'acerto', nome: 'Vilao', ts: Date.now(), alvosArea: [{ nome: 'Heroi', acertou: true }] }] }); });
        expect(texto()).toContain('Goblin entrou');
        recusar();
        expect(texto()).toContain('Vilao atacou');
    });
});
