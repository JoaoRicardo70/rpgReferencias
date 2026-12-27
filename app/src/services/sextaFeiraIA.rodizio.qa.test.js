import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    chamarGemini, esquecerSubstitutosDeModelo, definirEsperaPadraoInstavel, esperarOnline, ehFalhaPassageira,
    aoTrocarModeloGemini, MAX_TENTATIVAS_INSTAVEL, MAX_CONTINUACOES,
} from './sextaFeiraIA';

const resp = (status, corpo = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo });
const texto = (t) => resp(200, { candidates: [{ content: { role: 'model', parts: [{ text: t }] } }] });
const enc = new TextEncoder();
const evento = (obj) => `data: ${JSON.stringify(obj)}\n\n`;
const pedaco = (t) => evento({ candidates: [{ content: { role: 'model', parts: [{ text: t }] } }] });
const erro500 = evento({ error: { code: 500, message: 'x' } });
function stream(sse) {
    let lido = false;
    return { ok: true, status: 200, json: async () => ({}), body: { getReader: () => ({ read: async () => (lido ? { done: true } : (lido = true, { done: false, value: enc.encode(sse) })), cancel: async () => {} }) } };
}
const lista = (...ids) => resp(200, { models: ids.map(id => ({ name: `models/${id}`, supportedGenerationMethods: ['generateContent'] })) });
const modeloDe = (url) => (String(url).match(/models\/([^:?]+):/) || [])[1];
// fetch falso: `porModelo[id]()` responde cada modelo; a consulta à lista devolve `ids`.
function api(porModelo, ids = ['gemini-a', 'gemini-b']) {
    const f = vi.fn(async (url) => (String(url).includes('pageSize') ? lista(...ids) : porModelo[modeloDe(url)]()));
    f.modelos = () => f.mock.calls.map(c => modeloDe(c[0])).filter(Boolean);
    return f;
}
const base = { chave: 'K', modelo: 'gemini-a', systemInstruction: 'S', contents: [{ role: 'user', parts: [{ text: 'oi' }] }], esperaInstavelMs: 0 };
const decl = [{ name: 'ferr', description: 'x', parameters: { type: 'OBJECT', properties: {} } }];

beforeEach(() => { esquecerSubstitutosDeModelo(); definirEsperaPadraoInstavel(0); });
afterEach(() => { definirEsperaPadraoInstavel(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('rodízio quando o modelo fica instável', () => {
    it('depois de 1+3 falhas 5xx passa para o segundo modelo, sem gravar troca', async () => {
        const ouvinte = vi.fn(); const sair = aoTrocarModeloGemini(ouvinte);
        const f = api({ 'gemini-a': () => resp(503), 'gemini-b': () => texto('do b') });
        expect(await chamarGemini({ ...base, fetchImpl: f })).toBe('do b');
        expect(f.modelos()).toEqual([...Array(1 + MAX_TENTATIVAS_INSTAVEL).fill('gemini-a'), 'gemini-b']);
        expect(ouvinte).not.toHaveBeenCalled();
        sair();
    });
    it('a pergunta seguinte pula o modelo instável; depois de 3 min volta a ele', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        let aOk = false;
        const f = api({ 'gemini-a': () => (aOk ? texto('a') : resp(500)), 'gemini-b': () => texto('b') });
        await chamarGemini({ ...base, fetchImpl: f });
        aOk = true; f.mockClear();
        expect(await chamarGemini({ ...base, fetchImpl: f })).toBe('b');
        expect(f.modelos()).toEqual(['gemini-b']);
        vi.setSystemTime(Date.now() + 3 * 60 * 1000 + 1); f.mockClear();
        expect(await chamarGemini({ ...base, fetchImpl: f })).toBe('a');
    });
    it('todos instáveis: erro "instável"; a próxima pergunta ainda tenta (não fica travado)', async () => {
        const f = api({ 'gemini-a': () => resp(503), 'gemini-b': () => resp(503) });
        await expect(chamarGemini({ ...base, fetchImpl: f })).rejects.toThrow(/instável/);
        // O modelo do chat: 1 + 3 tentativas; o seguinte, depois de um sobrecarregado, só 1 + 1 (espera menor).
        expect(f.modelos()).toHaveLength(6);
        const g = api({ 'gemini-a': () => texto('voltou'), 'gemini-b': () => texto('voltou') });
        expect(await chamarGemini({ ...base, fetchImpl: g })).toBe('voltou');
    });
    it('semTrocarModelo: não troca nem consulta a lista', async () => {
        const f = api({ 'gemini-a': () => resp(503) });
        await expect(chamarGemini({ ...base, semTrocarModelo: true, fetchImpl: f })).rejects.toThrow(/instável/);
        expect(f.mock.calls).toHaveLength(4);
    });
    it('depois de uma ferramenta rodar não troca de modelo', async () => {
        let n = 0;
        const f = api({ 'gemini-a': () => (n++ === 0 ? resp(200, { candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'ferr', args: {} } }] } }] }) : resp(503)), 'gemini-b': () => texto('b') });
        const executar = vi.fn(async () => ({ ok: 1 }));
        await expect(chamarGemini({ ...base, ferramentas: { declaracoes: decl, executar }, fetchImpl: f })).rejects.toThrow(/instável/);
        expect(f.modelos()).not.toContain('gemini-b');
        expect(executar).toHaveBeenCalledTimes(1);
    });
    it('com texto na tela não troca de modelo e o erro leva o parcial', async () => {
        const f = api({ 'gemini-a': () => stream(pedaco('x ') + erro500), 'gemini-b': () => stream(pedaco('b')) });
        const err = await chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f }).catch(e => e);
        expect(f.modelos()).toEqual(Array(1 + MAX_CONTINUACOES).fill('gemini-a'));
        expect(err.textoParcial).toBe('x x x');
    });
    it('outros modelos sem cota não devem virar "cota acabou" quando o modelo escolhido só está instável', async () => {
        const f = api({ 'gemini-a': () => resp(503), 'gemini-b': () => resp(429, { error: { message: 'quota per day' } }) });
        const err = await chamarGemini({ ...base, fetchImpl: f }).catch(e => e);
        expect(err.message).toMatch(/instável/);
    });
});

describe('continuação de resposta cortada', () => {
    it.each([['vazia', pedaco('')], ['só pensamento', evento({ candidates: [{ content: { parts: [{ text: 'h', thought: true }] } }] })]])('continuação %s vira erro com o que chegou', async (_n, sse) => {
        const f = vi.fn().mockResolvedValueOnce(stream(pedaco('Começo ') + erro500)).mockResolvedValueOnce(stream(sse));
        const err = await chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f }).catch(e => e);
        expect(err).toBeInstanceOf(Error);
        expect(err.textoParcial).toBe('Começo');
    });
    it('continuação que começa no meio da palavra cola sem espaço', async () => {
        const f = vi.fn().mockResolvedValueOnce(stream(pedaco('Sexta-') + erro500)).mockResolvedValueOnce(stream(pedaco('feira')));
        expect(await chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f })).toBe('Sexta-feira');
    });
    it('falha 429 na continuação também preserva o parcial', async () => {
        const f = vi.fn(async (u) => (String(u).includes('pageSize') ? lista('gemini-a') : (f.n++ ? resp(429, { error: { message: 'x' } }) : stream(pedaco('meio ') + erro500))));
        f.n = 0;
        const err = await chamarGemini({ ...base, aoReceberTexto: vi.fn(), fetchImpl: f }).catch(e => e);
        expect(err.status).toBe(429);
        expect(err.textoParcial).toBe('meio');
    });
});

describe('rede, cancelamento e utilitários', () => {
    it('offline: só pede de novo depois do evento "online"', async () => {
        vi.stubGlobal('navigator', { onLine: false });
        const f = vi.fn().mockRejectedValueOnce(new TypeError('x')).mockResolvedValueOnce(texto('ok'));
        const p = chamarGemini({ ...base, fetchImpl: f });
        await new Promise(r => setTimeout(r, 30));
        expect(f).toHaveBeenCalledTimes(1);
        window.dispatchEvent(new Event('online'));
        expect(await p).toBe('ok');
        expect(f).toHaveBeenCalledTimes(2);
    });
    it('offline sem voltar: esperarOnline desiste no tempo máximo; online resolve na hora', async () => {
        vi.stubGlobal('navigator', { onLine: false });
        await esperarOnline(10);
        vi.stubGlobal('navigator', { onLine: true });
        await esperarOnline(100000);
    });
    it('cancelar esperando a internet termina na hora, sem novo pedido', async () => {
        vi.stubGlobal('navigator', { onLine: false });
        const ctl = new AbortController();
        const f = vi.fn().mockRejectedValue(new TypeError('x'));
        const p = chamarGemini({ ...base, sinal: ctl.signal, fetchImpl: f });
        setTimeout(() => ctl.abort(), 10);
        await expect(p).rejects.toMatchObject({ cancelado: true });
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('cancelar no meio de um backoff longo não espera o backoff', async () => {
        const ctl = new AbortController();
        const f = vi.fn().mockResolvedValue(resp(503));
        const inicio = Date.now();
        setTimeout(() => ctl.abort(), 10);
        await expect(chamarGemini({ ...base, esperaInstavelMs: 60000, sinal: ctl.signal, fetchImpl: f })).rejects.toMatchObject({ cancelado: true });
        expect(Date.now() - inicio).toBeLessThan(2000);
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('backoff cresce 1x, 2x, 4x', async () => {
        const esperas = []; const orig = globalThis.setTimeout;
        vi.stubGlobal('setTimeout', (fn, ms, ...r) => { if (ms >= 7 && ms <= 28) esperas.push(ms); return orig(fn, ms, ...r); });
        await expect(chamarGemini({ ...base, semTrocarModelo: true, esperaInstavelMs: 7, fetchImpl: vi.fn().mockResolvedValue(resp(500)) })).rejects.toThrow();
        expect(esperas).toEqual([7, 14, 28]);
    });
    it('ehFalhaPassageira', () => {
        expect(ehFalhaPassageira({ status: 500 })).toBe(true);
        expect(ehFalhaPassageira({ rede: true })).toBe(true);
        expect(ehFalhaPassageira({ status: 429 })).toBe(false);
        expect(ehFalhaPassageira({ tempo: true })).toBe(false);
        expect(ehFalhaPassageira({ status: 503, cancelado: true })).toBe(false);
        expect(ehFalhaPassageira(null)).toBe(false);
    });
});
