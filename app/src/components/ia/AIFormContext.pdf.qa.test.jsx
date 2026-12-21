import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
const pdfMock = vi.hoisted(() => ({ GlobalWorkerOptions: {}, version: '9.9.9', getDocument: vi.fn() }));
vi.mock('pdfjs-dist', () => pdfMock);
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(),
    lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
}));

import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';

const wrapper = ({ children }) => <AIFormProvider>{children}</AIFormProvider>;
const montar = () => renderHook(() => useAIForm(), { wrapper });

const paginas = (...textos) => ({
    promise: Promise.resolve({
        numPages: textos.length,
        getPage: async (i) => ({ getTextContent: async () => ({ items: textos[i - 1].map(str => ({ str })) }) }),
    }),
});
const arquivoPdf = (nome = 'mesa.pdf') => {
    const f = new File(['%PDF'], nome, { type: 'application/pdf' });
    f.arrayBuffer = async () => new ArrayBuffer(4);
    return f;
};
const evento = (file) => ({ target: { files: [file], value: 'x' } });

beforeEach(() => {
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    dados.gravarUltimoResumoEm.mockResolvedValue();
    pdfMock.getDocument.mockReset();
    pdfMock.GlobalWorkerOptions.workerSrc = undefined;
    useStore.setState({ meuNome: 'Ana', minhaFicha: { poderes: [], inventario: [] }, isMestre: false, mesaId: 'M1', sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, personagens: {}, feedCombate: [] });
});
afterEach(cleanup);

describe('AIFormContext - anexar PDF via import dinâmico de pdfjs-dist', () => {
    it('extrai o texto de todas as páginas e define o worker uma vez', async () => {
        pdfMock.getDocument.mockReturnValue(paginas(['Olá', 'mundo'], ['pagina', 'dois']));
        const { result } = montar();
        await act(async () => { await result.current.handleArquivoSelecionado(evento(arquivoPdf())); });
        expect(result.current.arquivoTexto).toBe('Olá mundo\npagina dois\n');
        expect(result.current.nomeArquivo).toBe('mesa.pdf');
        expect(pdfMock.GlobalWorkerOptions.workerSrc).toBe('https://cdn.jsdelivr.net/npm/pdfjs-dist@9.9.9/build/pdf.worker.min.mjs');
        expect(pdfMock.getDocument).toHaveBeenCalledWith({ data: expect.any(ArrayBuffer) });
    });
    it('segundo PDF reaproveita o módulo já carregado (worker não é redefinido)', async () => {
        pdfMock.getDocument.mockReturnValue(paginas(['a']));
        const { result } = montar();
        await act(async () => { await result.current.handleArquivoSelecionado(evento(arquivoPdf('1.pdf'))); });
        pdfMock.GlobalWorkerOptions.workerSrc = 'marcador';
        pdfMock.getDocument.mockReturnValue(paginas(['b']));
        await act(async () => { await result.current.handleArquivoSelecionado(evento(arquivoPdf('2.pdf'))); });
        expect(result.current.arquivoTexto).toBe('b\n');
        expect(pdfMock.GlobalWorkerOptions.workerSrc).toBe('marcador');
    });
    it('trunca textos acima de 15000 caracteres', async () => {
        pdfMock.getDocument.mockReturnValue(paginas(['x'.repeat(20000)]));
        const { result } = montar();
        await act(async () => { await result.current.handleArquivoSelecionado(evento(arquivoPdf())); });
        expect(result.current.arquivoTexto.endsWith('[TEXTO TRUNCADO]')).toBe(true);
    });
    it('falha ao ler o PDF não quebra e não define arquivo', async () => {
        pdfMock.getDocument.mockImplementation(() => { throw new Error('corrompido'); });
        const { result } = montar();
        await act(async () => { await result.current.handleArquivoSelecionado(evento(arquivoPdf())); });
        expect(result.current.nomeArquivo).toBeFalsy();
    });
    it('arquivo .txt não aciona pdfjs', async () => {
        const f = new File(['oi'], 'a.txt', { type: 'text/plain' });
        f.text = async () => 'oi';
        const { result } = montar();
        await act(async () => { await result.current.handleArquivoSelecionado(evento(f)); });
        expect(result.current.arquivoTexto).toBe('oi');
        expect(pdfMock.getDocument).not.toHaveBeenCalled();
    });
});
