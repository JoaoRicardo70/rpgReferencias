import { describe, it, expect, vi, afterEach } from 'vitest';
import { chamarGemini } from './sextaFeiraIA';

const enc = new TextEncoder();
const base = { chave: 'K', modelo: 'gemini-x', systemInstruction: 'SYS', contents: [{ role: 'user', parts: [{ text: 'oi' }] }], esperaInstavelMs: 0 };
const decl = [{ name: 'ferr', description: 'x', parameters: { type: 'OBJECT', properties: {} } }];
const resp = (status, corpo = {}) => ({ ok: status < 300, status, json: async () => corpo });
const texto = (t) => resp(200, { candidates: [{ content: { parts: [{ text: t }] } }] });
const pedido = () => resp(200, { candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'ferr', args: {} } }] } }] });
const erroThinking = () => resp(400, { error: { message: 'Thinking level HIGH is not supported for this model.' } });
const evento = (o) => `data: ${JSON.stringify(o)}\n\n`;
const stream = (sse) => {
    let lido = false;
    const leitor = { read: async () => (lido ? { done: true } : (lido = true, { done: false, value: enc.encode(sse) })), cancel: vi.fn().mockResolvedValue() };
    return { ok: true, status: 200, json: async () => ({}), body: { getReader: () => leitor } };
};
const corpo = (f, i) => JSON.parse(f.mock.calls[i][1].body);
const alto = () => ({ thinkingConfig: { thinkingLevel: 'high' } });
afterEach(() => vi.useRealTimers());

describe('generationConfig', () => {
    it('configuracaoGeracao vai como generationConfig; ausente nao manda o campo', async () => {
        const f = vi.fn(async () => texto('ok'));
        await chamarGemini({ ...base, configuracaoGeracao: alto(), fetchImpl: f });
        await chamarGemini({ ...base, fetchImpl: f });
        await chamarGemini({ ...base, configuracaoGeracao: {}, fetchImpl: f });
        expect(corpo(f, 0).generationConfig).toEqual(alto());
        expect(corpo(f, 1)).not.toHaveProperty('generationConfig');
        expect(corpo(f, 2)).not.toHaveProperty('generationConfig');
    });
});

describe('400 de thinking', () => {
    it('refaz uma vez sem thinkingConfig, sem mutar o objeto do chamador', async () => {
        const cfg = alto();
        const f = vi.fn().mockResolvedValueOnce(erroThinking()).mockResolvedValueOnce(texto('ok'));
        expect(await chamarGemini({ ...base, configuracaoGeracao: cfg, fetchImpl: f })).toBe('ok');
        expect(f).toHaveBeenCalledTimes(2);
        expect(corpo(f, 1)).not.toHaveProperty('generationConfig');
        expect(cfg).toEqual(alto());
    });
    it('mantem as outras chaves do generationConfig', async () => {
        const f = vi.fn().mockResolvedValueOnce(erroThinking()).mockResolvedValueOnce(texto('ok'));
        await chamarGemini({ ...base, configuracaoGeracao: { ...alto(), temperature: 0.2 }, fetchImpl: f });
        expect(corpo(f, 1).generationConfig).toEqual({ temperature: 0.2 });
    });
    it('nao entra em loop se o erro continuar', async () => {
        const f = vi.fn(async () => erroThinking());
        await expect(chamarGemini({ ...base, configuracaoGeracao: alto(), fetchImpl: f })).rejects.toMatchObject({ status: 400 });
        expect(f).toHaveBeenCalledTimes(2);
    });
    it('sem thinkingConfig nao refaz; 400 de outro assunto nao refaz', async () => {
        const f = vi.fn(async () => erroThinking());
        await expect(chamarGemini({ ...base, fetchImpl: f })).rejects.toThrow();
        expect(f).toHaveBeenCalledTimes(1);
        const g = vi.fn(async () => resp(400, { error: { message: 'request too large' } }));
        await expect(chamarGemini({ ...base, configuracaoGeracao: alto(), fetchImpl: g })).rejects.toThrow();
        expect(g).toHaveBeenCalledTimes(1);
    });
    it('na ultima rodada (maxRodadas 1) refaz a mesma rodada e a ferramenta roda uma vez', async () => {
        const executar = vi.fn().mockResolvedValue({ ok: 1 });
        const f = vi.fn().mockResolvedValueOnce(pedido()).mockResolvedValueOnce(erroThinking()).mockResolvedValueOnce(texto('fim'));
        expect(await chamarGemini({ ...base, maxRodadas: 1, configuracaoGeracao: alto(), ferramentas: { declaracoes: decl, executar }, fetchImpl: f })).toBe('fim');
        expect(executar).toHaveBeenCalledTimes(1);
        expect(corpo(f, 2)).not.toHaveProperty('tools');
        expect(corpo(f, 2)).not.toHaveProperty('generationConfig');
        expect(corpo(f, 2).contents).toEqual(corpo(f, 1).contents);
    });
    it('streaming: erro antes de qualquer texto refaz', async () => {
        const f = vi.fn()
            .mockResolvedValueOnce(stream(evento({ error: { code: 400, message: 'thinking not supported' } })))
            .mockResolvedValueOnce(stream(evento({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] })));
        expect(await chamarGemini({ ...base, aoReceberTexto: vi.fn(), configuracaoGeracao: alto(), fetchImpl: f })).toBe('ok');
        expect(corpo(f, 1)).not.toHaveProperty('generationConfig');
    });
    it('streaming: depois de texto na tela nao refaz', async () => {
        const f = vi.fn(async () => stream(evento({ candidates: [{ content: { parts: [{ text: 'par' }] } }] }) + evento({ error: { code: 400, message: 'thinking' } })));
        await expect(chamarGemini({ ...base, aoReceberTexto: vi.fn(), configuracaoGeracao: alto(), fetchImpl: f })).rejects.toThrow();
        expect(f).toHaveBeenCalledTimes(1);
    });
});

describe('maxRodadas', () => {
    it.each([[undefined, 5], [1, 1], [8, 8], [12, 12], [100, 12], [-3, 1], [2.9, 2], ['x', 5], [0, 5], [null, 5]])
    ('maxRodadas %s -> %i rodadas de ferramenta', async (max, limite) => {
        const f = vi.fn(async (u, init) => (JSON.parse(init.body).tools ? pedido() : texto('fim')));
        const executar = vi.fn().mockResolvedValue({});
        const progresso = [];
        const extra = max === undefined ? {} : { maxRodadas: max };
        expect(await chamarGemini({ ...base, ...extra, ferramentas: { declaracoes: decl, executar }, fetchImpl: f, aoProgresso: e => progresso.push(e) })).toBe('fim');
        expect(executar).toHaveBeenCalledTimes(limite);
        expect(f).toHaveBeenCalledTimes(limite + 1);
        expect(progresso.find(e => e.tipo === 'rodada').max).toBe(limite);
    });
});

describe('tempo limite', () => {
    const pendurado = () => vi.fn((u, { signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { name: 'AbortError' })))));
    it.each([
        ['normal', null, 60000, false], ['alto', alto(), 150000, false],
        ['normal stream', null, 60000, true], ['alto stream', alto(), 150000, true],
    ])('%s', async (_n, cfg, ms, comStream) => {
        vi.useFakeTimers();
        let erro = null;
        const p = chamarGemini({ ...base, configuracaoGeracao: cfg, fetchImpl: pendurado(), ...(comStream ? { aoReceberTexto: () => {} } : {}) }).catch(e => { erro = e; });
        await vi.advanceTimersByTimeAsync(ms - 1);
        expect(erro).toBeNull();
        await vi.advanceTimersByTimeAsync(2);
        await p;
        expect(erro.message).toMatch(/demorou demais/);
    });
});
