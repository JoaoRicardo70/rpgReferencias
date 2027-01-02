import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { chamarGemini, esquecerSubstitutosDeModelo, definirEsperaPadraoInstavel, MAX_TENTATIVAS_INSTAVEL } from './sextaFeiraIA';

const resp = (status, corpo = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => corpo });
const partes = (...parts) => resp(200, { candidates: [{ content: { role: 'model', parts } }] });
const texto = (t) => partes({ text: t });
const IDS = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.5-flash', 'gemini-3.5-flash-lite'];
const modeloDe = (url) => (String(url).match(/models\/([^:?]+):/) || [])[1];
function api(responder) {
    const f = vi.fn(async (url, init) => (String(url).includes('pageSize')
        ? resp(200, { models: IDS.map(id => ({ name: `models/${id}`, supportedGenerationMethods: ['generateContent'] })) }) : responder(modeloDe(url), init)));
    f.pedidos = () => f.mock.calls.filter(c => modeloDe(c[0])).map(c => [modeloDe(c[0]), JSON.parse(c[1].body)]);
    f.modelos = () => [...new Set(f.pedidos().map(p => p[0]))];
    return f;
}
const pensar = (thinkingLevel) => ({ thinkingConfig: { thinkingLevel } });
const chat = { chave: 'K', modelo: IDS[0], systemInstruction: 'S', contents: [], esperaInstavelMs: 0, maxTentativasInstavel: 1, maxModelos: 4, prazoPrimeiroTextoMs: 5000, configuracaoGeracao: pensar('medium'), reservaLeve: () => pensar('low') };

beforeEach(() => { esquecerSubstitutosDeModelo(); definirEsperaPadraoInstavel(0); });
afterEach(() => { definirEsperaPadraoInstavel(); vi.unstubAllGlobals(); });

describe('🛟 reserva leve do chat', () => {
    it('dois modelos lotados: o terceiro é o lite, pensando pouco', async () => {
        const f = api((m) => (/lite/.test(m) ? texto('do lite') : resp(503)));
        expect(await chamarGemini({ ...chat, fetchImpl: f })).toBe('do lite');
        expect(f.modelos()).toHaveLength(3);
        expect(f.modelos()[2]).toBe('gemini-3.5-flash-lite');
        const pedidos = f.pedidos();
        expect(pedidos[0][1].generationConfig).toEqual(pensar('medium'));
        expect(pedidos.at(-1)[1].generationConfig).toEqual(pensar('low'));
    });
    it('sem reservaLeve, a ordem continua a de sempre', async () => {
        const f = api((m) => (/lite/.test(m) ? texto('do lite') : resp(503)));
        await chamarGemini({ ...chat, reservaLeve: undefined, fetchImpl: f });
        expect(f.modelos()).toHaveLength(4);
    });
    it('conexão recusada sem código de erro: tenta mais um modelo, e só mais um', async () => {
        const f = api((m) => { if (m === IDS[0]) throw new TypeError('Failed to fetch'); return texto('outro'); });
        expect(await chamarGemini({ ...chat, fetchImpl: f })).toBe('outro');
        const g = api(() => { throw new TypeError('Failed to fetch'); });
        await expect(chamarGemini({ ...chat, fetchImpl: g })).rejects.toMatchObject({ rede: true });
        expect(g.modelos()).toHaveLength(2);
        // Foi a rede, não o modelo: na pergunta seguinte o do chat é o primeiro de novo.
        const h = api(() => texto('ok'));
        await chamarGemini({ ...chat, fetchImpl: h });
        expect(h.modelos()).toEqual([IDS[0]]);
    });
    it('lotou depois de ela consultar a ficha: insiste no mesmo modelo, sem repetir a consulta', async () => {
        let n = 0;
        const executar = vi.fn(async () => ({ vida: 10 }));
        const f = api(() => { n++; return n === 1 ? partes({ functionCall: { name: 'ferr', args: {} } }) : n <= MAX_TENTATIVAS_INSTAVEL + 1 ? resp(503) : texto('pronto'); });
        const ferramentas = { declaracoes: [{ name: 'ferr', description: 'x', parameters: { type: 'OBJECT', properties: {} } }], executar };
        expect(await chamarGemini({ ...chat, ferramentas, fetchImpl: f })).toBe('pronto');
        expect(executar).toHaveBeenCalledTimes(1);
        expect(f.modelos()).toEqual([IDS[0]]);
    });
});
