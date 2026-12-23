import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, renderHook, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn(), update: vi.fn(), runTransaction: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(),
    lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    lerFichaReferencia: vi.fn(), guardarFichaReferencia: vi.fn(), apagarFichaReferencia: vi.fn(), marcarAbasFichaReferencia: vi.fn(),
}));
vi.mock('./AIFormContext', async (orig) => ({ ...(await orig()), useAIForm: vi.fn() }));

import { AIConfig } from './AIConfig';
import * as modulo from './AIFormContext';
import * as dados from '../../services/sextaFeiraDados';
import useStore from '../../stores/useStore';

const real = await vi.importActual('./AIFormContext');

// Zip mínimo "stored" com word/document.xml.
function zip(texto) {
    const enc = new TextEncoder();
    const n = enc.encode('word/document.xml'); const d = enc.encode(texto);
    const cdIni = 30 + n.length + d.length;
    const b = new Uint8Array(cdIni + 46 + n.length + 22);
    const v = new DataView(b.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint32(18, d.length, true); v.setUint16(26, n.length, true); b.set(n, 30); b.set(d, 30 + n.length);
    v.setUint32(cdIni, 0x02014b50, true); v.setUint32(cdIni + 20, d.length, true); v.setUint16(cdIni + 28, n.length, true); b.set(n, cdIni + 46);
    const fim = cdIni + 46 + n.length;
    v.setUint32(fim, 0x06054b50, true); v.setUint16(fim + 10, 1, true); v.setUint32(fim + 16, cdIni, true);
    return b.buffer;
}
const p = (s, props = '') => `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}<w:r><w:t>${s}</w:t></w:r></w:p>`;
const TITULO = '<w:pStyle w:val="Title"/>';
const NOVA = '<w:pageBreakBefore/>';
const arquivo = (xml, nome = 'ficha.docx', buffer) => {
    const f = new File(['x'], nome, { type: '' });
    f.arrayBuffer = async () => buffer || zip(`<w:document><w:body>${xml}</w:body></w:document>`);
    return f;
};
const POR_PAGINA = p('Fogo') + p('bola', NOVA) + p('muro') + p('Água', NOVA) + p('onda', NOVA) + p('gelo');
const TEXTO_PAGINAS = '# Fogo\n\nbola\nmuro\n\n# Água\n\nonda\ngelo';

let dialogos;
beforeEach(() => {
    real.limparCacheReferencia();
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    useStore.setState({ isMestre: false, meuNome: 'Ana', mesaId: 'M1', minhaFicha: {}, personagens: {}, sextaFeiraConfig: null, sextaFeiraMemoria: {}, feedCombate: [] });
});
afterEach(() => cleanup());

describe('AIFormContext - DOCX', () => {
    const montar = () => renderHook(() => real.useAIForm(), { wrapper: ({ children }) => <real.AIFormProvider>{children}</real.AIFormProvider> });
    const anexar = async (result, f) => act(async () => { await result.current.handleArquivoSelecionado({ target: { files: [f], value: 'x' } }); });

    it('abas pelas páginas de título', async () => {
        const { result } = montar();
        expect(await result.current.lerDocxComAbas(arquivo(POR_PAGINA))).toEqual({ texto: TEXTO_PAGINAS, abas: ['Fogo', 'Água'] });
    });
    it('estilo Título (>= 2) tem prioridade sobre as páginas de título (uma capa e um divisor soltos não ganham)', async () => {
        const { result } = montar();
        const r = await result.current.lerDocxComAbas(arquivo(POR_PAGINA + p('Outro', TITULO) + p('Mais', TITULO)));
        expect(r.abas).toEqual(['Outro', 'Mais']);
    });
    it('sem páginas de título: usa o estilo Título (>= 2)', async () => {
        const { result } = montar();
        expect(await result.current.lerDocxComAbas(arquivo(p('Fogo', TITULO) + p('bola') + p('Água', TITULO) + p('onda'))))
            .toEqual({ texto: '# Fogo\nbola\n# Água\nonda', abas: ['Fogo', 'Água'] });
    });
    it('um só Título (ou repetido): sem abas', async () => {
        const { result } = montar();
        expect((await result.current.lerDocxComAbas(arquivo(p('Fogo', TITULO) + p('a')))).abas).toEqual([]);
        expect((await result.current.lerDocxComAbas(arquivo(p('Fogo', TITULO) + p('a') + p('Fogo', TITULO)))).abas).toEqual([]);
    });
    it.each(['ficha.docx', 'FICHA.DOCX'])('anexo %s com abas', async (nome) => {
        const { result } = montar();
        await anexar(result, arquivo(POR_PAGINA, nome));
        expect(result.current.anexoCompleto).toEqual({ nome, texto: TEXTO_PAGINAS, abas: ['Fogo', 'Água'] });
    });
    it('anexo sem abas não ganha o campo', async () => {
        const { result } = montar();
        await anexar(result, arquivo(p('oi')));
        expect(result.current.anexoCompleto).toEqual({ nome: 'ficha.docx', texto: 'oi' });
    });
    it('docx inválido e formato não suportado avisam e não anexam', async () => {
        const { result } = montar();
        const alerta = vi.spyOn(window, 'alert').mockImplementation(() => {});
        await anexar(result, arquivo('', 'ruim.docx', new ArrayBuffer(8)));
        expect(alerta).toHaveBeenLastCalledWith('Erro ao ler o arquivo.');
        await anexar(result, new File(['x'], 'a.odt'));
        expect(alerta).toHaveBeenLastCalledWith('Formato não suportado. Use PDF, DOCX, TXT ou MD.');
        expect(result.current.anexoCompleto).toBeFalsy();
        alerta.mockRestore();
    });
});

describe('FichaReferenciaConfig - DOCX', () => {
    let ctx;
    beforeEach(() => {
        dialogos = { confirmar: vi.fn().mockResolvedValue(true), avisar: vi.fn() };
        ctx = {
            isMestre: false, sextaFeiraConfig: null, sextaFeiraMemoria: {}, dialogos,
            carregarReferencia: vi.fn().mockResolvedValue(null), removerReferencia: vi.fn(),
            guardarReferencia: vi.fn().mockResolvedValue({ ok: true, abasMarcadas: 2 }),
            lerDocxComAbas: vi.fn().mockResolvedValue({ texto: TEXTO_PAGINAS, abas: ['Fogo', 'Água'] }),
            lerPdfComAbas: vi.fn(), extrairTextoPDF: vi.fn(),
        };
        modulo.useAIForm.mockImplementation(() => ctx);
    });
    const input = () => document.querySelector('.sexta-referencia input[type="file"]');
    const abrir = async (f = arquivo(POR_PAGINA)) => {
        await act(async () => { render(<AIConfig />); });
        await act(async () => { fireEvent.change(input(), { target: { files: [f] } }); });
    };

    it('usa lerDocxComAbas, mostra as abas e guarda com elas', async () => {
        await abrir();
        expect(ctx.lerDocxComAbas).toHaveBeenCalled();
        expect(ctx.lerPdfComAbas).not.toHaveBeenCalled();
        expect(screen.getByRole('status').textContent).toContain('2 abas do Docs reconhecidas (Fogo, Água)');
        await act(async () => { fireEvent.click(screen.getByText('💾 Guardar')); });
        expect(ctx.guardarReferencia).toHaveBeenCalledWith('Ana', TEXTO_PAGINAS, { abas: ['Fogo', 'Água'] });
    });
    it('input aceita .docx', async () => {
        await act(async () => { render(<AIConfig />); });
        expect(input().getAttribute('accept').split(',')).toContain('.docx');
    });
    it('erro ao ler: status cita .docx', async () => {
        ctx.lerDocxComAbas.mockRejectedValue(new Error('x'));
        await abrir();
        expect(screen.getByRole('status').textContent).toContain('.docx');
    });
});
