import { describe, it, expect, vi, beforeEach } from 'vitest';
import { chamarGemini, aoTrocarModeloGemini, esquecerSubstitutosDeModelo } from './sextaFeiraIA';

const resposta = (status, corpo) => ({ ok: status < 400, status, json: async () => corpo, text: async () => JSON.stringify(corpo) });
const textoOk = (t) => ({ candidates: [{ content: { parts: [{ text: t }] }, finishReason: 'STOP' }] });

beforeEach(() => esquecerSubstitutosDeModelo());

describe('🔁 chamarGemini com modelo que saiu do ar', () => {
    it('no 404, lista os modelos da chave, troca, responde e avisa a troca; da 2ª vez vai direto no substituto', async () => {
        const urls = [];
        const fetchImpl = vi.fn(async (url) => {
            urls.push(url);
            if (url.includes('/modelo-velho:')) return resposta(404, { error: { message: 'models/modelo-velho is not found' } });
            if (url.includes('?pageSize=')) return resposta(200, { models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-2.5-pro', supportedGenerationMethods: ['generateContent'] }] });
            return resposta(200, textoOk('oi!'));
        });
        const trocas = [];
        const parar = aoTrocarModeloGemini((t) => trocas.push(t));
        const r = await chamarGemini({ chave: 'k', modelo: 'modelo-velho', systemInstruction: '', contents: [{ role: 'user', parts: [{ text: 'oi' }] }], fetchImpl, esperaInstavelMs: 0 });
        expect(r).toBe('oi!');
        expect(trocas).toEqual([{ antigo: 'modelo-velho', novo: 'gemini-3.8-flash', chave: 'k' }]);
        urls.length = 0;
        await chamarGemini({ chave: 'k', modelo: 'modelo-velho', systemInstruction: '', contents: [{ role: 'user', parts: [{ text: 'de novo' }] }], fetchImpl, esperaInstavelMs: 0 });
        expect(urls.some(u => u.includes('/modelo-velho:'))).toBe(false);
        expect(urls.some(u => u.includes('pageSize'))).toBe(false);
        parar();
    });
    it('sem substituto na lista, o erro original (traduzido) chega a quem chamou', async () => {
        const fetchImpl = vi.fn(async (url) => (url.includes('?pageSize=') ? resposta(200, { models: [] }) : resposta(404, { error: { message: 'not found' } })));
        await expect(chamarGemini({ chave: 'k', modelo: 'x', systemInstruction: '', contents: [], fetchImpl, esperaInstavelMs: 0 })).rejects.toMatchObject({ status: 404 });
    });
    it('cota esgotada (429) não troca o modelo da config: só tenta outro nesta pergunta', async () => {
        const fetchImpl = vi.fn(async () => resposta(429, { error: { message: 'quota' } }));
        const trocas = []; const parar = aoTrocarModeloGemini(t => trocas.push(t));
        await expect(chamarGemini({ chave: 'k', modelo: 'x', systemInstruction: '', contents: [], fetchImpl, esperaInstavelMs: 0 })).rejects.toMatchObject({ status: 429 });
        expect(trocas).toEqual([]);
        parar();
    });
});

describe('🔁 troca de modelo só quando é seguro', () => {
    it('se o modelo ainda aparece na lista da chave, o 404 era outra coisa: não troca', async () => {
        const fetchImpl = vi.fn(async (url) => (url.includes('?pageSize=')
            ? resposta(200, { models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-a', supportedGenerationMethods: ['generateContent'] }] })
            : resposta(404, { error: { message: 'not found' } })));
        const trocas = []; const parar = aoTrocarModeloGemini(t => trocas.push(t));
        await expect(chamarGemini({ chave: 'k', modelo: 'gemini-a', systemInstruction: '', contents: [], fetchImpl, esperaInstavelMs: 0 })).rejects.toMatchObject({ status: 404 });
        expect(trocas).toEqual([]);
        parar();
    });
    it('se o substituto também falha, nada é guardado nem avisado', async () => {
        const fetchImpl = vi.fn(async (url) => {
            if (url.includes('?pageSize=')) return resposta(200, { models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] });
            if (url.includes('/gemini-3.8-flash:')) return resposta(429, { error: { message: 'quota' } });
            return resposta(404, { error: { message: 'not found' } });
        });
        const trocas = []; const parar = aoTrocarModeloGemini(t => trocas.push(t));
        await expect(chamarGemini({ chave: 'k', modelo: 'velho', systemInstruction: '', contents: [], fetchImpl, esperaInstavelMs: 0 })).rejects.toMatchObject({ status: 429 });
        expect(trocas).toEqual([]);
        parar();
    });
    it('a troca avisa qual chave levou o 404 (e o atalho da sessão é por chave)', async () => {
        const fetchImpl = vi.fn(async (url) => {
            if (url.includes('/velho:')) return resposta(404, { error: { message: 'gone' } });
            if (url.includes('?pageSize=')) return resposta(200, { models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] });
            return resposta(200, textoOk('ok'));
        });
        const trocas = []; const parar = aoTrocarModeloGemini(t => trocas.push(t));
        await chamarGemini({ chave: 'chave-A', modelo: 'velho', systemInstruction: '', contents: [], fetchImpl, esperaInstavelMs: 0 });
        expect(trocas).toEqual([{ antigo: 'velho', novo: 'gemini-3.8-flash', chave: 'chave-A' }]);
        fetchImpl.mockClear();
        await chamarGemini({ chave: 'chave-B', modelo: 'velho', systemInstruction: '', contents: [], fetchImpl, esperaInstavelMs: 0 });
        expect(fetchImpl.mock.calls.some(([u]) => String(u).includes('/velho:'))).toBe(true);
        parar();
    });
});
