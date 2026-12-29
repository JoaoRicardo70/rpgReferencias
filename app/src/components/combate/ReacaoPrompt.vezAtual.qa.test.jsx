import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import ReacaoPrompt from './ReacaoPrompt';
import useStore from '../../stores/useStore';

// ---------------------------------------------------------------------------
// QA — ReacaoPrompt (Domínio Simples): o "turno" que limita uma pergunta por inimigo agora inclui cenario.vezAtualChave.
// Quando alguém sai da ordem, o índice pode se repetir (o herdeiro fica no mesmo índice): a chave nova conta como turno novo.
// Mesmo padrão de ReacaoPrompt.movimento.qa.test.jsx.
// ---------------------------------------------------------------------------

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), salvarCamposPersonagem: vi.fn(),
}));

const cenario = (extra = {}) => ({ ativa: 'c1', lista: { c1: { escala: 1.5 } }, turnoAtualIndex: 1, vezAtualChave: 'p:Goblin', vezAtualIndice: 1, ...extra });
const pos = (x, y) => ({ x, y, z: 0, cenaId: 'c1' });
const inimigo = (x) => ({ bio: {}, isNPC: true, posicao: pos(x, 0), iniciativa: 5, vida: { atual: 10 }, poderes: [] });
const heroi = () => ({
    bio: {}, posicao: pos(0, 0), iniciativa: 10, vida: { atual: 10 }, combate: {}, ataquesElementais: [],
    acoes: { padrao: { max: 2, atual: 2, extra: 0 }, bonus: { max: 2, atual: 2, extra: 0 }, reacao: { max: 3, atual: 3, extra: 0 } },
    poderes: [{ id: 1, nome: 'Circulo', ativa: true, dominioSimples: { raio: 2 }, efeitos: [], efeitosPassivos: [] }],
});
const dialogo = () => screen.queryByRole('dialog');
const mover = (x) => act(() => { useStore.setState({ personagens: { Goblin: inimigo(x) } }); });
const recusar = () => fireEvent.click(screen.getByText('Não reagir'));
function montar() {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: heroi(), personagens: {}, cenario: cenario(), feedCombate: [], avisosAcao: [], cegueira: null, isMestre: false });
    mover(9);
    return render(<ReacaoPrompt />);
}

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('ReacaoPrompt — turno identificado também pela vezAtualChave', () => {
    it('mesmo índice, mesma chave: não pergunta de novo', () => {
        montar();
        mover(2); recusar();
        act(() => { useStore.setState({ cenario: cenario() }); });
        mover(1);
        expect(dialogo()).toBeNull();
    });
    it('mesmo índice mas outra chave (o herdeiro de quem saiu): conta como turno novo e pergunta de novo', () => {
        montar();
        mover(2); recusar();
        act(() => { useStore.setState({ cenario: cenario({ vezAtualChave: 'p:Aliado' }) }); });
        mover(1);
        expect(dialogo()).not.toBeNull();
        expect(dialogo().textContent).toContain('Goblin se moveu');
    });
    it('cenário sem vezAtualChave (dados antigos) continua funcionando pelo índice', () => {
        montar();
        act(() => { useStore.setState({ cenario: cenario({ vezAtualChave: undefined }) }); });
        mover(2);
        expect(dialogo()).not.toBeNull();
        recusar();
        mover(1);
        expect(dialogo()).toBeNull();
        act(() => { useStore.setState({ cenario: cenario({ vezAtualChave: undefined, turnoAtualIndex: 2 }) }); });
        mover(2);
        expect(dialogo()).not.toBeNull();
    });
});
