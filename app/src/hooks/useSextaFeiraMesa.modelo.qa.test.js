import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

const escritas = vi.fn();
let resultadoSet = () => Promise.resolve();
const gravar = vi.fn();
const ouvintes = new Set();

vi.mock('firebase/database', () => ({
    ref: vi.fn((db, path) => path),
    query: vi.fn((r) => r),
    limitToLast: vi.fn((n) => ({ limitToLast: n })),
    onValue: vi.fn(() => vi.fn()),
    set: (...args) => { escritas(...args); return resultadoSet(); },
}));
vi.mock('../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('../core/chavesSexta', async (original) => ({ ...(await original()), gravarConfigPessoal: (...a) => gravar(...a) }));
vi.mock('../services/sextaFeiraIA', async (original) => ({
    ...(await original()),
    aoTrocarModeloGemini: (fn) => { ouvintes.add(fn); return () => ouvintes.delete(fn); },
}));

import useSextaFeiraMesa from './useSextaFeiraMesa';
import useStore from '../stores/useStore';
import { MODELO_GEMINI_PADRAO as PADRAO } from '../core/sextaFeira';

const CAMINHO = 'mesas/M1/sextaFeira/config/modelo';
const trocar = (extra = {}) => act(() => { ouvintes.forEach(fn => fn({ antigo: 'velho', novo: 'novo', chave: 'K', ...extra })); });
// Monta o hook e só depois põe as configs (o hook relê a pessoal ao montar).
const montar = ({ pessoal = null, mesa = null, ...estado } = {}) => {
    const r = renderHook(() => useSextaFeiraMesa());
    act(() => { useStore.setState({ sextaFeiraConfigPessoal: pessoal, sextaFeiraConfigMesa: mesa, ...estado }); });
    return r;
};
const noModelo = () => escritas.mock.calls.filter(c => c[0] === CAMINHO);

beforeEach(() => {
    localStorage.clear();
    escritas.mockReset(); gravar.mockReset(); ouvintes.clear();
    resultadoSet = () => Promise.resolve();
    gravar.mockImplementation((nome, cfg) => cfg);
    useStore.setState({ mesaId: 'M1', isMestre: false, souMestreReal: false, userLogado: '', meuNome: 'Natsu', sextaFeiraConfigMesa: null, sextaFeiraConfigPessoal: null, sextaFeiraConfig: null });
});
afterEach(() => cleanup());

describe('useSextaFeiraMesa: troca de modelo (qa)', () => {
    it('grava na config pessoal que levou o 404 e atualiza o store', () => {
        montar({ pessoal: { chaveGemini: 'K', modelo: 'velho' } });
        trocar();
        expect(gravar).toHaveBeenCalledWith('Natsu', { chaveGemini: 'K', modelo: 'novo' });
        expect(useStore.getState().sextaFeiraConfigPessoal).toEqual({ chaveGemini: 'K', modelo: 'novo' });
        expect(noModelo()).toEqual([]);
    });
    it('modelo vazio conta como o padrão', () => {
        montar({ pessoal: { chaveGemini: 'K' }, mesa: { chaveGemini: 'K' }, souMestreReal: true });
        trocar({ antigo: PADRAO });
        expect(gravar).toHaveBeenCalledWith('Natsu', { chaveGemini: 'K', modelo: 'novo' });
        expect(noModelo()).toEqual([[CAMINHO, 'novo']]);
    });
    it.each([
        ['outra chave', { chaveGemini: 'OUTRA', modelo: 'velho' }, 'velho'],
        ['outro modelo', { chaveGemini: 'K', modelo: 'atual' }, 'velho'],
        ['modelo vazio e antigo que não é o padrão', { chaveGemini: 'K' }, 'velho'],
        ['modelo explícito e antigo padrão', { chaveGemini: 'K', modelo: 'atual' }, PADRAO],
        ['sem chave', { chaveAzure: 'a', regiaoAzure: 'b' }, 'velho'],
        ['sem config', null, 'velho'],
    ])('não grava nada: %s', (_, cfg, antigo) => {
        montar({ pessoal: cfg, mesa: cfg, souMestreReal: true });
        trocar({ antigo });
        expect(gravar).not.toHaveBeenCalled();
        expect(noModelo()).toEqual([]);
    });
    it('mesa: só o Mestre de verdade grava', () => {
        montar({ mesa: { chaveGemini: 'K', modelo: 'velho' }, isMestre: true, souMestreReal: false });
        trocar();
        expect(noModelo()).toEqual([]);
        act(() => { useStore.setState({ souMestreReal: true, isMestre: false }); });
        trocar();
        expect(noModelo()).toEqual([[CAMINHO, 'novo']]);
        expect(gravar).not.toHaveBeenCalled();
    });
    it('sem mesa não grava no Firebase', () => {
        montar({ mesa: { chaveGemini: 'K', modelo: 'velho' }, mesaId: '', souMestreReal: true });
        trocar();
        expect(noModelo()).toEqual([]);
    });
    it.each([{ erro: true }, null])('gravação pessoal devolvendo %j não mexe no store', (retorno) => {
        gravar.mockImplementation(() => retorno);
        montar({ pessoal: { chaveGemini: 'K', modelo: 'velho' } });
        trocar();
        expect(useStore.getState().sextaFeiraConfigPessoal).toEqual({ chaveGemini: 'K', modelo: 'velho' });
    });
    it('usa a conta logada como dono', () => {
        useStore.setState({ userLogado: 'conta' });
        montar({ pessoal: { chaveGemini: 'K', modelo: 'velho' } });
        trocar();
        expect(gravar.mock.calls[0][0]).toBe('conta');
    });
    it('set recusado não lança', async () => {
        resultadoSet = () => Promise.reject(new Error('negado'));
        montar({ mesa: { chaveGemini: 'K', modelo: 'velho' }, souMestreReal: true });
        trocar();
        await act(async () => { await Promise.resolve(); });
        expect(noModelo()).toHaveLength(1);
    });
    it('troca de mesa mantém um só ouvinte, na mesa nova; unmount remove', () => {
        const { unmount } = montar({ mesa: { chaveGemini: 'K', modelo: 'velho' }, souMestreReal: true });
        act(() => { useStore.setState({ mesaId: 'M2' }); });
        act(() => { useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'K', modelo: 'velho' } }); });
        expect(ouvintes.size).toBe(1);
        trocar();
        expect(escritas.mock.calls.filter(c => c[0].endsWith('config/modelo'))).toEqual([['mesas/M2/sextaFeira/config/modelo', 'novo']]);
        unmount();
        expect(ouvintes.size).toBe(0);
    });
});
