import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { chamarGemini, esquecerSubstitutosDeModelo } from './sextaFeiraIA';

const enc = new TextEncoder();
const base = { chave: 'K', modelo: 'gemini-a', systemInstruction: 'S', contents: [{ role: 'user', parts: [{ text: 'oi' }] }], esperaInstavelMs: 0 };
const lista = { ok: true, status: 200, json: async () => ({ models: ['a', 'b', 'c', 'd'].map(x => ({ name: `models/gemini-${x}`, supportedGenerationMethods: ['generateContent'] })) }) };
const chunk = (part) => enc.encode(`data: ${JSON.stringify({ candidates: [{ content: { role: 'model', parts: [part] } }] })}\n\n`);
const abortErro = () => Object.assign(new Error('abort'), { name: 'AbortError' });

// passos: [ms de espera, Uint8Array | null (fim)]; sem passo, fica calado até abortar.
const stream = (signal, passos) => ({
    ok: true, status: 200, body: { getReader: () => {
        const fila = [...passos];
        return {
            cancel: async () => {},
            read: () => new Promise((res, rej) => {
                const abortar = () => rej(abortErro());
                if (signal.aborted) return abortar();
                signal.addEventListener('abort', abortar, { once: true });
                const p = fila.shift();
                if (p) setTimeout(() => res(p[1] ? { done: false, value: p[1] } : { done: true }), p[0]);
            }),
        };
    } },
});
const calado = (signal) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(abortErro()), { once: true }));
const modeloDe = (url) => /models\/(gemini-[a-z])/.exec(url)?.[1];
const falso = (porModelo) => {
    const usados = [];
    const f = vi.fn((url, init) => {
        if (url.includes('pageSize')) return Promise.resolve(lista);
        usados.push(modeloDe(url));
        return porModelo(modeloDe(url), init.signal, usados.length);
    });
    f.usados = usados;
    return f;
};
const ok = (signal, t = 'ok') => Promise.resolve(stream(signal, [[0, chunk({ text: t })], [0, null]]));
const rodar = async (opcoes, ms) => {
    const saida = {};
    const p = chamarGemini({ ...base, aoReceberTexto: () => {}, ...opcoes }).then((v) => { saida.v = v; }, (e) => { saida.e = e; });
    await vi.advanceTimersByTimeAsync(ms);
    return { saida, p };
};

beforeEach(() => { esquecerSubstitutosDeModelo(); vi.useFakeTimers(); });
afterEach(() => vi.useRealTimers());

describe('chamarGemini: prazo do primeiro texto', () => {
    it('modelo calado (sem cabeçalhos) dá a vez ao próximo', async () => {
        const f = falso((m, s) => (m === 'gemini-a' ? calado(s) : ok(s)));
        const { saida } = await rodar({ fetchImpl: f, prazoPrimeiroTextoMs: 10000 }, 10050);
        expect(saida.v).toBe('ok');
        expect(f.usados).toHaveLength(2);
        expect(f.usados[1]).not.toBe('gemini-a');
    });
    it('cabeçalhos chegaram mas nenhum pedaço: troca também', async () => {
        const f = falso((m, s) => (m === 'gemini-a' ? Promise.resolve(stream(s, [])) : ok(s)));
        const { saida } = await rodar({ fetchImpl: f, prazoPrimeiroTextoMs: 10000 }, 10050);
        expect(saida.v).toBe('ok');
        expect(f.usados).toHaveLength(2);
    });
    it('depois que o texto chega vale o limite normal', async () => {
        const f = falso((m, s) => Promise.resolve(stream(s, [[5000, chunk({ text: 'Oi ' })], [30000, chunk({ text: 'mundo' })], [0, null]])));
        const { saida } = await rodar({ fetchImpl: f, prazoPrimeiroTextoMs: 10000 }, 36000);
        expect(saida.v).toBe('Oi mundo');
        expect(f.usados).toEqual(['gemini-a']);
    });
    it('sem a opção, espera os 60 s e não troca', async () => {
        const f = falso((m, s) => calado(s));
        const { saida } = await rodar({ fetchImpl: f }, 59000);
        expect(saida).toEqual({});
        await vi.advanceTimersByTimeAsync(2000);
        expect(saida.e.tempo).toBe(true);
        expect(f.usados).toEqual(['gemini-a']);
    });
    it.each([[1, 1], [3, 3], [undefined, 4]])('maxModelos %s tenta %s', async (maxModelos, n) => {
        const f = falso((m, s) => calado(s));
        const { saida } = await rodar({ fetchImpl: f, prazoPrimeiroTextoMs: 1000, maxModelos }, 70000);
        expect(saida.e.tempo).toBe(true);
        expect(f.usados).toHaveLength(n);
        expect(new Set(f.usados).size).toBe(n);
    });
    it('sem outro modelo para assumir, espera o limite normal em vez de desistir', async () => {
        const f = falso((m, s) => Promise.resolve(stream(s, [[30000, chunk({ text: 'demorei' })], [0, null]])));
        const { saida } = await rodar({ fetchImpl: f, prazoPrimeiroTextoMs: 10000, maxModelos: 1 }, 31000);
        expect(saida.v).toBe('demorei');
        expect(f.usados).toEqual(['gemini-a']);
    });
    it('modelo lento e os outros sem cota: volta ao lento e responde, nas duas perguntas seguidas', async () => {
        const semCota = { ok: false, status: 429, json: async () => ({ error: { message: 'quota per day', details: [] } }) };
        const f = falso((m, s) => (m === 'gemini-a' ? Promise.resolve(stream(s, [[20000, chunk({ text: 'devagar' })], [0, null]])) : Promise.resolve(semCota)));
        const opcoes = { fetchImpl: f, prazoPrimeiroTextoMs: 10000, maxModelos: 3 };
        const um = await rodar(opcoes, 35000);
        expect(um.saida.v).toBe('devagar');
        const antes = f.usados.length;
        const dois = await rodar({ ...opcoes, maxModelos: 2 }, 45000);
        expect(dois.saida.v).toBe('devagar');
        expect(f.usados.slice(antes)[0]).toBe('gemini-a');
    });
    it('depois que uma ferramenta rodou não troca de modelo', async () => {
        const executar = vi.fn(async () => ({ ok: 1 }));
        const f = falso((m, s, n) => (n === 1 ? Promise.resolve(stream(s, [[0, chunk({ functionCall: { name: 'x', args: {} } })], [0, null]])) : calado(s)));
        const { saida } = await rodar({ fetchImpl: f, prazoPrimeiroTextoMs: 1000, ferramentas: { declaracoes: [{ name: 'x' }], executar } }, 1500);
        expect(saida).toEqual({});
        await vi.advanceTimersByTimeAsync(60000);
        expect(saida.e.tempo).toBe(true);
        expect(executar).toHaveBeenCalledTimes(1);
        expect(new Set(f.usados)).toEqual(new Set(['gemini-a']));
    });
});
