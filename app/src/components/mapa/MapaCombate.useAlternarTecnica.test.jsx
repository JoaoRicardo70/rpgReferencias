import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useAlternarTecnica } from './MapaCombate';
import useStore from '../../stores/useStore';

// Hook compartilhado pelo Livro (MapaTecnicasRapidas) e pela barra de acoes 3D.
let poderesCtx;
const gastarAcao = vi.fn(() => true);
const togglePoder = vi.fn();
const calls = [];
const podeUsarMock = vi.fn(() => true);
const emRecargaMock = vi.fn(() => false);
const poderBloqueadoMock = vi.fn(() => ({ bloqueado: false }));

vi.mock('../poderes/PoderesFormContext', () => ({ usePoderesForm: () => poderesCtx }));
vi.mock('../../hooks/useGastarAcao', () => ({ default: () => gastarAcao }));
vi.mock('../../stores/useStore');
vi.mock('../../core/usosPoder', () => ({
    podeUsar: (...a) => { calls.push('podeUsar'); return podeUsarMock(...a); },
    descreverUsos: () => '0/1 usos (por cena)',
    limiteDeUsos: (p) => ({ por: p.usosPor || 'cena' }),
}));
vi.mock('../../core/recargaPoder', () => ({
    emRecarga: (...a) => { calls.push('emRecarga'); return emRecargaMock(...a); },
    mensagemRecarga: () => 'em recarga!',
}));
vi.mock('../../core/racas', async (orig) => ({ ...(await orig()), poderBloqueado: (...a) => { calls.push('poderBloqueado'); return poderBloqueadoMock(...a); } }));
vi.mock('../../core/racasVisibilidade', async (orig) => ({ ...(await orig()), poderBloqueadoParaDono: () => ({ motivo: 'motivo X' }) }));

let alternar;
function Sonda() { alternar = useAlternarTecnica(); return null; }
const montar = () => render(<Sonda />);
const poder = (extra = {}) => ({ id: 'p1', nome: 'Kaioken', ativa: false, ...extra });

beforeEach(() => {
    vi.clearAllMocks();
    calls.length = 0;
    alternar = undefined;
    gastarAcao.mockImplementation(() => { calls.push('gastarAcao'); return true; });
    togglePoder.mockImplementation(() => { calls.push('togglePoder'); });
    podeUsarMock.mockImplementation(() => true);
    emRecargaMock.mockImplementation(() => false);
    poderBloqueadoMock.mockImplementation(() => ({ bloqueado: false }));
    window.alert = vi.fn();
    poderesCtx = { minhaFicha: { poderes: [] }, togglePoder, cenaAtivaId: 'c1' };
    const state = { cenario: { racas: [] }, isMestre: false };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
});
afterEach(() => cleanup());

describe('useAlternarTecnica', () => {
    it('sem PoderesFormProvider devolve null', () => {
        poderesCtx = null;
        montar();
        expect(alternar).toBeNull();
    });
    it('com contexto devolve uma funcao', () => {
        montar();
        expect(typeof alternar).toBe('function');
    });
    it('chamar sem poder nao faz nada', () => {
        montar();
        expect(() => { alternar(null); alternar(undefined); }).not.toThrow();
        expect(togglePoder).not.toHaveBeenCalled();
        expect(gastarAcao).not.toHaveBeenCalled();
    });
    it('ligar: checa podeUsar, emRecarga e poderBloqueado, depois gasta a Acao e liga', () => {
        montar();
        const p = poder();
        alternar(p);
        expect(calls).toEqual(['podeUsar', 'emRecarga', 'poderBloqueado', 'gastarAcao', 'togglePoder']);
        expect(podeUsarMock).toHaveBeenCalledWith(poderesCtx.minhaFicha, p, 'c1');
        expect(gastarAcao).toHaveBeenCalledWith(p);
        expect(togglePoder).toHaveBeenCalledWith('p1');
        expect(window.alert).not.toHaveBeenCalled();
    });
    it('sem usos: alert, nao gasta Acao nem liga, e nem consulta recarga/bloqueio', () => {
        podeUsarMock.mockImplementation(() => false);
        montar();
        alternar(poder({ usosPor: 'cena' }));
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(window.alert.mock.calls[0][0]).toContain('Kaioken');
        expect(window.alert.mock.calls[0][0]).toContain('trocar de cena ou descansar');
        expect(calls).toEqual(['podeUsar']);
        expect(gastarAcao).not.toHaveBeenCalled();
        expect(togglePoder).not.toHaveBeenCalled();
    });
    it('sem usos por descanso: mensagem so fala em descansar', () => {
        podeUsarMock.mockImplementation(() => false);
        montar();
        alternar(poder({ usosPor: 'descanso' }));
        expect(window.alert.mock.calls[0][0]).not.toContain('trocar de cena');
        expect(window.alert.mock.calls[0][0]).toContain('descansar');
    });
    it('em recarga: alert com a mensagem, sem gastar Acao nem ligar', () => {
        emRecargaMock.mockImplementation(() => true);
        montar();
        alternar(poder());
        expect(window.alert).toHaveBeenCalledWith('em recarga!');
        expect(calls).toEqual(['podeUsar', 'emRecarga']);
        expect(gastarAcao).not.toHaveBeenCalled();
        expect(togglePoder).not.toHaveBeenCalled();
    });
    it('bloqueada (raca): alert com o motivo, sem gastar Acao nem ligar', () => {
        poderBloqueadoMock.mockImplementation(() => ({ bloqueado: true }));
        montar();
        alternar(poder());
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(window.alert.mock.calls[0][0]).toContain('Kaioken');
        expect(window.alert.mock.calls[0][0]).toContain('bloqueada');
        expect(window.alert.mock.calls[0][0]).toContain('motivo X');
        expect(gastarAcao).not.toHaveBeenCalled();
        expect(togglePoder).not.toHaveBeenCalled();
    });
    it('gastarAcao recusa (false): nao liga', () => {
        gastarAcao.mockImplementation(() => false);
        montar();
        alternar(poder());
        expect(gastarAcao).toHaveBeenCalledTimes(1);
        expect(togglePoder).not.toHaveBeenCalled();
    });
    it('desligar: chama togglePoder sem gastar Acao nem checar nada', () => {
        montar();
        alternar(poder({ ativa: true }));
        expect(calls).toEqual(['togglePoder']);
        expect(togglePoder).toHaveBeenCalledWith('p1');
        expect(gastarAcao).not.toHaveBeenCalled();
        expect(window.alert).not.toHaveBeenCalled();
    });
    it('desligar funciona mesmo sem usos, em recarga ou bloqueada', () => {
        podeUsarMock.mockImplementation(() => false);
        emRecargaMock.mockImplementation(() => true);
        poderBloqueadoMock.mockImplementation(() => ({ bloqueado: true }));
        montar();
        alternar(poder({ ativa: true }));
        expect(togglePoder).toHaveBeenCalledWith('p1');
        expect(window.alert).not.toHaveBeenCalled();
    });
});
