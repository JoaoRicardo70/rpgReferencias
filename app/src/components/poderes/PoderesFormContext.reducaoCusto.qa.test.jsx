import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoderesFormProvider, usePoderesForm } from './PoderesFormContext';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()), uploadImagem: vi.fn(),
}));

let estado, probe;
function Harness() { probe = usePoderesForm(); return null; }
beforeEach(() => {
    vi.clearAllMocks();
    window.alert = vi.fn();
    estado = {
        minhaFicha: { poderes: [] }, meuNome: 'Heroi', isMestre: true, updateFicha: vi.fn((cb) => cb(estado.minhaFicha)),
        efeitosTemp: [], setEfeitosTemp: vi.fn(), efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(),
        poderEditandoId: null, setPoderEditandoId: vi.fn(),
    };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(estado) : estado));
    render(<PoderesFormProvider><Harness /></PoderesFormProvider>);
});
afterEach(cleanup);

const adicionar = (propriedade, escopo) => {
    act(() => { probe.setNomeEfeito('E'); probe.setNovoAtr('aura'); probe.setNovoProp(propriedade); probe.setNovoVal('25'); probe.setNovoEscopo(escopo); });
    act(() => { probe.addEfeitoTemp(); });
    return estado.setEfeitosTemp.mock.calls.at(-1)[0][0];
};

describe('Editor de Poderes: escopo da Redução de Custo', () => {
    it.each([['pol:yin', 'pol:yin'], ['Trevas', 'trevas']])('grava %s como %s', (v, esperado) => {
        expect(adicionar('reducaocusto', v).escopo).toBe(esperado);
    });
    it.each(['', 'tipo:projetil', 'dano:cortante'])('"%s" não grava escopo', (v) => {
        expect(adicionar('reducaocusto', v)).not.toHaveProperty('escopo');
    });
    it('com propriedade base o escopo que sobrou não é gravado', () => {
        expect(adicionar('base', 'pol:yin')).not.toHaveProperty('escopo');
    });
});
