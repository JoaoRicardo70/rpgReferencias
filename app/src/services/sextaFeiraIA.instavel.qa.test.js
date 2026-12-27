import { describe, it, expect, vi, beforeEach } from 'vitest';
import { chamarGemini, MAX_TENTATIVAS_INSTAVEL, MAX_TENTATIVAS_REDE, MAX_CONTINUACOES, INSTRUCAO_CONTINUAR, esquecerSubstitutosDeModelo } from './sextaFeiraIA';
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
    it('constantes: 3 tentativas no 5xx, 2 na queda de rede, 2 continuações', () => {
        expect(MAX_TENTATIVAS_INSTAVEL).toBe(3);
        expect(MAX_TENTATIVAS_REDE).toBe(2);
        expect(MAX_CONTINUACOES).toBe(2);
    });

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
    it('4 falhas seguidas (1 + 3 tentativas) lançam "instável" quando não há outro modelo', async () => {
        const f = vi.fn().mockResolvedValue(resp(503));
        await expect(chamarGemini({ ...base, fetchImpl: f })).rejects.toThrow(/instável/);
        expect(aoModelo(f)).toBe(1 + MAX_TENTATIVAS_INSTAVEL);
    });
    it('falhas seguidas em streaming lançam "instável"', async () => {
        const f = vi.fn(() => erroStream(500));
        await expect(chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f })).rejects.toThrow(/instável/);
        expect(aoModelo(f)).toBe(1 + MAX_TENTATIVAS_INSTAVEL);
    });
    it('texto visível cortado por erro 500: continua de onde parou, sem ferramentas e sem repetir', async () => {
        const ao = vi.fn();
        const f = vi.fn()
            .mockResolvedValueOnce(respostaStream(pedacoTexto('Olá, ') + evento({ error: { code: 500, message: 'x' } })))
            .mockResolvedValueOnce(respostaStream(pedacoTexto('tudo bem?')));
        const executar = vi.fn();
        expect(await chamarGemini({ ...base, aoReceberTexto: ao, ferramentas: { declaracoes: decl, executar }, fetchImpl: f })).toBe('Olá, tudo bem?');
        expect(f).toHaveBeenCalledTimes(2);
        const corpo = JSON.parse(f.mock.calls[1][1].body);
        expect(corpo.tools).toBeUndefined();
        expect(corpo.contents.at(-2)).toEqual({ role: 'model', parts: [{ text: 'Olá, ' }] });
        expect(corpo.contents.at(-1)).toEqual({ role: 'user', parts: [{ text: INSTRUCAO_CONTINUAR }] });
        // a tela mostra o texto inteiro crescendo (depois do primeiro pedaço, nunca volta a ficar vazia)
        expect(ao).toHaveBeenLastCalledWith('Olá, tudo bem?');
        const vistos = ao.mock.calls.map(c => c[0]);
        expect(vistos.slice(vistos.indexOf('Olá, ')).every(t => t.startsWith('Olá, '))).toBe(true);
    });
    it('cortes demais: desiste e o erro leva o texto que já apareceu', async () => {
        const f = vi.fn(() => respostaStream(pedacoTexto('pedaço ') + evento({ error: { code: 500, message: 'x' } })));
        const err = await chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f }).catch(e => e);
        expect(err.message).toMatch(/instável/);
        expect(f).toHaveBeenCalledTimes(1 + MAX_CONTINUACOES);
        expect(err.textoParcial).toBe('pedaço pedaço pedaço');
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
    it('queda de rede: tenta de novo (até MAX_TENTATIVAS_REDE) e dá certo', async () => {
        const f = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(texto('voltou'));
        expect(await chamarGemini({ ...base, fetchImpl: f })).toBe('voltou');
        expect(f).toHaveBeenCalledTimes(2);
    });
    it('queda de rede persistente: 1 + MAX_TENTATIVAS_REDE chamadas e mensagem amigável (sem trocar de modelo)', async () => {
        const f = vi.fn().mockRejectedValue(new Error('rede caiu'));
        await expect(chamarGemini({ ...base, fetchImpl: f })).rejects.toThrow(/Verifique a conexão/);
        expect(f).toHaveBeenCalledTimes(1 + MAX_TENTATIVAS_REDE);
    });
    it('tempo limite (AbortError) não é tentado de novo', async () => {
        const f = vi.fn().mockRejectedValue(Object.assign(new Error('a'), { name: 'AbortError' }));
        await expect(chamarGemini({ ...base, fetchImpl: f })).rejects.toThrow(/demorou demais/);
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
