import { describe, it, expect, vi } from 'vitest';
import { chamarGemini, separarImagens, partesDasRespostas, CHAVE_IMAGENS_FERRAMENTA } from './sextaFeiraIA';

const resp = (status, body, ok = status >= 200 && status < 300) => ({ ok, status, json: async () => body });
const base = { chave: 'K', modelo: 'gemini-x', systemInstruction: 'SYS', contents: [{ role: 'user', parts: [{ text: 'oi' }] }], aoReceberTexto: null };
const decl = [{ name: 'olhar_a_tela', description: 'x', parameters: { type: 'OBJECT', properties: {} } }];
const pedido = (partes) => resp(200, { candidates: [{ content: { role: 'model', parts: partes } }] });
const texto = (t) => resp(200, { candidates: [{ content: { parts: [{ text: t }] } }] });
const corpo = (f, i) => JSON.parse(f.mock.calls[i][1].body);
const IMG = { mimeType: 'image/jpeg', data: 'QUJD' };
const chamada = [{ functionCall: { id: 'c1', name: 'olhar_a_tela', args: {} } }];

describe('separarImagens', () => {
    it('tira __imagens e devolve o resto', () => {
        const r = separarImagens({ ok: true, aba: 'x', [CHAVE_IMAGENS_FERRAMENTA]: [IMG] });
        expect(r.resto).toEqual({ ok: true, aba: 'x' });
        expect(r.imagens).toEqual([IMG]);
    });
    it('resultado sem imagens passa direto (inclusive não-objeto)', () => {
        expect(separarImagens({ a: 1 })).toEqual({ resto: { a: 1 }, imagens: [] });
        expect(separarImagens('x')).toEqual({ resto: 'x', imagens: [] });
        expect(separarImagens(null)).toEqual({ resto: null, imagens: [] });
        expect(separarImagens({ __imagens: 'x' })).toEqual({ resto: { __imagens: 'x' }, imagens: [] });
    });
    it('filtra imagens inválidas e limita a 3', () => {
        const r = separarImagens({ __imagens: [IMG, null, { mimeType: 'image/png' }, { data: 'x' }, { ...IMG }, { ...IMG }, { ...IMG }] });
        expect(r.imagens).toHaveLength(3);
        expect(r.imagens.every(i => i.data && i.mimeType)).toBe(true);
    });
    it('não muta o resultado original', () => {
        const o = { a: 1, __imagens: [IMG] };
        separarImagens(o);
        expect(o.__imagens).toEqual([IMG]);
    });
});

describe('partesDasRespostas', () => {
    const fr = { name: 'f', response: { resultado: { ok: 1 } } };
    const respostas = [{ fr, imagens: [IMG] }, { fr: { name: 'g', response: { resultado: 2 } }, imagens: [] }];
    it("'dentro': functionResponse.parts com inlineData", () => {
        const p = partesDasRespostas(respostas, 'dentro');
        expect(p).toHaveLength(2);
        expect(p[0].functionResponse.parts).toEqual([{ inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } }]);
        expect(p[1].functionResponse.parts).toBeUndefined();
    });
    it("'solta': functionResponse sem parts e imagens depois de todas as respostas", () => {
        const p = partesDasRespostas(respostas, 'solta');
        expect(p).toHaveLength(3);
        expect(p[0].functionResponse.parts).toBeUndefined();
        expect(p[2]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } });
    });
    it("'sem': aviso no resultado e nenhuma imagem", () => {
        const p = partesDasRespostas(respostas, 'sem');
        expect(p).toHaveLength(2);
        expect(p[0].functionResponse.response.resultado.ok).toBe(1);
        expect(p[0].functionResponse.response.resultado.aviso).toMatch(/não conseguiu ver/);
        expect(JSON.stringify(p)).not.toContain('inlineData');
        expect(p[1].functionResponse.response).toEqual({ resultado: 2 });
    });
    it("'sem' com resultado primitivo/null embrulha", () => {
        const p = partesDasRespostas([{ fr: { name: 'f', response: { resultado: null } }, imagens: [IMG] }], 'sem');
        expect(p[0].functionResponse.response.resultado).toMatchObject({ resultado: null });
        expect(p[0].functionResponse.response.resultado.aviso).toBeTruthy();
    });
    it('não muta o fr original; entradas vazias não quebram', () => {
        partesDasRespostas(respostas, 'dentro');
        expect(fr.parts).toBeUndefined();
        expect(partesDasRespostas(null)).toEqual([]);
    });
});

describe('chamarGemini com fotos da ferramenta', () => {
    const executar = vi.fn(async () => ({ ok: true, [CHAVE_IMAGENS_FERRAMENTA]: [IMG] }));
    it('foto vai dentro do functionResponse.parts e nunca como __imagens no JSON', async () => {
        const f = vi.fn().mockResolvedValueOnce(pedido(chamada)).mockResolvedValueOnce(texto('vi'));
        const r = await chamarGemini({ ...base, ferramentas: { declaracoes: decl, executar }, fetchImpl: f });
        expect(r).toBe('vi');
        expect(f).toHaveBeenCalledTimes(2);
        const fr = corpo(f, 1).contents[2].parts[0].functionResponse;
        expect(fr.response).toEqual({ resultado: { ok: true } });
        expect(fr.parts).toEqual([{ inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } }]);
        expect(JSON.stringify(corpo(f, 1))).not.toContain('__imagens');
    });
    it('400: refaz com partes soltas no mesmo turno', async () => {
        const f = vi.fn().mockResolvedValueOnce(pedido(chamada))
            .mockResolvedValueOnce(resp(400, { error: { message: 'bad' } }))
            .mockResolvedValueOnce(texto('vi mesmo assim'));
        const r = await chamarGemini({ ...base, ferramentas: { declaracoes: decl, executar }, fetchImpl: f });
        expect(r).toBe('vi mesmo assim');
        expect(f).toHaveBeenCalledTimes(3);
        const turno = corpo(f, 2).contents[2];
        expect(turno.parts[0].functionResponse.parts).toBeUndefined();
        expect(turno.parts[1]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } });
        expect(corpo(f, 2).contents).toHaveLength(3);
    });
    it('400 duas vezes: tira as imagens e avisa', async () => {
        const f = vi.fn().mockResolvedValueOnce(pedido(chamada))
            .mockResolvedValueOnce(resp(400, {}))
            .mockResolvedValueOnce(resp(400, {}))
            .mockResolvedValueOnce(texto('não deu'));
        const r = await chamarGemini({ ...base, ferramentas: { declaracoes: decl, executar }, fetchImpl: f });
        expect(r).toBe('não deu');
        expect(f).toHaveBeenCalledTimes(4);
        const b = corpo(f, 3);
        expect(JSON.stringify(b)).not.toContain('inlineData');
        expect(b.contents[2].parts[0].functionResponse.response.resultado.aviso).toBeTruthy();
    });
    it('400 três vezes: lança erro com .status 400', async () => {
        const f = vi.fn().mockResolvedValueOnce(pedido(chamada)).mockResolvedValue(resp(400, { error: { message: 'x' } }));
        const p = chamarGemini({ ...base, ferramentas: { declaracoes: decl, executar }, fetchImpl: f });
        await expect(p).rejects.toMatchObject({ status: 400 });
        expect(f).toHaveBeenCalledTimes(4);
    });
    it('400 sem nenhuma foto no histórico não tenta de novo', async () => {
        const f = vi.fn().mockResolvedValue(resp(400, {}));
        await expect(chamarGemini({ ...base, ferramentas: { declaracoes: decl, executar }, fetchImpl: f })).rejects.toMatchObject({ status: 400 });
        expect(f).toHaveBeenCalledTimes(1);
    });
    it('outros erros (500) carregam o status e não refazem sem as fotos (só a mesma rodada, como instável)', async () => {
        const f = vi.fn().mockResolvedValueOnce(pedido(chamada)).mockResolvedValue(resp(500, {}));
        let vezes = 0;
        const executarUmaVez = async (...args) => { vezes++; return executar(...args); };
        await expect(chamarGemini({ ...base, ferramentas: { declaracoes: decl, executar: executarUmaVez }, fetchImpl: f, esperaInstavelMs: 0 })).rejects.toMatchObject({ status: 500 });
        // 1 pedido + a rodada que falhou (1 + 3 novas tentativas); as fotos continuam dentro da resposta. A ferramenta já
        // rodou, então não troca de modelo (refaria a ferramenta).
        expect(f).toHaveBeenCalledTimes(5);
        expect(vezes).toBe(1);
    });
    it('ferramenta sem fotos continua igual (sem parts)', async () => {
        const f = vi.fn().mockResolvedValueOnce(pedido(chamada)).mockResolvedValueOnce(texto('ok'));
        await chamarGemini({ ...base, ferramentas: { declaracoes: decl, executar: async () => ({ erro: 'sem tela' }) }, fetchImpl: f });
        const fr = corpo(f, 1).contents[2].parts[0].functionResponse;
        expect(fr).toEqual({ id: 'c1', name: 'olhar_a_tela', response: { resultado: { erro: 'sem tela' } } });
    });
    it('rodadas seguintes mantêm o modo escolhido (soltas) após o 400', async () => {
        const f = vi.fn().mockResolvedValueOnce(pedido(chamada))
            .mockResolvedValueOnce(resp(400, {}))
            .mockResolvedValueOnce(pedido([{ functionCall: { id: 'c2', name: 'olhar_a_tela', args: {} } }]))
            .mockResolvedValueOnce(texto('fim'));
        await chamarGemini({ ...base, ferramentas: { declaracoes: decl, executar }, fetchImpl: f });
        const ult = corpo(f, 3).contents;
        const turnos = ult.filter(c => c.role === 'user').slice(1);
        turnos.forEach(t => expect(t.parts[0].functionResponse.parts).toBeUndefined());
    });
});
