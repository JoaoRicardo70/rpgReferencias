import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn(() => 'REF'), onValue: vi.fn(), set: vi.fn(), get: vi.fn(), update: vi.fn(), runTransaction: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/falaSexta', async (importOriginal) => ({ ...(await importOriginal()), falar: vi.fn(), testarVozAzure: vi.fn() }));

import { AIConfig } from './AIConfig';
import { AIFormProvider } from './AIFormContext';
import { DialogosSextaProvider } from './DialogosSexta';
import useStore from '../../stores/useStore';
import { testarVozAzure } from '../../services/falaSexta';
import { update, set, runTransaction } from 'firebase/database';

const montar = () => render(<DialogosSextaProvider><AIFormProvider><AIConfig /></AIFormProvider></DialogosSextaProvider>);

beforeEach(() => {
    localStorage.clear();
    [update, set, runTransaction, testarVozAzure].forEach(f => f.mockReset());
    update.mockResolvedValue(); set.mockResolvedValue(); runTransaction.mockResolvedValue();
    useStore.setState({ isMestre: true, mesaId: 'M1', meuNome: 'Mestre', sextaFeiraConfig: null, sextaFeiraMemoria: {} });
});
afterEach(() => cleanup());

describe('AIConfig (ramos raros)', () => {
    it('Mestre sem nada: mostra Gemini, voz Microsoft e memoria vazia', () => {
        montar();
        expect(screen.getByText('⚙️ Configuração da Sexta-Feira')).toBeTruthy();
        expect(screen.getByText(/Voz natural \(Microsoft Azure\)/)).toBeTruthy();
        expect(screen.getByText(/Memória da mesa \(0\)/)).toBeTruthy();
        expect(screen.getByText(/Nada memorizado ainda/)).toBeTruthy();
        expect(screen.queryByText('🗑️ Remover chave')).toBeNull();
        expect(screen.queryByText('🗑️ Remover')).toBeNull();
    });
    it('nao Mestre ve so o aviso', () => {
        useStore.setState({ isMestre: false });
        montar();
        expect(screen.getByText(/Somente o Mestre configura/)).toBeTruthy();
        expect(screen.queryByText(/Voz natural/)).toBeNull();
    });
    it('mostrar/esconder chaves alterna o tipo do input', () => {
        montar();
        const [g, a] = document.querySelectorAll('input[autocomplete="off"]');
        expect(g.type).toBe('password');
        fireEvent.click(screen.getAllByTitle('Mostrar chave')[0]);
        expect(g.type).toBe('text');
        fireEvent.click(screen.getAllByTitle('Mostrar chave')[0]);
        expect(a.type).toBe('text');
    });
    it('memoria: ordena por data, mostra cadeado e ignora itens sem texto', () => {
        useStore.setState({ sextaFeiraMemoria: {
            a: { texto: 'Antigo', em: 1 }, b: { texto: 'Novo secreto', em: 9, soMestre: true }, c: { em: 5 }, d: null,
        } });
        montar();
        expect(screen.getByText(/Memória da mesa \(2\)/)).toBeTruthy();
        const itens = [...document.querySelectorAll('.sexta-memoria-item span')].map(s => s.textContent);
        expect(itens).toEqual(['🔒 Novo secreto', 'Antigo']);
    });
    it('voz Azure: salvar desabilitado sem regiao valida; salvar chama update', async () => {
        montar();
        const [, chaveAz] = document.querySelectorAll('input[autocomplete="off"]');
        fireEvent.change(chaveAz, { target: { value: 'AZKEY' } });
        const guardar = screen.getByText('💾 Guardar voz');
        expect(guardar.disabled).toBe(true);
        fireEvent.change(screen.getByPlaceholderText('brazilsouth'), { target: { value: 'brazilsouth' } });
        expect(guardar.disabled).toBe(false);
        await act(async () => { fireEvent.click(guardar); });
        await waitFor(() => expect(screen.getByText(/Voz natural salva para a mesa toda/)).toBeTruthy());
        expect(update).toHaveBeenCalledTimes(1);
        expect(update.mock.calls[0][1]).toMatchObject({ chaveAzure: 'AZKEY', regiaoAzure: 'brazilsouth' });
    });
    it('voz Azure: teste ok e teste com erro', async () => {
        useStore.setState({ sextaFeiraConfig: { chaveGemini: 'G', modelo: 'm', chaveAzure: 'AZ', regiaoAzure: 'brazilsouth' } });
        montar();
        testarVozAzure.mockResolvedValueOnce({ ok: true });
        await act(async () => { fireEvent.click(screen.getByText('🔊 Testar voz')); });
        await waitFor(() => expect(screen.getByText(/Funcionou/)).toBeTruthy());
        testarVozAzure.mockResolvedValueOnce({ ok: false, erro: 'chave recusada' });
        await act(async () => { fireEvent.click(screen.getByText('🔊 Testar voz')); });
        await waitFor(() => expect(screen.getByText(/❌ chave recusada/)).toBeTruthy());
    });
    it('voz Azure: remover confirma, faz update com nulls e mantem a chave do Gemini', async () => {
        useStore.setState({ sextaFeiraConfig: { chaveGemini: 'G', modelo: 'm', chaveAzure: 'AZ', regiaoAzure: 'brazilsouth' } });
        montar();
        fireEvent.click(screen.getByText('🗑️ Remover'));
        const confirmar = await screen.findByText('Remover', { selector: 'button.sexta-modal-btn, button.btn-red' });
        await act(async () => { fireEvent.click(confirmar); });
        await waitFor(() => expect(update).toHaveBeenCalledWith('REF', { chaveAzure: null, regiaoAzure: null }));
        await waitFor(() => expect(screen.getByText(/Voz natural removida/)).toBeTruthy());
        expect(useStore.getState().sextaFeiraConfig).toMatchObject({ chaveGemini: 'G' });
        expect(useStore.getState().sextaFeiraConfig.chaveAzure).toBeUndefined();
    });
    it('Gemini: salvar com erro de permissao mostra a orientacao das regras', async () => {
        set.mockRejectedValue({ code: 'PERMISSION_DENIED' });
        montar();
        fireEvent.change(document.querySelector('input[autocomplete="off"]'), { target: { value: 'AIza' } });
        await act(async () => { fireEvent.click(screen.getByText('💾 Salvar')); });
        await waitFor(() => expect(screen.getByText(/O banco recusou a gravação/)).toBeTruthy());
    });
    it('Gemini: salvar com erro generico mostra a mensagem', async () => {
        set.mockRejectedValue(new Error('rede caiu'));
        montar();
        fireEvent.change(document.querySelector('input[autocomplete="off"]'), { target: { value: 'AIza' } });
        await act(async () => { fireEvent.click(screen.getByText('💾 Salvar')); });
        await waitFor(() => expect(screen.getByText(/rede caiu/)).toBeTruthy());
    });
});
