import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ArsenalFormProvider, useArsenalForm } from './ArsenalFormContext';
import { RelicarioProvider, useRelicario } from '../Ficha Def/RelicarioPanel';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), uploadImagem: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn() }));

let state; let probe;
function ProbeArsenal() { probe = useArsenalForm(); return null; }
function ProbeRelicario() { probe = useRelicario(); return null; }
function montar(ui, ficha) {
    state = {
        minhaFicha: ficha, meuNome: 'Heroi', isMestre: true, personagens: {}, cenario: {},
        updateFicha: vi.fn((cb) => cb(state.minhaFicha)),
        itemEditandoId: null, setItemEditandoId: vi.fn((v) => { state.itemEditandoId = v; }), efeitosTempArsenal: [], setEfeitosTempArsenal: vi.fn(),
        efeitosTempPassivosArsenal: [], setEfeitosTempPassivosArsenal: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
    return render(ui);
}
const arsenal = (inventario = []) => montar(<ArsenalFormProvider><ProbeArsenal /></ArsenalFormProvider>, { inventario });
const dado = () => `${probe.armaDadosQtd}d${probe.armaDadosFaces}`;
beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(cleanup);

describe('Arsenal: dado padrão', () => {
    it('trocar a raridade troca o padrão; dado próprio fica; "usar padrão" volta', () => {
        arsenal();
        expect(dado()).toBe('50d4');
        act(() => probe.setRaridade('fantasma nobre'));
        expect(dado()).toBe('250d8');
        act(() => probe.setArmaDadosQtd(33));
        act(() => probe.setRaridade('rara'));
        expect(dado()).toBe('33d8');
        act(() => probe.usarDadoPadrao());
        expect(dado()).toBe('75d5');
    });
    it('editar item antigo e salvar sem mexer não muda o dado', () => {
        arsenal([{ id: 1, nome: 'Velha', tipo: 'arma', raridade: 'lendaria', dadosQtd: 2, dadosFaces: 6 }]);
        act(() => probe.editarItem(1));
        expect(dado()).toBe('2d6');
        act(() => probe.salvarNovoItem());
        expect(state.minhaFicha.inventario[0]).toMatchObject({ dadosQtd: 2, dadosFaces: 6, raridade: 'lendaria' });
    });
});

describe('Relicário: liberar relíquia', () => {
    const relicario = (ficha) => montar(<RelicarioProvider><ProbeRelicario /></RelicarioProvider>, { inventario: [], poderes: [], ...ficha });
    it('sem dado: Arma Espiritual 250d4', () => {
        relicario({ armaEspiritual: { nome: 'E', acessoArma: false } });
        act(() => probe.toggleSelo('arma'));
        expect(state.minhaFicha.armaEspiritual.danoBase).toBe('250d4');
    });
    it('sem dado: Fantasma Nobre 250d8', () => {
        relicario({ fantasmaNobre: {} });
        act(() => probe.toggleSelo('fantasma'));
        expect(state.minhaFicha.fantasmaNobre.danoBase).toBe('250d8');
    });
    it('com dado, não mexe', () => {
        relicario({ armaEspiritual: { acessoArma: false, danoBase: '3d6' }, fantasmaNobre: { danoBase: '9d9' } });
        act(() => probe.toggleSelo('arma'));
        act(() => probe.toggleSelo('fantasma'));
        expect(state.minhaFicha.armaEspiritual.danoBase).toBe('3d6');
        expect(state.minhaFicha.fantasmaNobre.danoBase).toBe('9d9');
    });
});
