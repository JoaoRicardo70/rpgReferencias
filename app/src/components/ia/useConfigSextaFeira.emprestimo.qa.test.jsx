import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((_db, caminho) => caminho), set: vi.fn(), update: vi.fn(), runTransaction: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {} }));

import useConfigSextaFeira from './useConfigSextaFeira';
import useStore from '../../stores/useStore';
import { set, update, runTransaction } from 'firebase/database';

const CAMINHO = 'mesas/M1/sextaFeira/config';
const hook = (props = { isMestre: true, mesaId: 'M1' }) => renderHook(() => useConfigSextaFeira(props)).result.current;
const mesa = () => useStore.getState().sextaFeiraConfigMesa;

beforeEach(() => {
    [set, update, runTransaction].forEach(f => f.mockReset());
    set.mockResolvedValue(); update.mockResolvedValue(); runTransaction.mockResolvedValue();
    useStore.setState({ souMestreReal: true, sextaFeiraConfigMesa: null, sextaFeiraConfigPessoal: null, sextaFeiraConfig: null });
});

describe('salvarEmprestimoSexta', () => {
    it('false sem config da mesa, para não Mestre e sem mesa; nada é gravado', async () => {
        expect(await hook().salvarEmprestimoSexta(true)).toBe(false);
        useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'G' } });
        expect(await hook({ isMestre: false, mesaId: 'M1' }).salvarEmprestimoSexta(true)).toBe(false);
        expect(await hook({ isMestre: true, mesaId: '' }).salvarEmprestimoSexta(true)).toBe(false);
        expect(update).not.toHaveBeenCalled();
        expect(mesa()).toEqual({ chaveGemini: 'G' });
    });
    it('liga e desliga com update só do campo', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'G' } });
        expect(await hook().salvarEmprestimoSexta(true)).toBe(true);
        expect(update).toHaveBeenLastCalledWith(CAMINHO, { emprestarParaJogadores: true });
        expect(mesa()).toEqual({ chaveGemini: 'G', emprestarParaJogadores: true });
        expect(await hook().salvarEmprestimoSexta(false)).toBe(true);
        expect(update).toHaveBeenLastCalledWith(CAMINHO, { emprestarParaJogadores: null });
        expect(mesa()).toEqual({ chaveGemini: 'G' });
        expect(set).not.toHaveBeenCalled();
    });
    it('update recusado: propaga o erro e não muda o store', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'G' } });
        update.mockRejectedValue(new Error('PERMISSION_DENIED'));
        await expect(hook().salvarEmprestimoSexta(true)).rejects.toThrow('PERMISSION_DENIED');
        expect(mesa()).toEqual({ chaveGemini: 'G' });
    });
    it('salvar a chave do Gemini mantém o empréstimo', async () => {
        useStore.setState({ sextaFeiraConfigMesa: { chaveGemini: 'velha', emprestarParaJogadores: true } });
        await hook().salvarConfigSextaFeira({ chaveGemini: 'nova', modelo: 'm' });
        expect(set.mock.calls[0][1]).toMatchObject({ chaveGemini: 'nova', emprestarParaJogadores: true });
        expect(mesa().emprestarParaJogadores).toBe(true);
    });
    it('a chave própria do Mestre nunca entra em nenhuma gravação', async () => {
        useStore.getState().setSextaFeiraConfig({ chaveGemini: 'MESA' });
        useStore.getState().setSextaFeiraConfigPessoal({ chaveGemini: 'SEGREDO-G', modelo: 'SEGREDO-M', chaveAzure: 'SEGREDO-A', regiaoAzure: 'eastus' });
        const h = hook();
        await h.salvarEmprestimoSexta(true);
        await h.salvarConfigSextaFeira({ chaveGemini: 'MESA2' });
        await h.salvarVozAzureSexta({ chaveAzure: 'AZMESA', regiaoAzure: 'brazilsouth' });
        await h.salvarVozAzureSexta({ chaveAzure: '', regiaoAzure: '' });
        await h.salvarConfigSextaFeira({ chaveGemini: '' });
        expect(set).toHaveBeenCalledTimes(2);
        expect(update).toHaveBeenCalledTimes(3);
        expect(JSON.stringify([set.mock.calls, update.mock.calls])).not.toContain('SEGREDO');
    });
});
