import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(), memorizarFato: vi.fn(),
    lerFichaReferencia: vi.fn(), guardarFichaReferencia: vi.fn(), apagarFichaReferencia: vi.fn(),
}));

import { AIChat } from './AIChat';
import { AIFormProvider, useAIForm, MAX_CHARS_ANEXO } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';

let api;
const Espia = () => { api = useAIForm(); return null; };
const montar = async () => { await act(async () => { render(<AIFormProvider><Espia /><AIChat /></AIFormProvider>); }); };
const anexar = async (texto) => {
    const file = { name: 'ficha.txt', type: 'text/plain', text: async () => texto };
    await act(async () => { await api.handleArquivoSelecionado({ target: { files: [file], value: '' } }); });
};
const semear = (texto) => localStorage.setItem('rpgSextaFeira_chat_M1_Ana', JSON.stringify([{ role: 'ai', texto }]));

beforeEach(() => {
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.memorizarFato.mockResolvedValue();
    dados.guardarFichaReferencia.mockResolvedValue();
    useStore.setState({ meuNome: 'Ana', minhaFicha: {}, isMestre: false, mesaId: 'M1', sextaFeiraMemoria: {}, loreCapitulosPresente: [], loreCapitulosFuturo: [] });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('botão do anexo', () => {
    it('guarda o anexo inteiro, antes do corte', async () => {
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        await montar();
        const texto = `${'a'.repeat(MAX_CHARS_ANEXO + 500)}FIM`;
        await anexar(texto);
        await act(async () => { fireEvent.click(screen.getByText('📄 Guardar como ficha')); });
        expect(dados.guardarFichaReferencia).toHaveBeenCalledWith('M1', 'Ana', { texto, autor: 'Ana' });
        expect(screen.getByText('✅ Guardada')).toBeTruthy();
    });
    it('cancelar não guarda', async () => {
        vi.spyOn(window, 'confirm').mockReturnValue(false);
        await montar();
        await anexar('abc');
        await act(async () => { fireEvent.click(screen.getByText('📄 Guardar como ficha')); });
        expect(dados.guardarFichaReferencia).not.toHaveBeenCalled();
    });
    it('sem o anexo inteiro o botão não aparece', async () => {
        await montar();
        act(() => { api.setArquivoTexto('x'); api.setNomeArquivo('outro.txt'); });
        expect(screen.queryByText('📄 Guardar como ficha')).toBeNull();
    });
});

describe('Memorizar texto longo', () => {
    it.each([[501, false, 1, 0], [501, true, 1, 1], [500, false, 0, 1]])('%i caracteres, confirma=%s', async (n, ok, perguntas, gravacoes) => {
        const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(ok);
        useStore.setState({ isMestre: true });
        semear('z'.repeat(n));
        await montar();
        await act(async () => { fireEvent.click(screen.getByText('📌 Memorizar')); });
        expect(confirmar).toHaveBeenCalledTimes(perguntas);
        expect(dados.memorizarFato).toHaveBeenCalledTimes(gravacoes);
    });
});
