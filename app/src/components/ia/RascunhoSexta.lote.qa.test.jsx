import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
}));
const destaque = vi.hoisted(() => ({ rolar: vi.fn() }));
vi.mock('../../core/destaqueSexta', async (orig) => ({ ...(await orig()), rolarAteODestaque: destaque.rolar }));

import RascunhoSexta from './RascunhoSexta';
import useStore from '../../stores/useStore';
import { VALIDADE_ACAO_RASCUNHO_MS as VALIDADE } from '../../core/rascunhoSexta';

let seq = 0;
const rasc = (nome, over = {}) => ({
    id: `lote${++seq}`, tipo: 'magia', campo: 'ataquesElementais', versao: 1, em: Date.now(), dono: 'Joao',
    objeto: { nome, elemento: 'Fogo' }, ...over,
});
const NOMES = ['Bola de Fogo', 'Lança Rubra', 'Sol Menor'];
const tres = () => {
    const l = NOMES.map(n => rasc(n));
    l.forEach(r => useStore.getState().setRascunhoSexta(r));
    return l;
};
const montar = () => {
    const u = render(<RascunhoSexta campo="ataquesElementais" />);
    act(() => { vi.advanceTimersByTime(6000); });
    return u;
};
const caixas = (c) => Array.from(c.querySelectorAll('.sexta-rascunho'));
const botoes = (el) => Array.from(el.querySelectorAll('.sexta-rascunho-acoes button'));

beforeEach(() => {
    vi.useFakeTimers();
    destaque.rolar.mockClear();
    window.matchMedia = undefined;
    useStore.setState({ meuNome: 'Joao', isMestre: false, rascunhoSexta: null, rascunhosSexta: [], acaoRascunhoSexta: null, personagens: {} });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('RascunhoSexta com vários rascunhos', () => {
    it('renderiza os 3, na ordem', () => {
        tres();
        const { container } = montar();
        const c = caixas(container);
        expect(c).toHaveLength(3);
        NOMES.forEach((n, i) => expect(c[i].textContent).toContain(n));
    });
    it('não mostra rascunhos de outro campo nem de outro dono', () => {
        tres();
        useStore.getState().setRascunhoSexta(rasc('Espada', { tipo: 'item', campo: 'inventario' }));
        useStore.getState().setRascunhoSexta(rasc('Alheia', { dono: 'Outro' }));
        const { container } = montar();
        expect(caixas(container)).toHaveLength(3);
        expect(container.textContent).not.toMatch(/Espada|Alheia/);
    });
    it('✕ em um deles mantém os outros 2', () => {
        const [a, b, c] = tres();
        const { container } = montar();
        fireEvent.click(screen.getAllByLabelText('Esconder o rascunho')[1]);
        expect(caixas(container)).toHaveLength(2);
        expect(container.textContent).not.toContain(b.objeto.nome);
        expect(useStore.getState().rascunhosSexta.map(r => r.id)).toEqual([a.id, c.id]);
        expect(useStore.getState().rascunhoSexta.id).toBe(c.id);
    });
    it('só o mais recente recebe o ref de rolagem; removê-lo não passa o ref a outro', () => {
        tres();
        const { container } = montar();
        const els = destaque.rolar.mock.calls.map(x => x[0]).filter(Boolean);
        expect(els.length).toBeGreaterThan(0);
        expect(els.every(e => e === caixas(container)[2])).toBe(true);
        destaque.rolar.mockClear();
        act(() => { fireEvent.click(screen.getAllByLabelText('Esconder o rascunho')[2]); });
        expect(destaque.rolar.mock.calls.filter(x => x[0])).toHaveLength(0);
    });
    it('pedido pendente desabilita todos; "Aguarde" só no dono', () => {
        tres();
        const { container } = montar();
        act(() => { fireEvent.click(botoes(caixas(container)[1])[0]); });
        const c = caixas(container);
        c.forEach(x => expect(botoes(x).every(b => b.disabled)).toBe(true));
        expect(c.map(x => /Aguarde/.test(x.textContent))).toEqual([false, true, false]);
    });
    it('pedido parado cujo dono não está na tela é esquecido por outro rascunho', () => {
        tres();
        const { container } = montar();
        act(() => { useStore.setState({ acaoRascunhoSexta: { id: 'sumido', acao: 'aprovar', em: Date.now() } }); });
        act(() => { vi.advanceTimersByTime(VALIDADE + 1); });
        expect(useStore.getState().acaoRascunhoSexta).toBeNull();
        expect(botoes(caixas(container)[0])[0].disabled).toBe(false);
    });
    it.each([['rodando'], ['aguardando']])('pedido %s de outro rascunho não expira', (flag) => {
        tres();
        montar();
        act(() => { useStore.setState({ acaoRascunhoSexta: { id: 'sumido', acao: 'aprovar', em: Date.now(), [flag]: true } }); });
        act(() => { vi.advanceTimersByTime(VALIDADE * 3); });
        expect(useStore.getState().acaoRascunhoSexta).toMatchObject({ [flag]: true });
    });
});
