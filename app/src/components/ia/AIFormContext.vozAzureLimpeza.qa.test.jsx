import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({
    ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(async () => {}), update: vi.fn(async () => {}),
    runTransaction: vi.fn(async () => ({})),
}));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn() }));

import { set, update, runTransaction } from 'firebase/database';
import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';

const wrapper = ({ children }) => <AIFormProvider>{children}</AIFormProvider>;
const montar = () => renderHook(() => useAIForm(), { wrapper });
const CAMINHO = 'mesas/M1/sextaFeira/config';

beforeEach(() => {
    localStorage.clear();
    set.mockClear(); update.mockClear();
    runTransaction.mockReset(); runTransaction.mockImplementation(async () => ({}));
    useStore.setState({ meuNome: 'Mestre', isMestre: true, mesaId: 'M1', sextaFeiraConfigMesa: { chaveGemini: 'G', chaveAzure: 'K', regiaoAzure: 'eastus' } });
});
afterEach(() => cleanup());

const remover = async (result) => {
    let ok;
    await act(async () => { ok = await result.current.salvarVozAzureSexta({ chaveAzure: '', regiaoAzure: '' }); });
    return ok;
};
const atualizador = () => runTransaction.mock.calls[0][1];

describe('salvarVozAzureSexta - limpeza do no na remocao', () => {
    it('faz update com nulls e depois runTransaction no mesmo caminho', async () => {
        const { result } = montar();
        const ordem = [];
        update.mockImplementationOnce(async () => { ordem.push('update'); });
        runTransaction.mockImplementationOnce(async () => { ordem.push('transacao'); return {}; });
        expect(await remover(result)).toBe(true);
        expect(update).toHaveBeenCalledTimes(1);
        expect(update.mock.calls[0]).toEqual([CAMINHO, { chaveAzure: null, regiaoAzure: null }]);
        expect(runTransaction).toHaveBeenCalledTimes(1);
        expect(runTransaction.mock.calls[0][0]).toBe(CAMINHO);
        expect(typeof atualizador()).toBe('function');
        expect(ordem).toEqual(['update', 'transacao']);
        expect(set).not.toHaveBeenCalled();
    });

    it('atualizador: so atualizadoEm/modelo restando -> null (apaga o no)', async () => {
        const { result } = montar();
        await remover(result);
        const u = atualizador();
        expect(u({ atualizadoEm: 1 })).toBeNull();
        expect(u({ modelo: 'm', atualizadoEm: 1 })).toBeNull();
        expect(u({})).toBeNull();
    });

    it('atualizador: valor null/undefined -> undefined (aborta, nao cria o no)', async () => {
        const { result } = montar();
        await remover(result);
        const u = atualizador();
        expect(u(null)).toBeUndefined();
        expect(u(undefined)).toBeUndefined();
    });

    it('atualizador: chave do Gemini presente -> undefined (aborta)', async () => {
        const { result } = montar();
        await remover(result);
        const u = atualizador();
        expect(u({ chaveGemini: 'G', atualizadoEm: 1 })).toBeUndefined();
        expect(u({ chaveGemini: 'G', chaveAzure: 'K' })).toBeUndefined();
    });

    it('atualizador: chave do Azure ainda presente (outra aba salvou) -> undefined', async () => {
        const { result } = montar();
        await remover(result);
        expect(atualizador()({ chaveAzure: 'NOVA', regiaoAzure: 'eastus' })).toBeUndefined();
    });

    it('runTransaction que rejeita nao quebra a remocao e nao vira rejeicao solta', async () => {
        const solta = vi.fn();
        process.on('unhandledRejection', solta);
        runTransaction.mockImplementation(() => Promise.reject(new Error('permissao')));
        const { result } = montar();
        expect(await remover(result)).toBe(true);
        await new Promise((r) => setTimeout(r, 20));
        process.off('unhandledRejection', solta);
        expect(solta).not.toHaveBeenCalled();
        expect(useStore.getState().sextaFeiraConfigMesa).toEqual({ chaveGemini: 'G' });
    });

    it('runTransaction que lanca de forma sincrona nao quebra a remocao', async () => {
        runTransaction.mockImplementation(() => { throw new Error('boom'); });
        const { result } = montar();
        expect(await remover(result)).toBe(true);
        expect(useStore.getState().sextaFeiraConfigMesa).toEqual({ chaveGemini: 'G' });
    });

    it('runTransaction que devolve nao-promessa (undefined) tambem funciona', async () => {
        runTransaction.mockImplementation(() => undefined);
        const { result } = montar();
        expect(await remover(result)).toBe(true);
    });

    it('remocao so de azure sem gemini: config local vira null', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveAzure: 'K', regiaoAzure: 'eastus' } });
        const { result } = montar();
        expect(await remover(result)).toBe(true);
        expect(useStore.getState().sextaFeiraConfigMesa).toBeNull();
        expect(runTransaction).toHaveBeenCalledTimes(1);
    });

    it('update que falha: rejeita (comportamento ja existente) e nao chama runTransaction', async () => {
        update.mockImplementationOnce(async () => { throw new Error('offline'); });
        const { result } = montar();
        await expect(remover(result)).rejects.toThrow('offline');
        expect(runTransaction).not.toHaveBeenCalled();
        expect(useStore.getState().sextaFeiraConfigMesa.chaveAzure).toBe('K');
    });

    it('salvar (nao remover) nao chama runTransaction', async () => {
        const { result } = montar();
        await act(async () => { await result.current.salvarVozAzureSexta({ chaveAzure: 'K2', regiaoAzure: 'eastus' }); });
        expect(runTransaction).not.toHaveBeenCalled();
    });

    it('nao-mestre: nada de update nem transacao', async () => {
        useStore.setState({ isMestre: false });
        const { result } = montar();
        expect(await remover(result)).toBe(false);
        expect(update).not.toHaveBeenCalled();
        expect(runTransaction).not.toHaveBeenCalled();
    });
});
