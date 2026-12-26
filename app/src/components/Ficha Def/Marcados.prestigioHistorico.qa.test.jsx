import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('firebase/database', async (original) => ({ ...(await original()), ref: (db, path) => ({ path }), push: h.push }));
vi.mock('../../services/firebase-config', () => ({ db: { fake: true }, database: { fake: true }, storage: {}, functions: {}, auth: { currentUser: { email: 'mestre@multiverso.rpg' } } }));
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), enviarParaFeed: vi.fn(),
}));

import MarcadosPanel from './Marcados';
import { FichaAlvoProvider } from './FichaAlvoContext';
import useStore from '../../stores/useStore';
import { proximaPagina } from './testeNavegacaoFicha';

const fichaInicial = structuredClone(useStore.getState().minhaFicha);
const ficha = (pontos) => ({ ...structuredClone(fichaInicial), prestigioPontosDisponiveis: pontos });
const gravados = () => h.push.mock.calls.map(c => c[1]);

beforeEach(() => {
    vi.clearAllMocks();
    h.push.mockImplementation(() => Promise.resolve());
    useStore.setState({ isMestre: true, meuNome: 'Heroi', mesaId: 'mesa1' });
    useStore.setState({ minhaFicha: ficha(2), personagens: { Vilao: ficha(10) }, avisosAcao: [] });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); useStore.setState({ isMestre: false, avisosAcao: [] }); });

async function digitar(valor, alvo) {
    const tela = <MarcadosPanel />;
    render(alvo ? <FichaAlvoProvider nome={alvo}>{tela}</FichaAlvoProvider> : tela);
    act(() => proximaPagina());
    const input = document.querySelector('.prestigio-pontos-box input');
    await act(async () => {
        fireEvent.focus(input);
        if (valor !== null) fireEvent.change(input, { target: { value: valor } });
        fireEvent.blur(input);
    });
}

describe('Marcados: mudar o campo de Pontos de Prestígio registra no histórico', () => {
    it('própria ficha: registra com o meu nome, origem ficha e a conta logada', async () => {
        await digitar('9');
        expect(useStore.getState().minhaFicha.prestigioPontosDisponiveis).toBe(9);
        expect(h.push.mock.calls[0][0].path).toBe('mesas/mesa1/prestigioHistorico');
        expect(gravados()).toHaveLength(1);
        expect(gravados()[0]).toMatchObject({ personagem: 'Heroi', antes: 2, depois: 9, delta: 7, origem: 'ficha', por: 'mestre' });
        expect('motivo' in gravados()[0]).toBe(false);
    });
    it('outro personagem (FichaAlvoProvider): registra o nome mostrado', async () => {
        await digitar('4', 'Vilao');
        expect(useStore.getState().personagens.Vilao.prestigioPontosDisponiveis).toBe(4);
        expect(useStore.getState().minhaFicha.prestigioPontosDisponiveis).toBe(2);
        expect(gravados()).toHaveLength(1);
        expect(gravados()[0]).toMatchObject({ personagem: 'Vilao', antes: 10, depois: 4, delta: -6 });
    });
    it('nome com caractere proibido é sanitizado, igual ao do lote', async () => {
        useStore.setState({ meuNome: 'Her.oi' });
        await digitar('9');
        expect(gravados()[0].personagem).toBe('Her_oi');
    });
    it('valor negativo vira 0 e o delta é o real', async () => {
        await digitar('-50');
        expect(gravados()[0]).toMatchObject({ depois: 0, delta: -2 });
    });
    it('sem mudança, campo vazio ou mesmo valor: não registra', async () => {
        await digitar(null); cleanup();
        await digitar(''); cleanup();
        await digitar('2');
        expect(h.push).not.toHaveBeenCalled();
    });
    it('falha do histórico: os pontos mudam e o Mestre é avisado', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        h.push.mockRejectedValue(new Error('x'));
        await digitar('9');
        expect(useStore.getState().minhaFicha.prestigioPontosDisponiveis).toBe(9);
        expect(useStore.getState().avisosAcao.map(a => a.tipo)).toEqual(['alerta']);
    });
    it('jogador comum não tem o campo e não registra', () => {
        useStore.setState({ isMestre: false });
        render(<MarcadosPanel />);
        act(() => proximaPagina());
        expect(document.querySelector('.prestigio-pontos-box input')).toBeNull();
        expect(h.push).not.toHaveBeenCalled();
    });
});
