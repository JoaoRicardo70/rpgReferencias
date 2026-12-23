import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((_db, caminho) => caminho), set: vi.fn(), update: vi.fn(), runTransaction: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {} }));

import useConfigSextaFeira from './useConfigSextaFeira';
import useStore from '../../stores/useStore';
import { MODELO_GEMINI_PADRAO } from '../../core/sextaFeira';
import { set, update, runTransaction } from 'firebase/database';

const CAMINHO = 'mesas/M1/sextaFeira/config';
const hook = (props = { isMestre: true, mesaId: 'M1' }) => renderHook(() => useConfigSextaFeira(props)).result.current;

beforeEach(() => {
    [set, update, runTransaction].forEach(f => f.mockReset());
    set.mockResolvedValue(); update.mockResolvedValue(); runTransaction.mockResolvedValue();
    useStore.setState({ sextaFeiraConfigMesa: null });
});

describe('useConfigSextaFeira', () => {
    it('nao Mestre ou sem mesa: retorna false e nao grava', async () => {
        for (const props of [{ isMestre: false, mesaId: 'M1' }, { isMestre: true, mesaId: '' }]) {
            const h = hook(props);
            expect(await h.salvarConfigSextaFeira({ chaveGemini: 'K' })).toBe(false);
            expect(await h.salvarVozAzureSexta({ chaveAzure: 'A', regiaoAzure: 'brazilsouth' })).toBe(false);
        }
        expect(set).not.toHaveBeenCalled();
        expect(update).not.toHaveBeenCalled();
        expect(useStore.getState().sextaFeiraConfigMesa).toBeNull();
    });
    it('salvar chave do Gemini sem Azure: modelo padrao e sem campos Azure', async () => {
        const ok = await hook().salvarConfigSextaFeira({ chaveGemini: '  K1  ', modelo: '  ' });
        expect(ok).toBe(true);
        const [caminho, valor] = set.mock.calls[0];
        expect(caminho).toBe(CAMINHO);
        expect(valor).toMatchObject({ chaveGemini: 'K1', modelo: MODELO_GEMINI_PADRAO });
        expect(valor.chaveAzure).toBeUndefined();
        expect(useStore.getState().sextaFeiraConfigMesa.chaveGemini).toBe('K1');
    });
    it('salvar chave do Gemini com Azure existente preserva os campos Azure', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'velha', chaveAzure: 'AZ', regiaoAzure: 'brazilsouth' } });
        await hook().salvarConfigSextaFeira({ chaveGemini: 'nova', modelo: 'm' });
        expect(set.mock.calls[0][1]).toMatchObject({ chaveGemini: 'nova', modelo: 'm', chaveAzure: 'AZ', regiaoAzure: 'brazilsouth' });
    });
    it('remover Gemini mantendo Azure grava so Azure; sem Azure grava null', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'g', chaveAzure: 'AZ', regiaoAzure: 'brazilsouth' } });
        await hook().salvarConfigSextaFeira({ chaveGemini: '' });
        expect(set.mock.calls[0][1]).toMatchObject({ chaveAzure: 'AZ', regiaoAzure: 'brazilsouth' });
        expect(set.mock.calls[0][1].chaveGemini).toBeUndefined();
        useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'g' } });
        await hook().salvarConfigSextaFeira({ chaveGemini: '' });
        expect(set.mock.calls[1][1]).toBeNull();
        expect(useStore.getState().sextaFeiraConfigMesa).toBeNull();
    });
    it('salvar Azure: regiao invalida nao grava nada', async () => {
        expect(await hook().salvarVozAzureSexta({ chaveAzure: 'A', regiaoAzure: '!!' })).toBe(false);
        expect(update).not.toHaveBeenCalled();
    });
    it('salvar Azure valido faz update e mescla na store', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'g', modelo: 'm' } });
        expect(await hook().salvarVozAzureSexta({ chaveAzure: ' A ', regiaoAzure: 'BrazilSouth' })).toBe(true);
        expect(update.mock.calls[0][1]).toMatchObject({ chaveAzure: 'A', regiaoAzure: 'brazilsouth' });
        expect(useStore.getState().sextaFeiraConfigMesa).toMatchObject({ chaveGemini: 'g', chaveAzure: 'A' });
    });
    it('remover Azure: update com nulls e depois runTransaction que apaga so o no sem chaves', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveAzure: 'A', regiaoAzure: 'brazilsouth', atualizadoEm: 1 } });
        expect(await hook().salvarVozAzureSexta({ chaveAzure: '', regiaoAzure: '' })).toBe(true);
        expect(update).toHaveBeenCalledWith(CAMINHO, { chaveAzure: null, regiaoAzure: null });
        expect(runTransaction).toHaveBeenCalledTimes(1);
        expect(update.mock.invocationCallOrder[0]).toBeLessThan(runTransaction.mock.invocationCallOrder[0]);
        const fn = runTransaction.mock.calls[0][1];
        expect(fn({ atualizadoEm: 1 })).toBeNull();
        expect(fn({ chaveGemini: 'g' })).toBeUndefined();
        expect(fn({ chaveAzure: 'a' })).toBeUndefined();
        expect(fn(null)).toBeUndefined();
        expect(useStore.getState().sextaFeiraConfigMesa).toMatchObject({ atualizadoEm: 1 });
        expect(useStore.getState().sextaFeiraConfigMesa.chaveAzure).toBeUndefined();
    });
    it('remover Azure: falha ou excecao do runTransaction nao quebra', async () => {
        runTransaction.mockRejectedValueOnce(new Error('x'));
        expect(await hook().salvarVozAzureSexta({ chaveAzure: '' })).toBe(true);
        runTransaction.mockImplementationOnce(() => { throw new Error('sync'); });
        expect(await hook().salvarVozAzureSexta({ chaveAzure: '' })).toBe(true);
    });
    it('remover Azure sem nada na store deixa config null', async () => {
        const h = hook();
        await act(async () => { await h.salvarVozAzureSexta({ chaveAzure: '' }); });
        expect(useStore.getState().sextaFeiraConfigMesa).toBeNull();
    });
});
