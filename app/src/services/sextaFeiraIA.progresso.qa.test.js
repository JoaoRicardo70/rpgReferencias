import { describe, it, expect, vi } from 'vitest';
import { chamarGemini, MAX_RODADAS_FERRAMENTAS } from './sextaFeiraIA';

const resp = (body) => ({ ok: true, status: 200, json: async () => body });
const pedido = (...nomes) => resp({ candidates: [{ content: { role: 'model', parts: nomes.map(name => ({ functionCall: { name } })) } }] });
const texto = (t) => resp({ candidates: [{ content: { parts: [{ text: t }] } }] });
const base = { chave: 'K', modelo: 'm', systemInstruction: 's', contents: [{ role: 'user', parts: [{ text: 'oi' }] }] };
const decl = [{ name: 'ferr', description: 'x', parameters: { type: 'OBJECT', properties: {} } }];

describe('chamarGemini - aoProgresso', () => {
    it('rodada a cada ida e ferramenta ANTES de cada execução', async () => {
        const log = [];
        const f = vi.fn().mockResolvedValueOnce(pedido('a', 'b')).mockResolvedValueOnce(texto('fim'));
        await chamarGemini({
            ...base, fetchImpl: f,
            ferramentas: { declaracoes: decl, executar: async (n) => { log.push(`exec:${n}`); return 1; } },
            aoProgresso: (e) => log.push(e.tipo === 'rodada' ? `rodada:${e.rodada}/${e.max}` : `ferr:${e.nome}`),
        });
        expect(log).toEqual([`rodada:0/${MAX_RODADAS_FERRAMENTAS}`, 'ferr:a', 'exec:a', 'ferr:b', 'exec:b', `rodada:1/${MAX_RODADAS_FERRAMENTAS}`]);
    });
    it('callback que lança não derruba a resposta nem as ferramentas', async () => {
        const f = vi.fn().mockResolvedValueOnce(pedido('a')).mockResolvedValueOnce(texto('fim'));
        const executar = vi.fn().mockResolvedValue(1);
        const r = await chamarGemini({ ...base, fetchImpl: f, ferramentas: { declaracoes: decl, executar }, aoProgresso: () => { throw new Error('boom'); } });
        expect(r).toBe('fim');
        expect(executar).toHaveBeenCalledTimes(1);
    });
    it('sem callback ou com valor que não é função', async () => {
        for (const aoProgresso of [null, 'x']) {
            expect(await chamarGemini({ ...base, fetchImpl: vi.fn().mockResolvedValue(texto('oi')), aoProgresso })).toBe('oi');
        }
    });
});
