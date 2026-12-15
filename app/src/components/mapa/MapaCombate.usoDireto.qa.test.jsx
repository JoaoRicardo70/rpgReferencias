import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useAlternarTecnica } from './MapaCombate';
import useStore from '../../stores/useStore';

// Guarda de uso direto (core/usoDireto.js) em useAlternarTecnica: nao liga, nao gasta Acao, nao consulta usos/recarga.
let poderesCtx;
const gastarAcao = vi.fn(() => true);
const togglePoder = vi.fn();
const podeUsarMock = vi.fn(() => true);

vi.mock('../poderes/PoderesFormContext', () => ({ usePoderesForm: () => poderesCtx }));
vi.mock('../../hooks/useGastarAcao', () => ({ default: () => gastarAcao }));
vi.mock('../../stores/useStore');
vi.mock('../../core/usosPoder', () => ({
    podeUsar: (...a) => podeUsarMock(...a),
    descreverUsos: () => '0/1 usos (por cena)',
    limiteDeUsos: (p) => ({ por: p.usosPor || 'cena' }),
}));

let alternar;
function Sonda() { alternar = useAlternarTecnica(); return null; }
const poder = (extra = {}) => ({ id: 'p1', nome: 'Rajada', ativa: false, ...extra });

beforeEach(() => {
    vi.clearAllMocks();
    alternar = undefined;
    gastarAcao.mockImplementation(() => true);
    podeUsarMock.mockImplementation(() => true);
    window.alert = vi.fn();
    poderesCtx = { minhaFicha: { poderes: [] }, togglePoder, cenaAtivaId: 'c1' };
    const state = { cenario: { racas: [] }, isMestre: false };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    render(<Sonda />);
});
afterEach(() => cleanup());

describe('useAlternarTecnica - item de uso direto', () => {
    it('desligado: alerta apontando para o botao Usar, sem gastar Acao nem ligar', () => {
        alternar(poder({ uso: 'direto' }));
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(window.alert.mock.calls[0][0]).toContain('Rajada');
        expect(window.alert.mock.calls[0][0]).toContain('Usar');
        expect(gastarAcao).not.toHaveBeenCalled();
        expect(togglePoder).not.toHaveBeenCalled();
        expect(podeUsarMock).not.toHaveBeenCalled();
    });
    it('com usos esgotados continua sendo a mensagem de uso direto (nao a de usos)', () => {
        podeUsarMock.mockImplementation(() => false);
        alternar(poder({ uso: 'direto', usosMax: 1 }));
        expect(window.alert.mock.calls[0][0]).toContain('uso direto');
        expect(window.alert.mock.calls[0][0]).not.toContain('0/1 usos');
    });
    it('ligado (dado antigo): deixa passar para desligar', () => {
        alternar(poder({ uso: 'direto', ativa: true }));
        expect(window.alert).not.toHaveBeenCalled();
        expect(togglePoder).toHaveBeenCalledWith('p1');
    });
    it.each([['ligar'], ['ataque'], ['infusao'], [undefined], ['']])('uso %s liga como sempre', (uso) => {
        alternar(poder({ uso }));
        expect(window.alert).not.toHaveBeenCalled();
        expect(gastarAcao).toHaveBeenCalledTimes(1);
        expect(togglePoder).toHaveBeenCalledWith('p1');
    });
});
