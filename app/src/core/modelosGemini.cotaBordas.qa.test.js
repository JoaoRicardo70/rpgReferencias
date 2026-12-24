import { describe, it, expect, vi, afterEach } from 'vitest';
import { classificarLimite, fimDoDiaPacifico, esgotadoAte, ordenarAlternativas } from './modelosGemini';

afterEach(() => { vi.restoreAllMocks(); });
const iso = (t) => new Date(fimDoDiaPacifico(Date.parse(t))).toISOString();

describe('fimDoDiaPacifico: fusos e horário de verão', () => {
    it.each([
        ['inverno (PST)', '2026-12-24T12:00:00Z', '2026-12-25T08:00:00.000Z'],
        ['verão (PDT)', '2026-07-15T12:00:00Z', '2026-07-16T07:00:00.000Z'],
        ['1 ms antes da meia-noite', '2026-12-25T07:59:59.999Z', '2026-12-25T08:00:00.000Z'],
        ['exatamente à meia-noite: a próxima', '2026-12-25T08:00:00.000Z', '2026-12-26T08:00:00.000Z'],
        ['virada do ano', '2027-01-01T03:00:00Z', '2027-01-01T08:00:00.000Z'],
        ['véspera do início do horário de verão', '2026-03-07T20:00:00Z', '2026-03-08T08:00:00.000Z'],
        ['dia da mudança, depois das 2h (março)', '2026-03-08T17:00:00Z', '2026-03-09T07:00:00.000Z'],
        ['dia da mudança, depois das 2h (novembro)', '2026-11-01T18:00:00Z', '2026-11-02T08:00:00.000Z'],
    ])('%s', (_n, agora, fim) => { expect(iso(agora)).toBe(fim); });

    it('BUG? 8/mar antes das 2h (dia de 23 h): meia-noite seguinte', () => {
        expect(iso('2026-03-08T09:00:00Z')).toBe('2026-03-09T07:00:00.000Z'); // 01:00 PST
    });
    it('BUG? 1/nov antes das 2h (dia de 25 h): meia-noite seguinte', () => {
        expect(iso('2026-11-01T07:30:00Z')).toBe('2026-11-02T08:00:00.000Z'); // 00:30 PDT
    });
    it('sem suporte a fuso: 6 horas', () => {
        vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => { throw new RangeError('sem fuso'); });
        expect(fimDoDiaPacifico(1000)).toBe(1000 + 6 * 3600 * 1000);
    });
});

describe('classificarLimite com detalhes malformados', () => {
    it.each([
        ['texto', 'x'], ['número', 5], ['objeto', { violations: [] }], ['itens nulos', [null, undefined, 3, 'a']],
        ['violations não é lista', [{ violations: 'PerDay' }]], ['violations com nulos', [{ violations: [null, 1, {}] }]],
        ['retryDelay objeto', [{ retryDelay: { seconds: 38 } }]], ['retryDelay sem unidade', [{ retryDelay: '38' }]],
    ])('%s: não quebra', (_n, det) => {
        expect(classificarLimite(null, det)).toEqual({ porDia: false, esperaMs: 0 });
    });
    it('retryDelay ilegível ("..s") ainda dá um prazo válido', () => {
        const ate = esgotadoAte(classificarLimite('', [{ retryDelay: '..s' }]), 1000);
        expect(ate).toBe(61000);
    });
    it('vários RetryInfo: vale o maior; dia pelo quotaMetric ou pelo texto', () => {
        expect(classificarLimite('', [{ retryDelay: '3s' }, { retryDelay: '40s' }]).esperaMs).toBe(40000);
        expect(classificarLimite('', [{ violations: [{ quotaMetric: 'requests_per_day' }] }]).porDia).toBe(true);
        expect(classificarLimite('Limit per day reached').porDia).toBe(true);
    });
    it('esgotadoAte sem limite: 1 minuto', () => {
        expect(esgotadoAte(null, 0)).toBe(60000);
        expect(esgotadoAte(undefined, 0)).toBe(60000);
    });
    it('ordenarAlternativas: entrada inválida ou repetida', () => {
        expect(ordenarAlternativas(null)).toEqual([]);
        expect(ordenarAlternativas(['gemini-a', 'gemini-a', '', 'gemini-b'], 'gemini-b')).toEqual(['gemini-a']);
    });
});
