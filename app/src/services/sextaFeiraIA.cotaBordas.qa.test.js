import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { chamarGemini, esquecerSubstitutosDeModelo, aoTrocarModeloGemini } from './sextaFeiraIA';

const resposta = (status, corpo) => ({ ok: status < 400, status, json: async () => corpo });
const ok = (t) => resposta(200, { candidates: [{ content: { parts: [{ text: t }] }, finishReason: 'STOP' }] });
const lista = (ids) => resposta(200, { models: ids.map(id => ({ name: `models/${id}`, supportedGenerationMethods: ['generateContent'] })) });
const dia = () => resposta(429, { error: { message: 'q', details: [{ violations: [{ quotaId: 'RequestsPerDay' }] }] } });
const minuto = (s) => resposta(429, { error: { message: 'q', details: [{ retryDelay: `${s}s` }] } });
const CHAT = 'gemini-3.8-flash';
const B = 'gemini-3.5-flash';
const LITE = 'gemini-3.5-flash-lite';
// estado mutável: o teste muda a lista e as respostas no meio do caminho.
const api = (ids, falhas = {}) => {
    const s = { ids, falhas };
    s.f = vi.fn(async (url, init) => {
        if (url.includes('?pageSize=')) return lista(s.ids);
        const m = url.match(/models\/([^:]+):/)[1];
        const falha = s.falhas[m];
        return falha ? falha(init.headers['x-goog-api-key']) : ok(`de ${m}`);
    });
    return s;
};
const modelos = (f) => f.mock.calls.map(c => String(c[0])).filter(u => !u.includes('pageSize')).map(u => u.match(/models\/([^:]+):/)[1]);
const listagens = (f) => f.mock.calls.filter(c => String(c[0]).includes('pageSize')).length;
const pedir = (s, extra = {}) => chamarGemini({ chave: 'k', modelo: CHAT, systemInstruction: '', contents: [], fetchImpl: s.f, esperaInstavelMs: 0, ...extra });

beforeEach(() => { esquecerSubstitutosDeModelo(); vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-24T12:00:00Z')); });
afterEach(() => { vi.useRealTimers(); });

describe('validade da marca de esgotado', () => {
    it.each([
        ['por minuto, 30 s', () => minuto(30), 30000],
        ['mínimo de 20 s', () => minuto(1), 20000],
        ['máximo de 5 min', () => minuto(3600), 300000],
        ['do dia: até 08:00 UTC', dia, 20 * 3600 * 1000],
    ])('%s: volta a tentar o modelo do chat só depois do prazo', async (_n, falha, prazo) => {
        const s = api([CHAT, B], { [CHAT]: falha });
        await pedir(s);
        s.falhas = {};
        vi.advanceTimersByTime(prazo - 1);
        await expect(pedir(s)).resolves.toBe(`de ${B}`);
        vi.advanceTimersByTime(1);
        await expect(pedir(s)).resolves.toBe(`de ${CHAT}`);
    });
    it('tudo esgotado: a pergunta seguinte faz só uma sondagem', async () => {
        const s = api([CHAT, B], { [CHAT]: dia, [B]: dia });
        await pedir(s).catch(() => {});
        s.f.mockClear();
        await expect(pedir(s)).rejects.toMatchObject({ status: 429 });
        expect(modelos(s.f)).toEqual([CHAT]);
    });
    it('espera curta: "em alguns minutos", sem hora', async () => {
        const s = api([CHAT], { [CHAT]: () => minuto(30) });
        const e = await pedir(s).catch(x => x);
        expect(e.message).toMatch(/Volta em alguns minutos/);
        expect(e.cotaVoltaEm).toBe(Date.now() + 30000);
    });
    it('a hora de volta é a mais cedo entre os modelos marcados', async () => {
        const s = api([CHAT, B], { [CHAT]: dia, [B]: () => minuto(40) });
        const e = await pedir(s).catch(x => x);
        expect(e.cotaVoltaEm).toBe(Date.now() + 40000);
    });
    it('depois do 5º modelo: a próxima pergunta alcança os que sobraram', async () => {
        const ids = [CHAT, 'gemini-3.5-flash', 'gemini-3.4-flash', 'gemini-3.3-flash', 'gemini-3.2-flash'];
        const s = api(ids, Object.fromEntries(ids.slice(0, 4).map(i => [i, dia])));
        await expect(pedir(s)).rejects.toMatchObject({ status: 429 });
        await expect(pedir(s)).resolves.toBe('de gemini-3.2-flash');
    });
});

describe('várias chaves ao mesmo tempo', () => {
    it('perguntas simultâneas: marcas e listas não se misturam', async () => {
        const s = api([CHAT, B], { [CHAT]: (chave) => (chave === 'k1' ? dia() : ok('chat k2')) });
        const r = await Promise.all([pedir(s, { chave: 'k1' }), pedir(s, { chave: 'k2' }), pedir(s, { chave: 'k1' })]);
        expect(r).toEqual([`de ${B}`, 'chat k2', `de ${B}`]);
        await expect(pedir(s, { chave: 'k2' })).resolves.toBe('chat k2');
    });
    it('a hora de volta de uma chave não usa a de outra (nem a de prefixo igual)', async () => {
        const s = api([CHAT], { [CHAT]: (c) => (c === 'k' ? dia() : minuto(30)) });
        await pedir(s, { chave: 'k2' }).catch(() => {});
        const e = await pedir(s).catch(x => x);
        expect(e.cotaVoltaEm).toBe(Date.parse('2026-12-25T08:00:00Z'));
    });
});

describe('lista de modelos guardada por 10 minutos', () => {
    it('reaproveita até 10 min e consulta de novo depois', async () => {
        const s = api([CHAT, LITE]);
        const leve = () => pedir(s, { preferirLeve: true });
        await leve();
        vi.advanceTimersByTime(10 * 60 * 1000 - 1);
        await leve();
        expect(listagens(s.f)).toBe(1);
        vi.advanceTimersByTime(1);
        await leve();
        expect(listagens(s.f)).toBe(2);
    });
    it('404 fura o cache: a lista é pedida de novo e o substituto é guardado', async () => {
        const s = api([CHAT, LITE, B]);
        await pedir(s, { preferirLeve: true });
        s.ids = [LITE, B];
        s.falhas = { [CHAT]: () => resposta(404, { error: { message: 'nf' } }) };
        const trocas = []; const parar = aoTrocarModeloGemini(t => trocas.push(t));
        await expect(pedir(s)).resolves.toBe(`de ${B}`);
        parar();
        expect(listagens(s.f)).toBe(2);
        expect(trocas).toEqual([{ antigo: CHAT, novo: B, chave: 'k' }]);
    });
    it('lista que falhou não fica guardada', async () => {
        const s = api([CHAT, LITE]);
        const boa = s.f;
        let primeira = true;
        s.f = vi.fn(async (url, init) => {
            if (url.includes('pageSize') && primeira) { primeira = false; return resposta(500, {}); }
            return boa(url, init);
        });
        await expect(pedir(s, { preferirLeve: true })).resolves.toBe(`de ${CHAT}`);
        await expect(pedir(s, { preferirLeve: true })).resolves.toBe(`de ${LITE}`);
    });
});

describe('cancelar durante o rodízio', () => {
    it('cancelado junto com o 429: não chama outro modelo', async () => {
        const c = new AbortController();
        const s = api([CHAT, B], { [CHAT]: () => { c.abort(); return dia(); } });
        await expect(pedir(s, { sinal: c.signal })).rejects.toMatchObject({ cancelado: true });
        expect(modelos(s.f)).toEqual([CHAT]);
    });
    it('cancelado no pedido da alternativa: erro de cancelamento e nada de 3º modelo', async () => {
        const c = new AbortController();
        const s = api([CHAT, B, LITE], { [CHAT]: dia, [B]: () => { c.abort(); throw Object.assign(new Error('a'), { name: 'AbortError' }); } });
        await expect(pedir(s, { sinal: c.signal })).rejects.toMatchObject({ cancelado: true });
        expect(modelos(s.f)).toEqual([CHAT, B]);
    });
    it('já cancelado antes: nenhuma chamada', async () => {
        const c = new AbortController(); c.abort();
        const s = api([CHAT, B]);
        await expect(pedir(s, { sinal: c.signal })).rejects.toMatchObject({ cancelado: true });
        expect(s.f).not.toHaveBeenCalled();
    });
});

describe('tarefa de fundo com o modelo do chat substituído', () => {
    it('BUG? lite sem cota: não gasta o substituto que o chat está usando', async () => {
        const s = api([B, LITE], { [CHAT]: () => resposta(404, { error: { message: 'nf' } }) });
        await expect(pedir(s)).resolves.toBe(`de ${B}`);
        s.falhas = { ...s.falhas, [LITE]: dia };
        s.f.mockClear();
        await pedir(s, { preferirLeve: true }).catch(() => {});
        expect(modelos(s.f)).not.toContain(B);
    });
});
