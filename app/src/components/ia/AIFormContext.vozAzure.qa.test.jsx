import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(async () => {}), update: vi.fn(async () => {}) }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn() }));

import { set, update } from 'firebase/database';
import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';

const wrapper = ({ children }) => <AIFormProvider>{children}</AIFormProvider>;
const montar = () => renderHook(() => useAIForm(), { wrapper });
const CAMINHO = 'mesas/M1/sextaFeira/config';

beforeEach(() => {
    localStorage.clear();
    set.mockClear(); update.mockClear();
    useStore.setState({ meuNome: 'Mestre', isMestre: true, mesaId: 'M1', sextaFeiraConfigMesa: null });
});
afterEach(() => cleanup());

describe('salvarVozAzureSexta', () => {
    it('salva chave + regiao normalizada com update (nao set) e atualiza a store', async () => {
        const { result } = montar();
        let ok;
        await act(async () => { ok = await result.current.salvarVozAzureSexta({ chaveAzure: '  KEY  ', regiaoAzure: 'Brazil South' }); });
        expect(ok).toBe(true);
        expect(set).not.toHaveBeenCalled();
        expect(update).toHaveBeenCalledTimes(1);
        expect(update.mock.calls[0][0]).toBe(CAMINHO);
        expect(update.mock.calls[0][1]).toMatchObject({ chaveAzure: 'KEY', regiaoAzure: 'brazilsouth' });
        expect(useStore.getState().sextaFeiraConfigMesa).toMatchObject({ chaveAzure: 'KEY', regiaoAzure: 'brazilsouth' });
    });
    it('preserva a chave do Gemini na store', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'G', modelo: 'm' } });
        const { result } = montar();
        await act(async () => { await result.current.salvarVozAzureSexta({ chaveAzure: 'K', regiaoAzure: 'eastus' }); });
        expect(useStore.getState().sextaFeiraConfigMesa).toMatchObject({ chaveGemini: 'G', modelo: 'm', chaveAzure: 'K', regiaoAzure: 'eastus' });
        expect(Object.keys(update.mock.calls[0][1])).not.toContain('chaveGemini');
    });
    it('chave sem regiao valida: false, nada gravado', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveAzure: 'OLD', regiaoAzure: 'eastus' } });
        const { result } = montar();
        let ok;
        await act(async () => { ok = await result.current.salvarVozAzureSexta({ chaveAzure: 'K', regiaoAzure: '!' }); });
        expect(ok).toBe(false);
        expect(update).not.toHaveBeenCalled();
        expect(useStore.getState().sextaFeiraConfigMesa.chaveAzure).toBe('OLD');
    });
    it('remocao: update com nulls, mantem o gemini; sem mais nada vira null', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'G', chaveAzure: 'K', regiaoAzure: 'eastus' } });
        const { result } = montar();
        await act(async () => { await result.current.salvarVozAzureSexta({ chaveAzure: '', regiaoAzure: '' }); });
        expect(update.mock.calls[0][1]).toEqual({ chaveAzure: null, regiaoAzure: null });
        expect(set).not.toHaveBeenCalled();
        expect(useStore.getState().sextaFeiraConfigMesa).toEqual({ chaveGemini: 'G' });
        await act(async () => { await result.current.salvarVozAzureSexta({ chaveAzure: '', regiaoAzure: 'x' }); });
        expect(update.mock.calls[1][1]).toEqual({ chaveAzure: null, regiaoAzure: null });
    });
    it('remover quando so existia azure deixa a config null', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveAzure: 'K', regiaoAzure: 'eastus' } });
        const { result } = montar();
        await act(async () => { await result.current.salvarVozAzureSexta({}); });
        expect(useStore.getState().sextaFeiraConfigMesa).toBeNull();
    });
    it('nao-mestre ou sem mesa: false e nada gravado', async () => {
        useStore.setState({ isMestre: false });
        const { result } = montar();
        let ok;
        await act(async () => { ok = await result.current.salvarVozAzureSexta({ chaveAzure: 'K', regiaoAzure: 'eastus' }); });
        expect(ok).toBe(false);
        expect(update).not.toHaveBeenCalled();
    });
});

describe('salvarConfigSextaFeira preserva campos Azure', () => {
    it('trocar chave do Gemini mantem azure', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveAzure: 'K', regiaoAzure: 'eastus' } });
        const { result } = montar();
        await act(async () => { await result.current.salvarConfigSextaFeira({ chaveGemini: 'G2', modelo: '' }); });
        expect(set.mock.calls[0][0]).toBe(CAMINHO);
        expect(set.mock.calls[0][1]).toMatchObject({ chaveGemini: 'G2', chaveAzure: 'K', regiaoAzure: 'eastus' });
    });
    it('remover Gemini com azure presente mantem so azure; sem azure grava null', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'G', chaveAzure: 'K', regiaoAzure: 'eastus' } });
        const { result } = montar();
        await act(async () => { await result.current.salvarConfigSextaFeira({ chaveGemini: '' }); });
        const v = set.mock.calls[0][1];
        expect(v).toMatchObject({ chaveAzure: 'K', regiaoAzure: 'eastus' });
        expect(v.chaveGemini).toBeUndefined();
        useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'G' } });
        await act(async () => { await result.current.salvarConfigSextaFeira({ chaveGemini: '' }); });
        expect(set.mock.calls[1][1]).toBeNull();
    });
    it('azure incompleto (sem regiao) nao e copiado', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveAzure: 'K' } });
        const { result } = montar();
        await act(async () => { await result.current.salvarConfigSextaFeira({ chaveGemini: 'G' }); });
        expect(set.mock.calls[0][1].chaveAzure).toBeUndefined();
    });
});
