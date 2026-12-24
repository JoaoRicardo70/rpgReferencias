import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { chamarGemini, aoTrocarModeloGemini, esquecerSubstitutosDeModelo } from './sextaFeiraIA';
import { MODELO_GEMINI_PADRAO as PADRAO } from '../core/sextaFeira';

const resposta = (status, corpo) => ({ ok: status < 400, status, json: async () => corpo, text: async () => JSON.stringify(corpo) });
const ok = () => resposta(200, { candidates: [{ content: { parts: [{ text: 'ok' }] }, finishReason: 'STOP' }] });
const lista = (...ids) => resposta(200, { models: ids.map(id => ({ name: `models/${id}`, supportedGenerationMethods: ['generateContent'] })) });
const nao = () => resposta(404, { error: { message: 'not found' } });
// vivos: modelos que respondem e aparecem na lista.
const api = (vivos) => vi.fn(async (url) => {
    if (url.includes('?pageSize=')) return lista(...vivos);
    return vivos.some(id => url.includes(`/${id}:`)) ? ok() : nao();
});
const pedir = (fetchImpl, extra = {}) => chamarGemini({ chave: 'k', modelo: 'velho', systemInstruction: '', contents: [], fetchImpl, esperaInstavelMs: 0, ...extra });
const usados = (f) => f.mock.calls.map(c => String(c[0])).filter(u => !u.includes('pageSize')).map(u => u.match(/models\/([^:]+):/)[1]);

let trocas; let parar;
beforeEach(() => { esquecerSubstitutosDeModelo(); trocas = []; parar = aoTrocarModeloGemini(t => trocas.push(t)); });
afterEach(() => parar());

describe('chamarGemini: troca de modelo (qa)', () => {
    it.each([undefined, '', '   '])('modelo %j usa o padrão e avisa o padrão como antigo', async (modelo) => {
        const f = api(['gemini-4-flash']);
        await expect(pedir(f, { modelo })).resolves.toBe('ok');
        expect(usados(f)).toEqual([PADRAO, 'gemini-4-flash']);
        expect(trocas).toEqual([{ antigo: PADRAO, novo: 'gemini-4-flash', chave: 'k' }]);
    });
    it('o atalho é por modelo', async () => {
        const f = api(['gemini-4-flash']);
        await pedir(f);
        f.mockClear();
        await pedir(f, { modelo: 'outro-velho' });
        expect(usados(f)).toEqual(['outro-velho', 'gemini-4-flash']);
    });
    it('esquecerSubstitutosDeModelo limpa o atalho', async () => {
        const f = api(['gemini-4-flash']);
        await pedir(f);
        esquecerSubstitutosDeModelo();
        f.mockClear();
        await pedir(f);
        expect(usados(f)).toEqual(['velho', 'gemini-4-flash']);
    });
    it('substituto guardado que também sai do ar é trocado de novo', async () => {
        const vivos = ['gemini-4-flash'];
        const f = api(vivos);
        await pedir(f);
        vivos.splice(0, 1, 'gemini-5-flash');
        f.mockClear();
        await expect(pedir(f)).resolves.toBe('ok');
        expect(usados(f)).toEqual(['gemini-4-flash', 'gemini-5-flash']);
        f.mockClear();
        await pedir(f);
        expect(usados(f)).toEqual(['gemini-5-flash']);
    });
    it('substituto que falha não fica no atalho: a próxima chamada recomeça do original', async () => {
        let cheio = true;
        const f = vi.fn(async (url) => {
            if (url.includes('?pageSize=')) return lista('gemini-4-flash');
            if (url.includes('/velho:')) return nao();
            return cheio ? resposta(429, {}) : ok();
        });
        await expect(pedir(f)).rejects.toMatchObject({ status: 429 });
        cheio = false; f.mockClear();
        await pedir(f);
        expect(usados(f)).toEqual(['velho', 'gemini-4-flash']);
        expect(trocas).toHaveLength(1);
    });
    it('tenta o substituto uma vez só', async () => {
        const f = vi.fn(async (url) => (url.includes('?pageSize=') ? lista('gemini-4-flash', 'gemini-3-flash') : nao()));
        await expect(pedir(f)).rejects.toMatchObject({ status: 404 });
        expect(usados(f)).toEqual(['velho', 'gemini-4-flash']);
    });
    it('falha ao listar devolve o 404 original', async () => {
        const f = vi.fn(async (url) => (url.includes('?pageSize=') ? resposta(403, {}) : nao()));
        await expect(pedir(f)).rejects.toMatchObject({ status: 404 });
        expect(trocas).toEqual([]);
    });
    it('semTrocarModelo não consulta a lista', async () => {
        const f = api(['gemini-4-flash']);
        await expect(pedir(f, { semTrocarModelo: true })).rejects.toMatchObject({ status: 404 });
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('sem chave não faz pedido', async () => {
        const f = api(['gemini-4-flash']);
        await expect(pedir(f, { chave: '' })).rejects.toThrow(/não foi configurada/);
        expect(f).not.toHaveBeenCalled();
    });
    it('quem escuta lançando erro não derruba a resposta; quem saiu não é avisado', async () => {
        const saiu = vi.fn();
        aoTrocarModeloGemini(saiu)();
        const pararRuim = aoTrocarModeloGemini(() => { throw new Error('x'); });
        const depois = vi.fn();
        const pararDepois = aoTrocarModeloGemini(depois);
        await expect(pedir(api(['gemini-4-flash']))).resolves.toBe('ok');
        expect(saiu).not.toHaveBeenCalled();
        expect(depois).toHaveBeenCalledTimes(1);
        pararRuim(); pararDepois();
    });
    it('também troca no streaming', async () => {
        const f = vi.fn(async (url) => {
            if (url.includes('?pageSize=')) return lista('gemini-4-flash');
            if (url.includes('/velho:')) return nao();
            return { ok: true, status: 200, text: async () => `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'fluxo' }] } }] })}\n` };
        });
        await expect(pedir(f, { aoReceberTexto: vi.fn() })).resolves.toBe('fluxo');
        expect(trocas).toHaveLength(1);
    });
});
