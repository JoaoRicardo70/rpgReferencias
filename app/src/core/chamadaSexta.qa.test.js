import { describe, it, expect } from 'vitest';
import {
    erroDerrubaChamada, codigoDoErroDeMicrofone, silencioDemais, statusDaChamada, avancarInterrupcao,
    SILENCIO_PARA_DESLIGAR_MS, MAX_FALHAS_SEGUIDAS, ESPERA_RECONEXAO_MS, ESPERA_REABRIR_MS,
    NIVEL_PARA_INTERROMPER, TEMPO_PARA_INTERROMPER_MS,
} from './chamadaSexta';

describe('constantes', () => {
    it('valores combinados', () => {
        expect(SILENCIO_PARA_DESLIGAR_MS).toBe(180000);
        expect(MAX_FALHAS_SEGUIDAS).toBe(3);
        expect(ESPERA_RECONEXAO_MS).toBe(2500);
        expect(ESPERA_REABRIR_MS).toBe(250);
    });
});

describe('erroDerrubaChamada', () => {
    it.each(['not-allowed', 'service-not-allowed', 'audio-capture', 'sem-microfone', 'sem-chave'])('%s derruba', (c) => {
        expect(erroDerrubaChamada(c)).toBe(true);
    });
    it.each(['no-speech', 'network', 'falha', 'aborted', 'transcricao', '', null, undefined])('%s e passageiro', (c) => {
        expect(erroDerrubaChamada(c)).toBe(false);
    });
});

describe('codigoDoErroDeMicrofone', () => {
    it('mapeia nomes de getUserMedia', () => {
        expect(codigoDoErroDeMicrofone('NotAllowedError')).toBe('not-allowed');
        expect(codigoDoErroDeMicrofone('SecurityError')).toBe('not-allowed');
        expect(codigoDoErroDeMicrofone('NotFoundError')).toBe('audio-capture');
        expect(codigoDoErroDeMicrofone('OverconstrainedError')).toBe('audio-capture');
        expect(codigoDoErroDeMicrofone('AbortError')).toBe('falha');
        expect(codigoDoErroDeMicrofone(undefined)).toBe('falha');
    });
});

describe('silencioDemais', () => {
    it('fronteira exata de 3 min', () => {
        expect(silencioDemais(SILENCIO_PARA_DESLIGAR_MS - 1, 0)).toBe(false);
        expect(silencioDemais(SILENCIO_PARA_DESLIGAR_MS, 0)).toBe(true);
    });
    it('limite customizado e ultimaVoz invalida', () => {
        expect(silencioDemais(1000, 0, 500)).toBe(true);
        expect(silencioDemais(1000, NaN)).toBe(false);
        expect(silencioDemais(1000, undefined)).toBe(false);
        expect(silencioDemais(1e12, Infinity)).toBe(false);
    });
});

describe('statusDaChamada', () => {
    it('vazio fora de chamada ou sem estado', () => {
        expect(statusDaChamada(null)).toBe('');
        expect(statusDaChamada(undefined)).toBe('');
        expect(statusDaChamada({ emChamada: false, ouvindo: true })).toBe('');
    });
    it('prioridade: reconectando > transcrevendo > ouvindo > falando > enviando', () => {
        const base = { emChamada: true };
        expect(statusDaChamada({ ...base, reconectando: true, transcrevendo: true, ouvindo: true })).toMatch(/Reconectando/);
        expect(statusDaChamada({ ...base, transcrevendo: true, ouvindo: true })).toMatch(/Entendendo/);
        expect(statusDaChamada({ ...base, ouvindo: true, falando: true })).toMatch(/Pode falar/);
        expect(statusDaChamada({ ...base, ouvindo: true, parcial: 'oi gente' })).toBe('🎤 oi gente');
        expect(statusDaChamada({ ...base, falando: true, enviando: true })).toMatch(/está falando/);
        expect(statusDaChamada({ ...base, enviando: true })).toMatch(/pensando/);
        expect(statusDaChamada(base)).toMatch(/Em chamada/);
    });
});

describe('avancarInterrupcao', () => {
    it('estado nulo e nivel baixo: nao interrompe', () => {
        expect(avancarInterrupcao(null, 0.01, 0)).toEqual({ desde: null, interromper: false });
    });
    it('exige nivel acima do limiar por 350 ms seguidos', () => {
        let e = avancarInterrupcao(null, 0.2, 1000);
        expect(e.desde).toBe(1000);
        e = avancarInterrupcao(e, 0.2, 1000 + TEMPO_PARA_INTERROMPER_MS - 1);
        expect(e.interromper).toBe(false);
        e = avancarInterrupcao(e, 0.2, 1000 + TEMPO_PARA_INTERROMPER_MS);
        expect(e.interromper).toBe(true);
    });
    it('queda abaixo do limiar zera a contagem (hum curto nao corta)', () => {
        let e = avancarInterrupcao(null, 0.2, 0);
        e = avancarInterrupcao(e, 0.01, 200);
        expect(e.desde).toBe(null);
        e = avancarInterrupcao(e, 0.2, 400);
        e = avancarInterrupcao(e, 0.2, 600);
        expect(e.interromper).toBe(false);
    });
    it('nivel exatamente no limiar conta; interromper e permanente', () => {
        let e = avancarInterrupcao(null, NIVEL_PARA_INTERROMPER, 0);
        expect(e.desde).toBe(0);
        e = avancarInterrupcao(e, NIVEL_PARA_INTERROMPER, 400);
        expect(e.interromper).toBe(true);
        e = avancarInterrupcao(e, 0, 500);
        expect(e.interromper).toBe(true);
    });
    it('cfg customizada e nao muta o estado recebido', () => {
        const ini = { desde: null, interromper: false };
        const e = avancarInterrupcao(ini, 0.5, 0, { nivel: 0.4, tempo: 0 });
        expect(e.interromper).toBe(true);
        expect(ini).toEqual({ desde: null, interromper: false });
    });
});
