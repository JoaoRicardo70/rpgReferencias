import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, renderHook, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn(), update: vi.fn(), runTransaction: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
const pdfMock = vi.hoisted(() => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('pdfjs-dist', () => pdfMock);
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(),
    lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    lerFichaReferencia: vi.fn(), guardarFichaReferencia: vi.fn(), apagarFichaReferencia: vi.fn(), marcarAbasFichaReferencia: vi.fn(),
}));
// O AIConfig usa o contexto falso; o AIFormContext de verdade é importado à parte (importActual).
vi.mock('./AIFormContext', async (orig) => ({ ...(await orig()), useAIForm: vi.fn() }));

import { AIConfig } from './AIConfig';
import * as modulo from './AIFormContext';
import * as dados from '../../services/sextaFeiraDados';
import useStore from '../../stores/useStore';

const real = await vi.importActual('./AIFormContext');

const pdfCom = (...textos) => ({
    promise: Promise.resolve({
        numPages: textos.length,
        getPage: async (i) => ({ getTextContent: async () => ({ items: textos[i - 1].split('\n').map(str => ({ str, hasEOL: true })) }) }),
    }),
});
const COM_ABAS = ['Fogo\nBola:\nx\nq1', 'Fogo\nMuro:\ny\nq2', 'Água\nOnda:\nz\nq3', 'Água\nGelo:\nw\nq4'];
const TEXTO_ABAS = '# Fogo\n\nBola:\nx\nq1\n\nMuro:\ny\nq2\n\n# Água\n\nOnda:\nz\nq3\n\nGelo:\nw\nq4';
const arquivoPdf = () => {
    const f = new File(['%PDF'], 'ficha.pdf', { type: 'application/pdf' });
    f.arrayBuffer = async () => new ArrayBuffer(4);
    return f;
};

beforeEach(() => {
    real.limparCacheReferencia();
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.guardarFichaReferencia.mockResolvedValue();
    dados.marcarAbasFichaReferencia.mockResolvedValue();
    dados.lerFichaReferencia.mockResolvedValue(null);
    pdfMock.getDocument.mockReset();
    useStore.setState({ isMestre: false, meuNome: 'Ana', mesaId: 'M1', minhaFicha: {}, personagens: {}, sextaFeiraConfig: null, sextaFeiraMemoria: {}, feedCombate: [] });
});
afterEach(() => cleanup());

describe('AIFormContext - PDF com abas', () => {
    const montar = () => renderHook(() => real.useAIForm(), { wrapper: ({ children }) => <real.AIFormProvider>{children}</real.AIFormProvider> });
    const anexar = async (result) => act(async () => { await result.current.handleArquivoSelecionado({ target: { files: [arquivoPdf()], value: 'x' } }); });

    it('lerPdfComAbas: texto organizado e abas', async () => {
        pdfMock.getDocument.mockReturnValue(pdfCom(...COM_ABAS));
        const { result } = montar();
        expect(await result.current.lerPdfComAbas(arquivoPdf())).toEqual({ texto: TEXTO_ABAS, abas: ['Fogo', 'Água'] });
    });
    it('PDF comum: formato antigo (página + \\n) e abas []', async () => {
        pdfMock.getDocument.mockReturnValue(pdfCom('um\ndois', 'tres'));
        const { result } = montar();
        expect(await result.current.lerPdfComAbas(arquivoPdf())).toEqual({ texto: 'um\ndois\ntres\n', abas: [] });
        expect(await result.current.extrairTextoPDF(arquivoPdf())).toBe('um\ndois\ntres\n');
    });
    it('anexo guarda as abas em anexoCompleto', async () => {
        pdfMock.getDocument.mockReturnValue(pdfCom(...COM_ABAS));
        const { result } = montar();
        await anexar(result);
        expect(result.current.anexoCompleto).toEqual({ nome: 'ficha.pdf', texto: TEXTO_ABAS, abas: ['Fogo', 'Água'] });
    });
    it('anexo sem abas não ganha o campo abas', async () => {
        pdfMock.getDocument.mockReturnValue(pdfCom('oi'));
        const { result } = montar();
        await anexar(result);
        expect(result.current.anexoCompleto).toEqual({ nome: 'ficha.pdf', texto: 'oi\n' });
    });
    it('guardarReferencia marca as abas normalizadas depois de salvar', async () => {
        const { result } = montar();
        const r = await result.current.guardarReferencia('Ana', TEXTO_ABAS, { abas: [' Fogo ', 'fogo', 'Água', '123'] });
        expect(r).toMatchObject({ ok: true, abasMarcadas: 2, abasFalharam: false });
        expect(dados.marcarAbasFichaReferencia).toHaveBeenCalledWith('M1', 'Ana', ['Fogo', 'Água']);
        expect(dados.guardarFichaReferencia.mock.invocationCallOrder[0]).toBeLessThan(dados.marcarAbasFichaReferencia.mock.invocationCallOrder[0]);
    });
    it.each([undefined, {}, { abas: [] }])('sem abas (%j) não mexe nas marcadas', async (opcoes) => {
        const { result } = montar();
        expect(await result.current.guardarReferencia('Ana', 'x', opcoes)).toMatchObject({ ok: true, abasMarcadas: 0, abasFalharam: false });
        expect(dados.marcarAbasFichaReferencia).not.toHaveBeenCalled();
    });
    it('falha ao marcar: ainda ok, com abasFalharam', async () => {
        dados.marcarAbasFichaReferencia.mockRejectedValue(new Error('x'));
        const { result } = montar();
        expect(await result.current.guardarReferencia('Ana', 'x', { abas: ['Fogo'] })).toMatchObject({ ok: true, abasMarcadas: 0, abasFalharam: true });
    });
    it('falha ao salvar: não marca abas', async () => {
        dados.guardarFichaReferencia.mockRejectedValue(new Error('x'));
        const { result } = montar();
        expect((await result.current.guardarReferencia('Ana', 'x', { abas: ['Fogo'] })).ok).toBe(false);
        expect(dados.marcarAbasFichaReferencia).not.toHaveBeenCalled();
    });
});

describe('FichaReferenciaConfig - PDF com abas', () => {
    let ctx;
    beforeEach(() => {
        ctx = {
            isMestre: false, sextaFeiraConfig: null, sextaFeiraMemoria: {}, dialogos: { confirmar: vi.fn().mockResolvedValue(true) },
            carregarReferencia: vi.fn().mockResolvedValue(null), removerReferencia: vi.fn().mockResolvedValue(true),
            guardarReferencia: vi.fn().mockResolvedValue({ ok: true, abasMarcadas: 2 }),
            lerPdfComAbas: vi.fn().mockResolvedValue({ texto: TEXTO_ABAS, abas: ['Fogo', 'Água'] }),
            extrairTextoPDF: vi.fn(),
        };
        modulo.useAIForm.mockImplementation(() => ctx);
    });
    const campo = () => screen.getByLabelText('Texto da ficha de referência');
    const abrir = async () => {
        await act(async () => { render(<AIConfig />); });
        const input = [...document.querySelectorAll('.sexta-referencia input[type="file"]')][0];
        await act(async () => { fireEvent.change(input, { target: { files: [arquivoPdf()] } }); });
    };
    const guardar = () => act(async () => { fireEvent.click(screen.getByText('💾 Guardar')); });

    it('abre com lerPdfComAbas, avisa as abas, guarda com { abas } e confirma', async () => {
        await abrir();
        expect(ctx.lerPdfComAbas).toHaveBeenCalled();
        expect(ctx.extrairTextoPDF).not.toHaveBeenCalled();
        expect(screen.getByRole('status').textContent).toContain('2 abas do Docs reconhecidas (Fogo, Água)');
        expect(campo().value).toBe(TEXTO_ABAS);
        await guardar();
        expect(ctx.guardarReferencia).toHaveBeenCalledWith('Ana', TEXTO_ABAS, { abas: ['Fogo', 'Água'] });
        expect(screen.getByRole('status').textContent).toContain('2 abas marcadas sozinhas');
    });
    it('texto editado depois de abrir: guarda sem abas', async () => {
        ctx.guardarReferencia.mockResolvedValue({ ok: true, abasMarcadas: 0 });
        await abrir();
        fireEvent.change(campo(), { target: { value: `${TEXTO_ABAS}!` } });
        await guardar();
        expect(ctx.guardarReferencia).toHaveBeenCalledWith('Ana', `${TEXTO_ABAS}!`, { abas: [] });
        expect(screen.getByRole('status').textContent).not.toContain('marcadas sozinhas');
    });
    it('abasFalharam mostra aviso', async () => {
        ctx.guardarReferencia.mockResolvedValue({ ok: true, abasMarcadas: 0, abasFalharam: true });
        await abrir();
        await guardar();
        expect(screen.getByRole('status').textContent).toContain('Não consegui marcar as abas');
    });
    it('PDF sem abas: status sem menção a abas', async () => {
        ctx.lerPdfComAbas.mockResolvedValue({ texto: 'comum\n', abas: [] });
        await abrir();
        expect(screen.getByRole('status').textContent).not.toContain('abas');
    });
});
