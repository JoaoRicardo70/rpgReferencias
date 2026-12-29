import React from 'react';
import { render, screen, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PoderesFormProvider, usePoderesForm } from './PoderesFormContext';
import { PoderesFormEditor } from './PoderesSubComponents';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
    uploadImagem: vi.fn(), enviarParaFeed: vi.fn(),
}));

let mockState; let probe;
function Harness() { probe = usePoderesForm(); return null; }
function montar(comEditor = false) {
    mockState = {
        minhaFicha: { poderes: [] }, meuNome: 'Heroi', isMestre: false, personagens: {}, cenario: {},
        updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)),
        efeitosTemp: [], setEfeitosTemp: vi.fn(), efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(),
        poderEditandoId: null, setPoderEditandoId: vi.fn((id) => { mockState.poderEditandoId = id; }),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    useStore.getState = () => mockState;
    return render(<PoderesFormProvider><Harness />{comEditor && <PoderesFormEditor />}</PoderesFormProvider>);
}
const salvar = async () => { await act(async () => { probe.salvarNovoPoder(); }); };
const criar = async (marcas) => {
    act(() => { probe.setAbaAtual('poder'); probe.setNomePoder('Palma'); probe.setDescricaoPoder('d'); if (marcas) probe.setSemDefesaPoder(marcas); });
    await salvar();
};
const salvo = () => mockState.minhaFicha.poderes[0];

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('Grimório - Indesviável/Imbloqueável', () => {
    it('criar grava só o marcado e o formulário volta limpo', async () => {
        montar();
        await criar({ indesviavel: true });
        expect(salvo().indesviavel).toBe(true);
        expect('imbloqueavel' in salvo()).toBe(false);
        expect(probe.semDefesaPoder).toEqual({});
    });
    it('criar sem marcar não grava campo nenhum', async () => {
        montar();
        await criar();
        expect('indesviavel' in salvo() || 'imbloqueavel' in salvo()).toBe(false);
    });
    it('editar carrega, troca e desmarcar apaga o campo', async () => {
        montar();
        await criar({ indesviavel: true });
        act(() => { probe.editarPoder(salvo().id); });
        expect(probe.semDefesaPoder).toEqual({ indesviavel: true });
        act(() => { probe.setSemDefesaPoder({ imbloqueavel: true }); });
        await salvar();
        expect(mockState.minhaFicha.poderes).toHaveLength(1);
        expect(salvo().imbloqueavel).toBe(true);
        expect('indesviavel' in salvo()).toBe(false);
        act(() => { probe.editarPoder(salvo().id); });
        act(() => { probe.setSemDefesaPoder({}); });
        await salvar();
        expect('indesviavel' in salvo() || 'imbloqueavel' in salvo()).toBe(false);
    });
    it('as caixas aparecem na seção Combate e somem no uso direto', () => {
        montar(true);
        act(() => { probe.setAbaAtual('poder'); });
        act(() => { probe.setSecoesAbertas({ combate: true }); });
        expect(screen.getByRole('checkbox', { name: 'Indesviável' })).toBeTruthy();
        expect(screen.getByRole('checkbox', { name: 'Imbloqueável' })).toBeTruthy();
        act(() => { probe.setUsoPoder('direto'); });
        expect(screen.queryByRole('checkbox', { name: 'Indesviável' })).toBeNull();
        expect(screen.queryByRole('checkbox', { name: 'Imbloqueável' })).toBeNull();
    });
});
