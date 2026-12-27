import React from 'react';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));

import { ElementosFormProvider, useElementosForm } from './ElementosFormContext';
import { ElementosFormMagia } from './ElementosSubComponents';
import ElementosDominioBarra from './ElementosDominioBarra';
import useStore, { fichaPadrao } from '../../stores/useStore';

let probe;
function Harness() { probe = useElementosForm(); return null; }
const magias = () => useStore.getState().minhaFicha.ataquesElementais || [];
const magia = (id) => magias().find(m => m.id === id);
function montar(lista = [], isMestre = false) {
    const ficha = JSON.parse(JSON.stringify(fichaPadrao));
    ficha.ataquesElementais = lista;
    useStore.setState({ minhaFicha: ficha, meuNome: 'Heroi', isMestre, destaqueSexta: null, rascunhoSexta: null, personagens: {}, elemEditandoId: null });
    render(<ElementosFormProvider><Harness /><ElementosDominioBarra /><ElementosFormMagia /></ElementosFormProvider>);
}
const faz = (fn) => act(() => { fn(); });
const salvar = () => faz(() => probe.salvarNovoElem());
const campoCusto = () => screen.getByLabelText('Custo (%)');
const fogo = (extra = {}) => ({ id: 1, nome: 'Bola', elemento: 'Fogo', equipado: false, energiaCombustao: 'mana', custoValor: 1, custoValorMax: 5, dadoPorCusto: { dado: '1d10', cada: 1 }, dadosExtraQtd: 5, dadosExtraFaces: 10, ...extra });

beforeEach(() => { vi.clearAllMocks(); Element.prototype.scrollIntoView = vi.fn(); vi.spyOn(window, 'alert').mockImplementation(() => {}); vi.spyOn(window, 'confirm').mockReturnValue(true); });
afterEach(() => { cleanup(); probe = undefined; vi.restoreAllMocks(); useStore.setState({ elemEditandoId: null, isMestre: false }); });

describe('formulário: Portões Internos', () => {
    it('o nome da técnica define o custo sugerido e o campo acompanha', () => {
        montar();
        faz(() => probe.selecionarElemento('Portões Internos'));
        faz(() => probe.setNomeElem('4º Portão: Dor'));
        expect(probe.custoSugerido.custo).toBe(34);
        expect(Number(campoCusto().value)).toBe(34);
        faz(() => probe.setNomeElem('6º Portão'));
        expect(probe.custoSugerido.custo).toBe(50);
        expect(Number(campoCusto().value)).toBe(50);
        salvar();
        expect(magias()[0]).toMatchObject({ nome: '6º Portão', elemento: 'Portões Internos', custoValor: 50 });
        expect(magias()[0].custoManual).toBeFalsy();
    });
});
