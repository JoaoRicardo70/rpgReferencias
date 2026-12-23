import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn(() => 'REF'), onValue: vi.fn(), set: vi.fn(), get: vi.fn(), update: vi.fn(), runTransaction: vi.fn(), push: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/falaSexta', async (importOriginal) => ({ ...(await importOriginal()), falar: vi.fn(), testarVozAzure: vi.fn() }));

import { AIConfig } from './AIConfig';
import { AIFormProvider } from './AIFormContext';
import { DialogosSextaProvider } from './DialogosSexta';
import useStore from '../../stores/useStore';
import { testarVozAzure } from '../../services/falaSexta';
import { listarModelosGemini } from '../../services/sextaFeiraIA';
import { update, set, runTransaction, push } from 'firebase/database';

const escritas = [update, set, runTransaction, push];
const montar = () => render(<DialogosSextaProvider><AIFormProvider><AIConfig /></AIFormProvider></DialogosSextaProvider>);
const campo = (rotulo) => screen.getByLabelText(rotulo, { selector: 'input,select' });
const digitar = (rotulo, value) => fireEvent.change(campo(rotulo), { target: { value } });
const clicar = async (texto) => { await act(async () => { fireEvent.click(screen.getByText(texto)); }); };
const guardado = (nome) => JSON.parse(localStorage.getItem(`rpgSextaChave_${nome}`) || 'null');
const papel = (mestre, extra = {}) => useStore.setState({ isMestre: mestre, souMestreReal: mestre, ...extra });
const caixa = () => screen.queryByRole('checkbox', { name: /Emprestar a chave da mesa/ });

beforeEach(() => {
    localStorage.clear();
    [...escritas, testarVozAzure, listarModelosGemini].forEach(f => f.mockReset());
    escritas.forEach(f => f.mockResolvedValue());
    useStore.setState({ mesaId: 'M1', meuNome: 'Natsu', modoJogador: false, sextaFeiraConfigMesa: null, sextaFeiraConfigPessoal: null, sextaFeiraConfig: null, sextaFeiraMemoria: {} });
    papel(false);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const semFirebase = () => escritas.forEach(f => expect(f).not.toHaveBeenCalled());

describe('AIConfig - chave própria', () => {
    for (const mestre of [false, true]) {
        it(`${mestre ? 'Mestre' : 'jogador'}: guarda e remove só no navegador, sem tocar no Firebase`, async () => {
            papel(mestre, { meuNome: 'Na.tsu' });
            montar();
            expect(screen.queryByText('🗑️ Remover minha chave')).toBeNull();
            digitar('Sua chave do Gemini', '  SEGREDO-G  ');
            digitar('Sua chave do Azure', 'SEGREDO-A');
            digitar('Sua região do Azure', 'Brazil South');
            await clicar('💾 Guardar minha chave');
            expect(guardado('Na_tsu')).toMatchObject({ chaveGemini: 'SEGREDO-G', chaveAzure: 'SEGREDO-A', regiaoAzure: 'brazilsouth' });
            expect(screen.getByText(/foi guardada neste navegador/)).toBeTruthy();
            expect(screen.getByText(/Agora: Gemini — 🔑 sua chave · Voz — 🔑 sua chave/)).toBeTruthy();
            expect(useStore.getState().sextaFeiraConfigMesa).toBeNull();

            await clicar('🗑️ Remover minha chave');
            const ok = await screen.findByText('Remover', { selector: 'button.sexta-modal-btn' });
            await act(async () => { fireEvent.click(ok); });
            await waitFor(() => expect(guardado('Na_tsu')).toBeNull());
            expect(campo('Sua chave do Gemini').value).toBe('');
            expect(campo('Sua chave do Azure').value).toBe('');
            expect(screen.getByText(/Agora: Gemini — 💤 sem chave · Voz — 💤 sem chave/)).toBeTruthy();
            semFirebase();
        });
    }
    it('cancelar a remoção mantém a chave', async () => {
        localStorage.setItem('rpgSextaChave_Natsu', JSON.stringify({ chaveGemini: 'G' }));
        useStore.getState().setSextaFeiraConfigPessoal({ chaveGemini: 'G' });
        montar();
        await clicar('🗑️ Remover minha chave');
        await clicar('Cancelar');
        expect(guardado('Natsu')).toEqual({ chaveGemini: 'G' });
    });
    it('recusa chave do Azure sem região válida', async () => {
        montar();
        digitar('Sua chave do Gemini', 'G');
        digitar('Sua chave do Azure', 'A');
        for (const regiao of ['', '!!', '1x']) {
            digitar('Sua região do Azure', regiao);
            await clicar('💾 Guardar minha chave');
            expect(screen.getByText(/Confira a região da voz/)).toBeTruthy();
            expect(screen.getByText('🔊 Testar minha voz').disabled).toBe(true);
        }
        expect(guardado('Natsu')).toBeNull();
        expect(useStore.getState().sextaFeiraConfigPessoal).toBeNull();
        semFirebase();
    });
    it('sem nada digitado os botões ficam desligados', () => {
        montar();
        for (const b of ['💾 Guardar minha chave', '🔍 Testar minha chave', '🔊 Testar minha voz']) expect(screen.getByText(b).disabled).toBe(true);
    });
    it('sem nome não guarda', async () => {
        useStore.setState({ meuNome: '' });
        montar();
        digitar('Sua chave do Gemini', 'G');
        await clicar('💾 Guardar minha chave');
        expect(screen.getByText(/Entre com seu nick/)).toBeTruthy();
        expect(Object.keys(localStorage).filter(k => k.startsWith('rpgSextaChave_'))).toEqual([]);
    });
    it('navegador que recusa gravar avisa e não marca como guardada', async () => {
        montar();
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
        digitar('Sua chave do Gemini', 'G');
        await clicar('💾 Guardar minha chave');
        expect(screen.getByText(/não deixou mexer/)).toBeTruthy();
        expect(useStore.getState().sextaFeiraConfigPessoal).toBeNull();
    });
    it('testar minha chave: lista modelos, e mostra o erro', async () => {
        montar();
        digitar('Sua chave do Gemini', ' SEGREDO ');
        listarModelosGemini.mockResolvedValueOnce([{ id: 'gem-x', nome: 'Gem X' }]);
        await clicar('🔍 Testar minha chave');
        expect(listarModelosGemini).toHaveBeenCalledWith({ chave: 'SEGREDO' });
        expect(screen.getByText(/Chave válida/)).toBeTruthy();
        expect(campo('Seu modelo').tagName).toBe('SELECT');
        listarModelosGemini.mockRejectedValueOnce(new Error('chave ruim'));
        await clicar('🔍 Testar minha chave');
        expect(screen.getByText('❌ chave ruim')).toBeTruthy();
        semFirebase();
    });
    it('testar minha voz usa a chave digitada', async () => {
        montar();
        digitar('Sua chave do Azure', 'A');
        digitar('Sua região do Azure', 'eastus');
        testarVozAzure.mockResolvedValueOnce({ ok: true });
        await clicar('🔊 Testar minha voz');
        expect(testarVozAzure).toHaveBeenCalledWith(expect.objectContaining({ chave: 'A', regiao: 'eastus' }));
        expect(screen.getByText(/Funcionou/)).toBeTruthy();
        testarVozAzure.mockResolvedValueOnce({ ok: false, erro: 'recusada' });
        await clicar('🔊 Testar minha voz');
        expect(screen.getByText('❌ recusada')).toBeTruthy();
        semFirebase();
    });
    it('linha "Agora": sem empréstimo avisa; com empréstimo mostra chave da mesa sem preencher o campo pessoal', () => {
        useStore.getState().setSextaFeiraConfig({ chaveGemini: 'MESA' });
        montar();
        expect(screen.getByText(/o Mestre não está emprestando/)).toBeTruthy();
        act(() => { useStore.getState().setSextaFeiraConfig({ chaveGemini: 'MESA', emprestarParaJogadores: true }); });
        expect(screen.getByText(/Gemini — 🤝 chave da mesa · Voz — 💤 sem chave/)).toBeTruthy();
        expect(screen.queryByText(/não está emprestando/)).toBeNull();
        expect(campo('Sua chave do Gemini').value).toBe('');
    });
    it('Mestre com chave própria e da mesa: cada campo mostra a sua', () => {
        papel(true);
        useStore.getState().setSextaFeiraConfig({ chaveGemini: 'MESA' });
        useStore.getState().setSextaFeiraConfigPessoal({ chaveGemini: 'MINHA' });
        montar();
        expect(campo('Sua chave do Gemini').value).toBe('MINHA');
        expect(screen.getAllByPlaceholderText('AIza...')[0].value).toBe('MESA');
    });
});

describe('AIConfig - empréstimo', () => {
    it('jogador não vê a caixa', () => {
        useStore.getState().setSextaFeiraConfig({ chaveGemini: 'MESA', emprestarParaJogadores: true });
        montar();
        expect(caixa()).toBeNull();
    });
    it('escondida sem chave na mesa', () => {
        papel(true);
        montar();
        expect(caixa()).toBeNull();
        act(() => { useStore.getState().setSextaFeiraConfig({ atualizadoEm: 1 }); });
        expect(caixa()).toBeNull();
    });
    it('liga e desliga; só grava o campo do empréstimo', async () => {
        papel(true);
        useStore.getState().setSextaFeiraConfig({ chaveGemini: 'MESA' });
        useStore.getState().setSextaFeiraConfigPessoal({ chaveGemini: 'SEGREDO' });
        montar();
        expect(caixa().checked).toBe(false);
        await act(async () => { fireEvent.click(caixa()); });
        expect(update).toHaveBeenLastCalledWith('REF', { emprestarParaJogadores: true });
        expect(caixa().checked).toBe(true);
        await act(async () => { fireEvent.click(caixa()); });
        expect(update).toHaveBeenLastCalledWith('REF', { emprestarParaJogadores: null });
        expect(caixa().checked).toBe(false);
        expect(JSON.stringify(update.mock.calls)).not.toContain('SEGREDO');
    });
    it('aparece só com a voz; erro do banco vira aviso', async () => {
        papel(true);
        useStore.getState().setSextaFeiraConfig({ chaveAzure: 'A', regiaoAzure: 'eastus' });
        montar();
        update.mockRejectedValueOnce(new Error('PERMISSION_DENIED'));
        await act(async () => { fireEvent.click(caixa()); });
        expect(screen.getByText(/Não foi possível salvar \(PERMISSION_DENIED\)/)).toBeTruthy();
        expect(caixa().checked).toBe(false);
    });
});
