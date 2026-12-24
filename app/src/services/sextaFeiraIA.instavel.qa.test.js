import { describe, it, expect, vi, beforeEach } from 'vitest';
import { chamarGemini, MAX_TENTATIVAS_INSTAVEL, esquecerSubstitutosDeModelo } from './sextaFeiraIA';
// O rodízio de modelos guarda estado na sessão (cotas esgotadas, listas): cada teste começa do zero.
beforeEach(() => { esquecerSubstitutosDeModelo(); });
// Pedidos ao modelo (sem contar a consulta à lista de modelos, que o 429 faz para tentar outro modelo).
const aoModelo = (f) => f.mock.calls.filter(([u]) => !String(u).includes('pageSize')).length;

const enc = new TextEncoder();
const base = { chave: 'K', modelo: 'gemini-x', systemInstruction: 'SYS', contents: [{ role: 'user', parts: [{ text: 'oi' }] }], esperaInstavelMs: 0 };
const decl = [{ name: 'ferr', description: 'x', parameters: { type: 'OBJECT', properties: {} } }];
const chamada = { functionCall: { id: 'c1', name: 'ferr', args: {} } };

const resp = (status, corpo = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo });
const texto = (t) => resp(200, { candidates: [{ content: { role: 'model', parts: [{ text: t }] } }] });
const pedido = (parte) => resp(200, { candidates: [{ content: { role: 'model', parts: [parte] } }] });

const evento = (obj) => `data: ${JSON.stringify(obj)}\n\n`;
const pedacoTexto = (t) => evento({ candidates: [{ content: { role: 'model', parts: [{ text: t }] } }] });
function respostaStream(sse, { ok = true, status = 200 } = {}) {
    const bytes = enc.encode(sse);
    let lido = false;
    const leitor = { read: vi.fn(async () => (lido ? { done: true, value: undefined } : (lido = true, { done: false, value: bytes }))), cancel: vi.fn().mockResolvedValue(undefined) };
    return { ok, status, json: async () => ({}), body: { getReader: () => leitor }, _leitor: leitor };
}
const erroStream = (code) => respostaStream(evento({ error: { code, message: 'x' } }));

describe('chamarGemini - Gemini instável (5xx)', () => {
    it('constante de tentativas é 2', () => { expect(MAX_TENTATIVAS_INSTAVEL).toBe(2); });

    it('sem streaming: 503 uma vez e depois sucesso', async () => {
        const f = vi.fn().mockResolvedValueOnce(resp(503)).mockResolvedValueOnce(texto('ok'));
        expect(await chamarGemini({ ...base, fetchImpl: f })).toBe('ok');
        expect(f).toHaveBeenCalledTimes(2);
    });
    it('streaming: 503 (HTTP) uma vez e depois sucesso', async () => {
        const f = vi.fn().mockResolvedValueOnce(respostaStream('', { ok: false, status: 503 })).mockResolvedValueOnce(respostaStream(pedacoTexto('ok')));
        expect(await chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f })).toBe('ok');
        expect(f).toHaveBeenCalledTimes(2);
    });
    it('streaming: erro 503 dentro do stream e depois sucesso', async () => {
        const f = vi.fn().mockResolvedValueOnce(erroStream(503)).mockResolvedValueOnce(respostaStream(pedacoTexto('ok')));
        expect(await chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f })).toBe('ok');
        expect(f).toHaveBeenCalledTimes(2);
    });
    it('rodada de ferramenta seguida de 500 e sucesso: ferramenta roda uma vez só', async () => {
        const f = vi.fn().mockResolvedValueOnce(pedido(chamada)).mockResolvedValueOnce(resp(500)).mockResolvedValueOnce(texto('final'));
        const executar = vi.fn().mockResolvedValue({ ok: 1 });
        expect(await chamarGemini({ ...base, ferramentas: { declaracoes: decl, executar }, fetchImpl: f })).toBe('final');
        expect(executar).toHaveBeenCalledTimes(1);
        expect(f).toHaveBeenCalledTimes(3);
        // o pedido refeito é igual ao que falhou
        expect(f.mock.calls[2][1].body).toBe(f.mock.calls[1][1].body);
    });
    it('duas rodadas com 2 falhas cada ainda dão certo (contador zera)', async () => {
        const f = vi.fn()
            .mockResolvedValueOnce(resp(500)).mockResolvedValueOnce(resp(502)).mockResolvedValueOnce(pedido(chamada))
            .mockResolvedValueOnce(resp(500)).mockResolvedValueOnce(resp(503)).mockResolvedValueOnce(texto('fim'));
        const executar = vi.fn().mockResolvedValue({ ok: 1 });
        expect(await chamarGemini({ ...base, ferramentas: { declaracoes: decl, executar }, fetchImpl: f })).toBe('fim');
        expect(f).toHaveBeenCalledTimes(6);
        expect(executar).toHaveBeenCalledTimes(1);
    });
    it('3 falhas seguidas lançam "instável" (3 chamadas)', async () => {
        const f = vi.fn().mockResolvedValue(resp(503));
        await expect(chamarGemini({ ...base, fetchImpl: f })).rejects.toThrow(/instável/);
        expect(f).toHaveBeenCalledTimes(3);
    });
    it('3 falhas seguidas em streaming lançam "instável"', async () => {
        const f = vi.fn(() => erroStream(500));
        await expect(chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f })).rejects.toThrow(/instável/);
        expect(f).toHaveBeenCalledTimes(3);
    });
    it('texto visível já transmitido e depois erro 500 no stream: não refaz', async () => {
        const f = vi.fn(() => respostaStream(pedacoTexto('parcial') + evento({ error: { code: 500, message: 'x' } })));
        await expect(chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f })).rejects.toThrow(/instável/);
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('só pensamento (thought) antes do erro 500 ainda permite refazer', async () => {
        const pensando = evento({ candidates: [{ content: { parts: [{ text: 'hmm', thought: true }] } }] });
        const f = vi.fn().mockResolvedValueOnce(respostaStream(pensando + evento({ error: { code: 500, message: 'x' } })))
            .mockResolvedValueOnce(respostaStream(pedacoTexto('ok')));
        expect(await chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f })).toBe('ok');
        expect(f).toHaveBeenCalledTimes(2);
    });
    it('texto vazio antes do erro 500 ainda permite refazer', async () => {
        const f = vi.fn().mockResolvedValueOnce(respostaStream(pedacoTexto('') + evento({ error: { code: 500, message: 'x' } })))
            .mockResolvedValueOnce(respostaStream(pedacoTexto('ok')));
        expect(await chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f })).toBe('ok');
        expect(f).toHaveBeenCalledTimes(2);
    });
    it.each([429, 400])('%i não refaz', async (status) => {
        const f = vi.fn().mockResolvedValue(resp(status, { error: { message: 'x' } }));
        await expect(chamarGemini({ ...base, fetchImpl: f })).rejects.toMatchObject({ status });
        expect(aoModelo(f)).toBe(1);
    });
    it.each([429, 400])('%i dentro do stream não refaz', async (code) => {
        const f = vi.fn(() => erroStream(code));
        await expect(chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f })).rejects.toThrow();
        expect(aoModelo(f)).toBe(1);
    });
    it('erro sem status (rede) não refaz', async () => {
        const f = vi.fn().mockRejectedValue(new Error('rede caiu'));
        await expect(chamarGemini({ ...base, fetchImpl: f })).rejects.toThrow();
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('sinal cancelado durante o pedido que deu 503: não refaz', async () => {
        const ctl = new AbortController();
        const f = vi.fn().mockImplementation(async () => { ctl.abort(); return resp(503); });
        await expect(chamarGemini({ ...base, sinal: ctl.signal, fetchImpl: f })).rejects.toThrow();
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('sinal cancelado durante a espera: lança e não pede de novo', async () => {
        const ctl = new AbortController();
        const f = vi.fn().mockImplementation(async () => { setTimeout(() => ctl.abort(), 5); return resp(503); });
        await expect(chamarGemini({ ...base, esperaInstavelMs: 50, sinal: ctl.signal, fetchImpl: f })).rejects.toMatchObject({ cancelado: true });
        expect(f).toHaveBeenCalledTimes(1);
    });
});
