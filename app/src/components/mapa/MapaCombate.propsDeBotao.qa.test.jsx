import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({ MAP_SIZE: 8, urlSeguraParaCss: () => '', useMapaForm: () => ctxMock.valor }));
vi.mock('../combate/SegurarAcao', () => ({ default: () => null }));
vi.mock('../../services/firebase-sync', async (o) => ({ ...(await o()), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn() }));

import { MapaEconomiaAcoes } from './MapaCombate';

afterEach(() => cleanup());

const ficha = (extra = {}) => ({ acoes: { padrao: { atual: 1, max: 2 }, bonus: { atual: 2, max: 2 }, reacao: { atual: 0, max: 1 } }, ...extra });
const montar = ({ eu = 'Eu', alvo = 'Eu', isMestre = false } = {}) => {
    const toggleActionDot = vi.fn();
    ctxMock.valor = { minhaFicha: ficha(), meuNome: eu, isMestre, jogadorHistory: isMestre ? alvo : null, personagens: { [alvo]: ficha() }, toggleActionDot, jogadorDaVez: null, updateFicha: vi.fn() };
    render(<MapaEconomiaAcoes />);
    return toggleActionDot;
};

describe('Bolinhas de acao - canEdit true', () => {
    it('viram botoes focaveis com rotulo do estado', () => {
        montar();
        const b = screen.getByRole('button', { name: 'padrao 1: disponível' });
        expect(b.tabIndex).toBe(0);
        expect(screen.getByRole('button', { name: 'padrao 2: gasta' })).toBeTruthy();
        expect(screen.getAllByRole('button', { name: /^(padrao|bonus|reacao) \d: / })).toHaveLength(6);
    });
    it('clique, Enter e Espaco alternam com os mesmos argumentos', () => {
        const t = montar();
        fireEvent.click(screen.getByRole('button', { name: 'padrao 1: disponível' }));
        fireEvent.keyDown(screen.getByRole('button', { name: 'padrao 1: disponível' }), { key: 'Enter' });
        fireEvent.keyDown(screen.getByRole('button', { name: 'padrao 2: gasta' }), { key: ' ' });
        expect(t.mock.calls).toEqual([['padrao', true, 'Eu'], ['padrao', true, 'Eu'], ['padrao', false, 'Eu']]);
    });
    it('outra tecla nao alterna', () => {
        const t = montar();
        fireEvent.keyDown(screen.getByRole('button', { name: 'bonus 1: disponível' }), { key: 'a' });
        expect(t).not.toHaveBeenCalled();
    });
});

describe('Bolinhas de acao - canEdit false', () => {
    it('sao role=img, sem foco, e nada acontece', () => {
        // Mestre olhando um jogador (nao NPC) e apenas visao
        const t = montar({ eu: 'Mestre', alvo: 'Jogador', isMestre: true });
        expect(screen.queryAllByRole('button', { name: /^(padrao|bonus|reacao) \d: / })).toHaveLength(0);
        const img = screen.getByRole('img', { name: 'padrao 1: disponível' });
        expect(img.hasAttribute('tabindex')).toBe(false);
        fireEvent.click(img);
        fireEvent.keyDown(img, { key: 'Enter' });
        fireEvent.keyDown(img, { key: ' ' });
        expect(t).not.toHaveBeenCalled();
        expect(screen.getAllByRole('img')).toHaveLength(6);
    });
});
