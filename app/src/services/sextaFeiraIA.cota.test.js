import { describe, it, expect, vi, beforeEach } from 'vitest';
import { chamarGemini, esquecerSubstitutosDeModelo, aoTrocarModeloGemini } from './sextaFeiraIA';

const resposta = (status, corpo) => ({ ok: status < 400, status, json: async () => corpo });
const ok = (t = 'ok') => resposta(200, { candidates: [{ content: { parts: [{ text: t }] }, finishReason: 'STOP' }] });
const lista = (...ids) => resposta(200, { models: ids.map(id => ({ name: `models/${id}`, supportedGenerationMethods: ['generateContent'] })) });
const cotaDoDia = () => resposta(429, { error: { message: 'Quota exceeded', details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } });
const modelos = (f) => f.mock.calls.map(c => String(c[0])).filter(u => !u.includes('pageSize')).map(u => u.match(/models\/([^:]+):/)[1]);
// semCota: modelos que respondem 429 (cota do dia). Os outros da lista respondem ok.
const api = (vivos, semCota) => vi.fn(async (url) => {
    if (url.includes('?pageSize=')) return lista(...vivos);
    const m = url.match(/models\/([^:]+):/)[1];
    return semCota.includes(m) ? cotaDoDia() : ok(`de ${m}`);
});
const pedir = (f, extra = {}) => chamarGemini({ chave: 'k', modelo: 'gemini-3.8-flash', systemInstruction: '', contents: [], fetchImpl: f, esperaInstavelMs: 0, ...extra });

beforeEach(() => esquecerSubstitutosDeModelo());

describe('⏳ cota esgotada: a pergunta vai para outro modelo da chave', () => {
    it('429 no modelo do chat → responde pelo próximo modelo com cota', async () => {
        const f = api(['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'], ['gemini-3.8-flash']);
        await expect(pedir(f)).resolves.toBe('de gemini-3.5-flash');
        expect(modelos(f)).toEqual(['gemini-3.8-flash', 'gemini-3.5-flash']);
    });
    it('a próxima pergunta já vai direto ao modelo com cota (o esgotado fica de lado o dia todo)', async () => {
        const f = api(['gemini-3.8-flash', 'gemini-3.5-flash'], ['gemini-3.8-flash']);
        await pedir(f);
        f.mockClear();
        await expect(pedir(f)).resolves.toBe('de gemini-3.5-flash');
        expect(modelos(f)).toEqual(['gemini-3.5-flash']);
    });
    it('não grava nada na config (nenhuma troca avisada)', async () => {
        const trocas = []; const parar = aoTrocarModeloGemini(t => trocas.push(t));
        await pedir(api(['gemini-3.8-flash', 'gemini-3.5-flash'], ['gemini-3.8-flash']));
        expect(trocas).toEqual([]);
        parar();
    });
    it('todos sem cota: erro 429 que diz quando volta e sugere a chave própria', async () => {
        const f = api(['gemini-3.8-flash', 'gemini-3.5-flash'], ['gemini-3.8-flash', 'gemini-3.5-flash']);
        const erro = await pedir(f).catch(e => e);
        expect(erro.status).toBe(429);
        expect(erro.message).toMatch(/acabou nos modelos/);
        expect(erro.message).toMatch(/Sua chave/);
        expect(erro.cotaVoltaEm).toBeGreaterThan(Date.now());
        expect(modelos(f)).toEqual(['gemini-3.8-flash', 'gemini-3.5-flash']);
    });
    it('no máximo 4 modelos por pergunta', async () => {
        const ids = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.4-flash', 'gemini-3.3-flash', 'gemini-3.2-flash', 'gemini-3.1-flash'];
        const f = api(ids, ids);
        await expect(pedir(f)).rejects.toMatchObject({ status: 429 });
        expect(modelos(f)).toHaveLength(4);
    });
    it('semTrocarModelo: o 429 volta direto', async () => {
        const f = api(['gemini-3.8-flash', 'gemini-3.5-flash'], ['gemini-3.8-flash']);
        await expect(pedir(f, { semTrocarModelo: true })).rejects.toMatchObject({ status: 429 });
        expect(modelos(f)).toEqual(['gemini-3.8-flash']);
    });
    it('a cota é por chave: outra chave não herda o esgotado', async () => {
        const f = api(['gemini-3.8-flash', 'gemini-3.5-flash'], ['gemini-3.8-flash']);
        await pedir(f);
        const g = api(['gemini-3.8-flash'], []);
        await expect(pedir(g, { chave: 'outra' })).resolves.toBe('de gemini-3.8-flash');
    });
});

describe('🎙️ tarefa de fundo (preferirLeve)', () => {
    it('começa pelo lite da chave', async () => {
        const f = api(['gemini-3.8-flash', 'gemini-3.5-flash-lite'], []);
        await expect(pedir(f, { preferirLeve: true })).resolves.toBe('de gemini-3.5-flash-lite');
        expect(modelos(f)).toEqual(['gemini-3.5-flash-lite']);
    });
    it('sem lite na chave: usa o modelo pedido', async () => {
        const f = api(['gemini-3.8-flash'], []);
        await expect(pedir(f, { preferirLeve: true })).resolves.toBe('de gemini-3.8-flash');
    });
    it('lite sem cota: cai para outro modelo, mas NUNCA no modelo do chat', async () => {
        const f = api(['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'], ['gemini-3.5-flash-lite']);
        await expect(pedir(f, { preferirLeve: true })).resolves.toBe('de gemini-3.5-flash');
        expect(modelos(f)).not.toContain('gemini-3.8-flash');
    });
    it('trechos seguidos com o lite sem cota: nenhum deles usa o modelo do chat', async () => {
        const f = api(['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'], ['gemini-3.5-flash-lite']);
        for (let i = 0; i < 3; i++) await expect(pedir(f, { preferirLeve: true })).resolves.toBe('de gemini-3.5-flash');
        expect(modelos(f)).not.toContain('gemini-3.8-flash');
        expect(modelos(f).filter(m => m === 'gemini-3.5-flash-lite')).toHaveLength(1);
    });
    it('todos os outros sem cota: a tarefa de fundo para sem tocar no modelo do chat, em todos os trechos', async () => {
        const f = api(['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'], ['gemini-3.5-flash', 'gemini-3.5-flash-lite']);
        for (let i = 0; i < 3; i++) await expect(pedir(f, { preferirLeve: true })).rejects.toMatchObject({ status: 429 });
        expect(modelos(f)).not.toContain('gemini-3.8-flash');
    });
    it('só o lite e o modelo do chat: lite sem cota → a tarefa de fundo para (a cota do chat fica para a Sexta)', async () => {
        const f = api(['gemini-3.8-flash', 'gemini-3.5-flash-lite'], ['gemini-3.5-flash-lite']);
        await expect(pedir(f, { preferirLeve: true })).rejects.toMatchObject({ status: 429 });
        expect(modelos(f)).toEqual(['gemini-3.5-flash-lite']);
    });
    it('lite que não existe (404) não grava troca nenhuma na config', async () => {
        const f = vi.fn(async (url) => {
            if (url.includes('?pageSize=')) return lista('gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite');
            if (url.includes('/gemini-3.5-flash-lite:')) return resposta(404, { error: { message: 'not found' } });
            return ok('flash');
        });
        const trocas = []; const parar = aoTrocarModeloGemini(t => trocas.push(t));
        await expect(pedir(f, { preferirLeve: true })).resolves.toBe('flash');
        expect(trocas).toEqual([]);
        parar();
    });
});

describe('🛡️ troca por cota só quando é seguro', () => {
    const sse = (...eventos) => {
        const texto = eventos.map(e => `data: ${JSON.stringify(e)}\n\n`).join('');
        return { ok: true, status: 200, body: null, text: async () => texto };
    };
    it('429 depois de a Sexta já ter usado uma ferramenta: NÃO refaz em outro modelo (a ação não se repete)', async () => {
        let rodada = 0;
        const f = vi.fn(async (url) => {
            if (url.includes('?pageSize=')) return lista('gemini-3.8-flash', 'gemini-3.5-flash');
            rodada += 1;
            if (rodada === 1) return resposta(200, { candidates: [{ content: { parts: [{ functionCall: { name: 'abrir', args: {} } }] } }] });
            return cotaDoDia();
        });
        const executar = vi.fn(async () => ({ ok: true }));
        await expect(pedir(f, { ferramentas: { declaracoes: [{ name: 'abrir' }], executar } })).rejects.toMatchObject({ status: 429 });
        expect(executar).toHaveBeenCalledTimes(1);
        expect(modelos(f).filter(m => m === 'gemini-3.5-flash')).toHaveLength(0);
    });
    it('429 no meio do texto (streaming): não recomeça em outro modelo', async () => {
        const f = vi.fn(async (url) => {
            if (url.includes('?pageSize=')) return lista('gemini-3.8-flash', 'gemini-3.5-flash');
            return sse({ candidates: [{ content: { parts: [{ text: 'Olá, ' }] } }] }, { error: { code: 429, message: 'Quota exceeded' } });
        });
        const aoReceberTexto = vi.fn();
        await expect(pedir(f, { aoReceberTexto })).rejects.toMatchObject({ status: 429 });
        expect(modelos(f)).toEqual(['gemini-3.8-flash']);
    });
    it('429 do DIA no streaming é reconhecido (o modelo fica de lado até a meia-noite do Pacífico)', async () => {
        const f = vi.fn(async (url) => {
            if (url.includes('?pageSize=')) return lista('gemini-3.8-flash');
            return sse({ error: { code: 429, message: 'Quota exceeded', details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } });
        });
        const erro = await pedir(f, { aoReceberTexto: vi.fn() }).catch(e => e);
        expect(erro.status).toBe(429);
        expect(erro.cotaVoltaEm - Date.now()).toBeGreaterThan(5 * 60 * 1000);
        expect(erro.message).toMatch(/Volta às/);
    });
    it('429 no pedido e 404 numa alternativa: responde pela seguinte e NÃO grava troca na config', async () => {
        const f = vi.fn(async (url) => {
            if (url.includes('?pageSize=')) return lista('gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.4-flash');
            if (url.includes('/gemini-3.8-flash:')) return cotaDoDia();
            if (url.includes('/gemini-3.5-flash:')) return resposta(404, { error: { message: 'not found' } });
            return ok('de 3.4');
        });
        const trocas = []; const parar = aoTrocarModeloGemini(t => trocas.push(t));
        await expect(pedir(f)).resolves.toBe('de 3.4');
        expect(trocas).toEqual([]);
        parar();
    });
});
