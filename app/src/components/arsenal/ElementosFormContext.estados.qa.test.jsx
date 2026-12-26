import React from 'react';
import { render, screen, cleanup, fireEvent, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));

import { ElementosFormProvider, useElementosForm } from './ElementosFormContext';
import { ElementosFormMagia } from './ElementosSubComponents';
import useStore, { fichaPadrao } from '../../stores/useStore';

let probe;
function Harness() { probe = useElementosForm(); return null; }

const magias = () => useStore.getState().minhaFicha.ataquesElementais || [];
const magia = (id) => magias().find(m => m.id === id);
const editorDoForm = () => screen.getByText(/🩸 Estados \(debuffs\)/).closest('details');

function montar(lista = []) {
    const ficha = JSON.parse(JSON.stringify(fichaPadrao));
    ficha.ataquesElementais = lista;
    useStore.setState({ minhaFicha: ficha, meuNome: 'Heroi', isMestre: false, destaqueSexta: null, rascunhoSexta: null, personagens: {}, elemEditandoId: null });
    render(<ElementosFormProvider><Harness /><ElementosFormMagia /></ElementosFormProvider>);
}
const gravarPeloCartao = (id, estados) => act(() => {
    useStore.getState().updateFicha((f) => { const m = f.ataquesElementais.find(x => x.id === id); m.aplicaEstados = estados; });
});

beforeEach(() => { vi.clearAllMocks(); Element.prototype.scrollIntoView = vi.fn(); vi.spyOn(window, 'alert').mockImplementation(() => {}); vi.spyOn(window, 'confirm').mockReturnValue(true); });
afterEach(() => { cleanup(); probe = undefined; vi.restoreAllMocks(); useStore.setState({ elemEditandoId: null }); });

describe('QA Elementos — Estados (debuffs) no formulário da magia', () => {
    it('formulário novo mostra o <details> sem contador e com "+ Estado"', () => {
        montar();
        const d = editorDoForm();
        expect(d.tagName).toBe('DETAILS');
        expect(within(d).getByText('🩸 Estados (debuffs)')).toBeTruthy();
        expect(within(d).getByRole('button', { name: '+ Estado' })).toBeTruthy();
        expect(probe.estadosElem).toEqual([]);
    });

    it('criar magia com estado pelo + Estado grava aplicaEstados normalizado', () => {
        montar();
        act(() => { probe.setNomeElem('Lâmina Sangrenta'); });
        fireEvent.click(within(editorDoForm()).getByRole('button', { name: '+ Estado' }));
        expect(within(editorDoForm()).getByText('🩸 Estados (debuffs) (1)')).toBeTruthy();
        fireEvent.change(within(editorDoForm()).getByLabelText('Stacks'), { target: { value: '3' } });
        act(() => { probe.salvarNovoElem(); });
        expect(magias()).toHaveLength(1);
        expect(magias()[0].aplicaEstados).toEqual([{ id: 'sangrando', stacks: 3 }]);
        expect(probe.estadosElem).toEqual([]); // formulário limpo depois de gravar
    });

    it('normaliza ao gravar: inválidos saem, stacks limitados, cd numérica', () => {
        montar();
        act(() => { probe.setNomeElem('X'); });
        act(() => { probe.setEstadosElem([{ id: 'sangrando', stacks: 99, teste: { atributo: 'constituicao', cd: '12' } }, { id: 'nao-existe', stacks: 1 }]); });
        act(() => { probe.salvarNovoElem(); });
        expect(magias()[0].aplicaEstados).toEqual([{ id: 'sangrando', stacks: 6, teste: { atributo: 'constituicao', cd: 12 } }]);
    });

    it('criar sem estados não cria o campo aplicaEstados', () => {
        montar();
        act(() => { probe.setNomeElem('Sem nada'); });
        act(() => { probe.salvarNovoElem(); });
        expect('aplicaEstados' in magias()[0]).toBe(false);
    });

    it('editarElem carrega os estados da magia (normalizados) no formulário', () => {
        montar([{ id: 1, nome: 'Bola', elemento: 'Fogo', equipado: false, aplicaEstados: [{ id: 'lento', stacks: '2' }, { id: 'xyz' }] }]);
        act(() => { probe.editarElem(1); });
        expect(probe.estadosElem).toEqual([{ id: 'lento', stacks: 2 }]);
        expect(within(editorDoForm()).getByText('🩸 Estados (debuffs) (1)')).toBeTruthy();
    });

    it('revisão sem mexer nos estados mantém o que o cartão gravou no meio-tempo', () => {
        montar([{ id: 1, nome: 'Bola', elemento: 'Fogo', equipado: false, aplicaEstados: [{ id: 'lento', stacks: 1 }] }]);
        act(() => { probe.editarElem(1); });
        gravarPeloCartao(1, [{ id: 'lento', stacks: 1 }, { id: 'sangrando', stacks: 2 }]);
        act(() => { probe.setNomeElem('Bola Maior'); });
        act(() => { probe.salvarNovoElem(); });
        expect(magia(1).nome).toBe('Bola Maior');
        expect(magia(1).aplicaEstados).toEqual([{ id: 'lento', stacks: 1 }, { id: 'sangrando', stacks: 2 }]);
    });

    it('revisão sem mexer: se o cartão apagou os estados no meio-tempo, ficam apagados', () => {
        montar([{ id: 1, nome: 'Bola', elemento: 'Fogo', equipado: false, aplicaEstados: [{ id: 'lento', stacks: 1 }] }]);
        act(() => { probe.editarElem(1); });
        gravarPeloCartao(1, undefined);
        act(() => { probe.salvarNovoElem(); });
        expect(magia(1).aplicaEstados).toBeUndefined();
    });

    it('revisão que muda os estados grava o valor do formulário (vence o cartão)', () => {
        montar([{ id: 1, nome: 'Bola', elemento: 'Fogo', equipado: false, aplicaEstados: [{ id: 'lento', stacks: 1 }] }]);
        act(() => { probe.editarElem(1); });
        gravarPeloCartao(1, [{ id: 'queimado', stacks: 1 }]);
        fireEvent.change(within(editorDoForm()).getByLabelText('Stacks'), { target: { value: '4' } });
        act(() => { probe.salvarNovoElem(); });
        expect(magia(1).aplicaEstados).toEqual([{ id: 'lento', stacks: 4 }]);
    });

    it('revisão que remove todos os estados apaga o campo', () => {
        montar([{ id: 1, nome: 'Bola', elemento: 'Fogo', equipado: false, aplicaEstados: [{ id: 'lento', stacks: 1 }] }]);
        act(() => { probe.editarElem(1); });
        fireEvent.click(within(editorDoForm()).getByRole('button', { name: 'Remover estado' }));
        act(() => { probe.salvarNovoElem(); });
        expect('aplicaEstados' in magia(1)).toBe(false);
    });

    it('revisão de magia sem estados à qual o formulário adiciona um', () => {
        montar([{ id: 1, nome: 'Bola', elemento: 'Fogo', equipado: false }]);
        act(() => { probe.editarElem(1); });
        fireEvent.click(within(editorDoForm()).getByRole('button', { name: '+ Estado' }));
        act(() => { probe.salvarNovoElem(); });
        expect(magia(1).aplicaEstados).toEqual([{ id: 'sangrando', stacks: 1 }]);
    });

    it('cancelar reseta os estados do formulário; nova magia depois não herda', () => {
        montar([{ id: 1, nome: 'Bola', elemento: 'Fogo', equipado: false, aplicaEstados: [{ id: 'lento', stacks: 1 }] }]);
        act(() => { probe.editarElem(1); });
        act(() => { probe.cancelarEdicaoElem(); });
        expect(probe.estadosElem).toEqual([]);
        expect(magia(1).aplicaEstados).toEqual([{ id: 'lento', stacks: 1 }]);
        act(() => { probe.setNomeElem('Nova'); });
        act(() => { probe.salvarNovoElem(); });
        expect(magias()).toHaveLength(2);
        expect('aplicaEstados' in magias()[1]).toBe(false);
    });

    it('trocar de revisão (A -> B) usa a referência de B', () => {
        montar([
            { id: 1, nome: 'A', elemento: 'Fogo', equipado: false, aplicaEstados: [{ id: 'lento', stacks: 1 }] },
            { id: 2, nome: 'B', elemento: 'Fogo', equipado: false, aplicaEstados: [{ id: 'queimado', stacks: 2 }] },
        ]);
        act(() => { probe.editarElem(1); });
        act(() => { probe.editarElem(2); });
        expect(probe.estadosElem).toEqual([{ id: 'queimado', stacks: 2 }]);
        gravarPeloCartao(2, [{ id: 'queimado', stacks: 5 }]);
        act(() => { probe.salvarNovoElem(); });
        expect(magia(2).aplicaEstados).toEqual([{ id: 'queimado', stacks: 5 }]);
        expect(magia(1).aplicaEstados).toEqual([{ id: 'lento', stacks: 1 }]);
    });

    it('compatibilidade: revisão aberta sem editarElem (id na store) mantém os estados da ficha', () => {
        montar([{ id: 1, nome: 'Bola', elemento: 'Fogo', equipado: false, aplicaEstados: [{ id: 'lento', stacks: 1 }] }]);
        act(() => { useStore.setState({ elemEditandoId: 1 }); probe.setNomeElem('Bola 2'); });
        act(() => { probe.salvarNovoElem(); });
        expect(magia(1).nome).toBe('Bola 2');
        expect(magia(1).aplicaEstados).toEqual([{ id: 'lento', stacks: 1 }]);
    });

    it('outros campos editados no cartão continuam preservados na revisão', () => {
        const aoAcertar = [{ tipo: 'curarAtacante', modo: 'percMax', valor: 5 }];
        const reflexo = { modo: 'devolver', mult: 100 };
        montar([{ id: 1, nome: 'Bola', elemento: 'Fogo', equipado: false, aoAcertar, reflexo, aplicaEstados: [{ id: 'lento', stacks: 1 }] }]);
        act(() => { probe.editarElem(1); });
        act(() => { probe.salvarNovoElem(); });
        expect(magia(1).aoAcertar).toEqual(aoAcertar);
        expect(magia(1).reflexo).toEqual(reflexo);
        expect(magia(1).aplicaEstados).toEqual([{ id: 'lento', stacks: 1 }]);
    });
});
