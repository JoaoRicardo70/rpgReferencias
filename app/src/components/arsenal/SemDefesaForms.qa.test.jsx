import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ElementosFormProvider, useElementosForm } from './ElementosFormContext';
import { ArsenalFormProvider, useArsenalForm } from './ArsenalFormContext';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', async (importOriginal) => ({ ...(await importOriginal()), default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), uploadImagem: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(),
}));

let probe; let ficha; let state;
function usarStore(extra) {
    state = { meuNome: 'Heroi', personagens: {}, cenario: {}, minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)), updateFichaAlvo: vi.fn(), setAbaAtiva: vi.fn(), ...extra };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    useStore.getState = () => state;
}
beforeEach(() => { window.alert = vi.fn(); });
afterEach(() => { cleanup(); probe = undefined; });

describe('Técnica Elemental', () => {
    function Harness() { probe = useElementosForm(); return null; }
    function montar(magias = [], id = null) {
        ficha = { ataquesElementais: magias };
        usarStore({ elemEditandoId: id, setElemEditandoId: vi.fn() });
        render(<ElementosFormProvider><Harness /></ElementosFormProvider>);
    }
    const antiga = () => ({ id: 7, nome: 'Chama', elemento: 'Fogo', equipado: true, indesviavel: true, descricoesAtaque: ['soco'], tipoAcao: 'reacao', seBloqueado: { dano: 50, efeitos: 'reduzidos' } });

    it('criar grava só o marcado e limpa o formulário', () => {
        montar();
        act(() => { probe.setElemSelecionado('Fogo'); probe.setNomeElem('Bola'); probe.setSemDefesaElem({ imbloqueavel: true }); });
        act(() => { probe.salvarNovoElem(); });
        expect(ficha.ataquesElementais[0].imbloqueavel).toBe(true);
        expect('indesviavel' in ficha.ataquesElementais[0]).toBe(false);
        expect(probe.semDefesaElem).toEqual({});
    });
    it('editar carrega, desmarcar apaga e o resto fica', () => {
        montar([antiga()], 7);
        act(() => { probe.editarElem(7); });
        expect(probe.semDefesaElem).toEqual({ indesviavel: true });
        act(() => { probe.setSemDefesaElem({}); });
        act(() => { probe.salvarNovoElem(); });
        const m = ficha.ataquesElementais[0];
        expect('indesviavel' in m).toBe(false);
        expect(m).toMatchObject({ id: 7, nome: 'Chama', descricoesAtaque: ['soco'], tipoAcao: 'reacao', seBloqueado: { dano: 50 } });
    });
    it('editar sem mexer preserva a marca', () => {
        montar([antiga()], 7);
        act(() => { probe.editarElem(7); });
        act(() => { probe.salvarNovoElem(); });
        expect(ficha.ataquesElementais[0].indesviavel).toBe(true);
    });
    it('cancelar limpa as caixas', () => {
        montar([antiga()], 7);
        act(() => { probe.editarElem(7); });
        act(() => { probe.cancelarEdicaoElem(); });
        expect(probe.semDefesaElem).toEqual({});
    });
    it('importação da IA (prévia e gravação) mantém as marcas', () => {
        montar();
        const r = probe.lerImportacao(JSON.stringify({ ataquesElementais: [{ nome: 'A', elemento: 'Fogo', indesviavel: true, imbloqueavel: false }] }));
        act(() => { probe.confirmarImportacao(r.itens); });
        expect(ficha.ataquesElementais[0].indesviavel).toBe(true);
        expect('imbloqueavel' in ficha.ataquesElementais[0]).toBe(false);
    });
});

describe('Arsenal', () => {
    function Harness() { probe = useArsenalForm(); return null; }
    function montar(inventario = [], id = null) {
        ficha = { inventario, poderes: [] };
        usarStore({ itemEditandoId: id, setItemEditandoId: vi.fn(), efeitosTempArsenal: [], setEfeitosTempArsenal: vi.fn(), efeitosTempPassivosArsenal: [], setEfeitosTempPassivosArsenal: vi.fn() });
        render(<ArsenalFormProvider><Harness /></ArsenalFormProvider>);
    }
    const criar = (tipo) => {
        act(() => { probe.setNomeItem('Lança'); probe.setTipoItem(tipo); probe.setSemDefesaItem({ indesviavel: true }); });
        act(() => { probe.salvarNovoItem(); });
    };
    const lanca = () => ({ id: 1, nome: 'Lança', tipo: 'arma', indesviavel: true, imbloqueavel: true });

    it('arma grava a marca e o formulário volta limpo', () => {
        montar();
        criar('arma');
        expect(ficha.inventario[0].indesviavel).toBe(true);
        expect('imbloqueavel' in ficha.inventario[0]).toBe(false);
        expect(probe.semDefesaItem).toEqual({});
    });
    it('outro tipo não grava', () => {
        montar();
        criar('armadura');
        expect('indesviavel' in ficha.inventario[0]).toBe(false);
    });
    it('editar carrega e desmarcar apaga', () => {
        montar([lanca()], 1);
        act(() => { probe.editarItem(1); });
        expect(probe.semDefesaItem).toEqual({ indesviavel: true, imbloqueavel: true });
        act(() => { probe.setSemDefesaItem({ imbloqueavel: true }); });
        act(() => { probe.salvarNovoItem(); });
        expect('indesviavel' in ficha.inventario[0]).toBe(false);
        expect(ficha.inventario[0].imbloqueavel).toBe(true);
    });
    it('mudar a arma para outro tipo apaga as marcas', () => {
        montar([lanca()], 1);
        act(() => { probe.editarItem(1); });
        act(() => { probe.setTipoItem('armadura'); });
        act(() => { probe.salvarNovoItem(); });
        expect(ficha.inventario[0].tipo).toBe('armadura');
        expect('indesviavel' in ficha.inventario[0] || 'imbloqueavel' in ficha.inventario[0]).toBe(false);
    });
});
