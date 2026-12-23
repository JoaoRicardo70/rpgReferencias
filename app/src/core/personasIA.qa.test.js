import { describe, it, expect, vi, afterEach } from 'vitest';
import {
    PERSONAS, IDS_PERSONAS, CHAVE_PERSONA_LOCAL, personaAtiva, normalizarPersona, dadosDaPersona,
    lerPersonaEscolhida, gravarPersonaEscolhida, vozesDaPersona,
} from './personasIA.js';

afterEach(() => vi.unstubAllGlobals());

describe('personas - bordas', () => {
    it('só existem as duas personas', () => {
        expect(IDS_PERSONAS).toEqual(['sexta', 'bb']);
        expect(CHAVE_PERSONA_LOCAL).toBe('rpgPersonaIA');
    });
    it('normaliza valores estranhos (inclusive chaves herdadas de Object) para a Sexta', () => {
        for (const v of [null, '', 'BB', ' bb', 'toString', '__proto__', 'constructor', 0, {}, ['bb']]) {
            expect(normalizarPersona(v)).toBe('sexta');
        }
        expect(dadosDaPersona('toString')).toBe(PERSONAS.sexta);
    });
    it('personaAtiva sem argumentos ou sem escolha é a Sexta', () => {
        expect(personaAtiva()).toBe('sexta');
        expect(personaAtiva({ isMestre: true })).toBe('sexta');
    });
    it('armazenamento ausente ou que lança não quebra', () => {
        expect(lerPersonaEscolhida(null)).toBe('sexta');
        expect(gravarPersonaEscolhida('bb', null)).toBe('bb');
        expect(gravarPersonaEscolhida('bb', { setItem: () => { throw new Error('cota'); } })).toBe('bb');
    });
    it('sem localStorage global usa o padrão', () => {
        vi.stubGlobal('localStorage', undefined);
        expect(lerPersonaEscolhida()).toBe('sexta');
        expect(gravarPersonaEscolhida('bb')).toBe('bb');
    });
    it('grava o valor normalizado', () => {
        const setItem = vi.fn();
        expect(gravarPersonaEscolhida('lixo', { setItem })).toBe('sexta');
        expect(setItem).toHaveBeenCalledWith('rpgPersonaIA', 'sexta');
    });
    it('vozes: sem opções, e reserva só na voz que colide', () => {
        expect(vozesDaPersona('sexta')).toEqual({ azure: '', neural: '' });
        expect(vozesDaPersona('bb')).toEqual({ azure: 'pt-BR-BrendaNeural', neural: 'Zephyr' });
        expect(vozesDaPersona('bb', { vozAzure: 'pt-BR-BrendaNeural', vozNeural: 'Kore' }))
            .toEqual({ azure: 'pt-BR-ThalitaMultilingualNeural', neural: 'Zephyr' });
        expect(vozesDaPersona('bb', { vozAzure: 'x', vozNeural: 'Zephyr' }))
            .toEqual({ azure: 'pt-BR-BrendaNeural', neural: 'Aoede' });
        expect(vozesDaPersona('nada', { vozAzure: 'a', vozNeural: 'n' })).toEqual({ azure: 'a', neural: 'n' });
    });
});
