import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react';

const auth = vi.hoisted(() => ({ currentUser: null }));
vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn() }));

import RascunhoSexta from './RascunhoSexta';
import useStore from '../../stores/useStore';
import { VALIDADE_ACAO_RASCUNHO_MS as VALIDADE } from '../../core/rascunhoSexta';

let n = 0;
const rasc = (over = {}) => ({ id: `q${++n}`, tipo: 'poder', campo: 'poderes', versao: 1, em: Date.now(), dono: 'Joao', objeto: { nome: 'Golpe' }, ...over });
const montar = (estado = {}, r = rasc()) => {
    useStore.setState({ rascunhoSexta: r, ...estado });
    const u = render(<RascunhoSexta campo="poderes" />);
    act(() => { vi.advanceTimersByTime(6000); });
    return { ...u, r };
};
const acao = () => useStore.getState().acaoRascunhoSexta;
const botao = (re) => screen.getByRole('button', { name: re });

beforeEach(() => {
    vi.useFakeTimers();
    window.matchMedia = undefined;
    auth.currentUser = null;
    useStore.setState({ meuNome: 'Joao', isMestre: false, rascunhoSexta: null, rascunhosSexta: [], acaoRascunhoSexta: null, personagens: {} });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('botões do rascunho', () => {
    it('Mestre aprova; jogador envia; botões não aparecem enquanto escreve', () => {
        useStore.setState({ rascunhoSexta: rasc(), isMestre: true });
        render(<RascunhoSexta campo="poderes" />);
        expect(screen.queryByRole('button', { name: /Aprovar/ })).toBeNull();
        cleanup();
        montar({ isMestre: true });
        expect(botao(/Aprovar e montar/)).toBeTruthy();
        cleanup();
        montar({ isMestre: false });
        expect(botao(/Enviar ao Mestre/)).toBeTruthy();
        expect(screen.queryByText(/Aprovar e montar/)).toBeNull();
    });
    it('criador logado aprova direto', () => {
        auth.currentUser = { email: 'natsu@x' };
        montar({ meuNome: 'Natsu' }, rasc({ dono: 'Natsu' }));
        expect(botao(/Aprovar e montar/)).toBeTruthy();
    });
    it('edição: Mestre vê Aplicar edição', () => {
        montar({ isMestre: true }, rasc({ edicao: { nome: 'Golpe', linhas: ['dano 2 → 3'] } }));
        expect(botao(/Aplicar edição/)).toBeTruthy();
    });
    it.each([[/Enviar ao Mestre/, 'aprovar'], [/Descartar/, 'descartar']])('clicar %s grava a ação e desabilita', (re, qual) => {
        const { r } = montar();
        fireEvent.click(botao(re));
        expect(acao()).toMatchObject({ id: r.id, acao: qual, em: expect.any(Number) });
        screen.getAllByRole('button').filter(b => b.textContent !== '✕').forEach(b => expect(b.disabled).toBe(true));
    });
    it('ação sem ninguém executar expira e reabilita', () => {
        montar();
        fireEvent.click(botao(/Enviar/));
        act(() => { vi.advanceTimersByTime(VALIDADE - 1); });
        expect(acao()).not.toBeNull();
        act(() => { vi.advanceTimersByTime(2); });
        expect(acao()).toBeNull();
        expect(botao(/Enviar/).disabled).toBe(false);
    });
    it.each([['aguardando'], ['rodando']])('ação %s não expira', (flag) => {
        montar();
        fireEvent.click(botao(/Enviar/));
        act(() => { useStore.setState({ acaoRascunhoSexta: { ...acao(), [flag]: true } }); });
        act(() => { vi.advanceTimersByTime(VALIDADE * 3); });
        expect(acao()).toMatchObject({ [flag]: true });
    });
    // Um pedido por vez (lote com vários rascunhos): enquanto o de outro rascunho espera, estes botões esperam também,
    // mas o "⏳ Aguarde" só aparece no rascunho do pedido.
    it('ação de outro rascunho desabilita os botões sem mostrar Aguarde', () => {
        montar({ acaoRascunhoSexta: { id: 'outro', acao: 'aprovar', em: Date.now() } });
        expect(botao(/Enviar/).disabled).toBe(true);
        expect(botao(/Enviar/).textContent).not.toMatch(/Aguarde/);
    });
});
