import { describe, it, expect } from 'vitest';
import { classificarLimite, fimDoDiaPacifico, esgotadoAte, ordenarAlternativas } from './modelosGemini';
import { MODELO_GEMINI_PADRAO as PADRAO } from './sextaFeira';

describe('⏳ classificarLimite (erro 429 do Google)', () => {
    it('cota do DIA pelos detalhes (QuotaFailure) e espera pelo RetryInfo', () => {
        const r = classificarLimite('Quota exceeded', [
            { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] },
            { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '38s' },
        ]);
        expect(r).toEqual({ porDia: true, esperaMs: 38000 });
    });
    it('cota por MINUTO: não é do dia; a espera vem do texto "retry in"', () => {
        const r = classificarLimite('Quota exceeded for quota metric PerMinute. Please retry in 12.5s.', [{ violations: [{ quotaId: 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier' }] }]);
        expect(r).toEqual({ porDia: false, esperaMs: 12500 });
    });
    it('sem detalhes: nada de dia, sem espera', () => {
        expect(classificarLimite('', null)).toEqual({ porDia: false, esperaMs: 0 });
    });
});

describe('⏳ quando a cota volta', () => {
    it('cota do dia volta à meia-noite do Pacífico (08:00 UTC no inverno)', () => {
        const agora = Date.UTC(2026, 11, 24, 9, 0, 0); // 01:00 em Los Angeles
        expect(new Date(fimDoDiaPacifico(agora)).toISOString()).toBe('2026-12-25T08:00:00.000Z');
    });
    it('por minuto: o tempo pedido, entre 20 s e 5 min; sem aviso, 1 min', () => {
        const agora = 1_000_000;
        expect(esgotadoAte({ porDia: false, esperaMs: 5000 }, agora)).toBe(agora + 20000);
        expect(esgotadoAte({ porDia: false, esperaMs: 0 }, agora)).toBe(agora + 60000);
        expect(esgotadoAte({ porDia: false, esperaMs: 3_600_000 }, agora)).toBe(agora + 300000);
    });
});

describe('🔁 ordenarAlternativas', () => {
    const ids = [PADRAO, 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-pro', 'gemini-3.9-flash-preview'];
    it('sem o atual, flash estável primeiro e pro por último', () => {
        const ordem = ordenarAlternativas(ids, PADRAO);
        expect(ordem).not.toContain(PADRAO);
        expect(ordem[0]).toBe('gemini-3.5-flash');
        expect(ordem[ordem.length - 1]).toBe('gemini-3.8-pro');
        expect(new Set(ordem).size).toBe(ids.length - 1);
    });
    it('leve: o lite vem primeiro', () => {
        expect(ordenarAlternativas(ids, '', { leve: true })[0]).toBe('gemini-3.5-flash-lite');
    });
});
