import { describe, it, expect, vi, beforeEach } from 'vitest';
import { cotaVoltaEm, marcarSemCota, liberarCota, conferirCota, registrarPedidoIA, usoDeHoje } from './cotaIA';
import { chamarGemini, esquecerSubstitutosDeModelo } from './sextaFeiraIA';
import { transcreverFala } from './ditadoGemini';

const resp = (status, dados) => ({ ok: status < 400, status, json: async () => dados, text: async () => JSON.stringify(dados) });
const ok = () => resp(200, { candidates: [{ content: { parts: [{ text: 'oi' }] } }] });
const cheio = () => resp(429, { error: { message: 'q', details: [{ violations: [{ quotaId: 'RequestsPerDay' }] }] } });
const modelos = resp(200, { models: ['gemini-a-flash', 'gemini-b-flash'].map(n => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) });
const pedir = (fetchImpl, extra = {}) => chamarGemini({ chave: 'SEGREDO', modelo: 'gemini-a-flash', contents: [], fetchImpl, esperaInstavelMs: 0, ...extra });
beforeEach(() => { localStorage.clear(); esquecerSubstitutosDeModelo(); });

describe('pausa', () => {
    it('vale só para a chave que esgotou, vence sozinha e não guarda a chave', () => {
        marcarSemCota('SEGREDO', 5000, 1000);
        expect([cotaVoltaEm('SEGREDO', 2000), cotaVoltaEm('OUTRA', 2000), cotaVoltaEm('SEGREDO', 5000), cotaVoltaEm('', 2000)]).toEqual([5000, 0, 0, 0]);
        expect(JSON.stringify({ ...localStorage })).not.toContain('SEGREDO');
        liberarCota('SEGREDO');
        expect(cotaVoltaEm('SEGREDO', 2000)).toBe(0);
        marcarSemCota('SEGREDO', 1e15, 1000);
        expect(cotaVoltaEm('SEGREDO', 2000)).toBeLessThanOrEqual(1000 + 25 * 3600000);
        expect(cotaVoltaEm('SEGREDO', 1000 - 30 * 24 * 3600000)).toBe(0); // o relógio do aparelho foi corrigido para trás
        marcarSemCota('OUTRA', 9000, 1000);
        expect(cotaVoltaEm('OUTRA', 2000)).toBe(9000);
        expect(cotaVoltaEm('SEGREDO', 2000)).toBeGreaterThan(0); // uma chave não apaga a pausa da outra
        localStorage.setItem('rpgSextaCota', '{lixo');
        expect(cotaVoltaEm('SEGREDO')).toBe(0);
    });
    it('todos os modelos sem cota: marca; um modelo com cota: não marca; tarefa de fundo não trava a conversa', async () => {
        await expect(pedir(vi.fn(async (u) => (u.includes('pageSize') ? modelos : cheio())))).rejects.toMatchObject({ status: 429 });
        expect(cotaVoltaEm('SEGREDO')).toBeGreaterThan(Date.now());
        expect(() => conferirCota('SEGREDO')).toThrow(/Volta/);
        localStorage.clear(); esquecerSubstitutosDeModelo();
        await pedir(vi.fn(async (u) => (u.includes('pageSize') ? modelos : u.includes('-a-') ? cheio() : ok())));
        expect(cotaVoltaEm('SEGREDO')).toBe(0);
        esquecerSubstitutosDeModelo();
        await expect(pedir(vi.fn(async (u) => (u.includes('pageSize') ? modelos : cheio())), { preferirLeve: true })).rejects.toBeTruthy();
        expect(cotaVoltaEm('SEGREDO')).toBe(0);
    });
    it('o microfone não gasta um pedido enquanto a cota não volta', async () => {
        marcarSemCota('SEGREDO', Date.now() + 60000);
        const f = vi.fn(async () => ok());
        await expect(transcreverFala({ chave: 'SEGREDO', modelo: 'x', amostras: new Float32Array(16000), fetchImpl: f })).rejects.toMatchObject({ status: 429 });
        expect(f).not.toHaveBeenCalled();
    });
});
describe('contador', () => {
    it('conta cada pedido, por tipo, e zera no dia seguinte', async () => {
        const f = vi.fn(async (u) => (u.includes('pageSize') ? modelos : u.includes('-a-') ? cheio() : ok()));
        await pedir(f);
        registrarPedidoIA('microfone');
        registrarPedidoIA('coisa estranha');
        expect(usoDeHoje()).toEqual({ total: 4, itens: [{ rotulo: '💬 Conversa', n: 3 }, { rotulo: '🎤 Microfone', n: 1 }] });
        expect(usoDeHoje(Date.now() + 25 * 3600000).total).toBe(0);
    });
});
