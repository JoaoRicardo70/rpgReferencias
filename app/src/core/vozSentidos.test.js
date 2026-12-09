import { describe, it, expect } from 'vitest';
import { bloqueiosDeVoz, vozSilenciada, avisoDeVoz } from './vozSentidos';

const ficha = (...ids) => ({ condicoes: ids.map(id => ({ id, stacks: 1 })) });
const LIVRE = { semFala: false, semAudicao: false };

describe('bloqueiosDeVoz', () => {
    it.each([
        ['sem estados', ficha(), LIVRE],
        ['mudo', ficha('mudo'), { semFala: true, semAudicao: false }],
        ['surdo', ficha('surdo'), { semFala: false, semAudicao: true }],
        ['cegosurdo (legado)', ficha('cegosurdo'), { semFala: false, semAudicao: true }],
        ['mudo + surdo', ficha('mudo', 'surdo'), { semFala: true, semAudicao: true }],
        ['cego nao afeta a call', ficha('cego'), LIVRE],
        ['inconsciente sozinho nao afeta a call', ficha('inconsciente'), LIVRE]
    ])('%s', (_n, f, esperado) => {
        expect(bloqueiosDeVoz(f, false)).toEqual(esperado);
    });

    it('o Mestre nunca e calado nem ensurdecido', () => {
        expect(bloqueiosDeVoz(ficha('mudo', 'surdo', 'cegosurdo'), true)).toEqual(LIVRE);
    });

    it.each([[undefined], [null], [{}], [{ condicoes: null }], [{ condicoes: [] }], [{ condicoes: [null] }]])(
        'ficha ausente ou vazia (%o) nao bloqueia nem lanca', (f) => {
            expect(bloqueiosDeVoz(f, false)).toEqual(LIVRE);
        });
});

describe('vozSilenciada', () => {
    it('surdo forcado: so o Mestre continua audivel, mesmo com surdo=true no retorno do hook', () => {
        const voz = { surdo: true, surdoForcado: true };
        expect(vozSilenciada(voz, true)).toBe(false);
        expect(vozSilenciada(voz, false)).toBe(true);
    });
    it('ensurdecer manual (nao forcado) silencia todos, inclusive o Mestre', () => {
        const voz = { surdo: true, surdoForcado: false };
        expect(vozSilenciada(voz, true)).toBe(true);
        expect(vozSilenciada(voz, false)).toBe(true);
    });
    it('sem surdez ninguem e silenciado; voz ausente nao lanca', () => {
        expect(vozSilenciada({ surdo: false }, false)).toBe(false);
        expect(vozSilenciada(null, false)).toBe(false);
        expect(vozSilenciada(undefined, true)).toBe(false);
    });
});

describe('avisoDeVoz', () => {
    it('vazio sem bloqueio forcado (mute/deafen manual nao gera aviso)', () => {
        expect(avisoDeVoz(null)).toEqual([]);
        expect(avisoDeVoz({ mutado: true, surdo: true })).toEqual([]);
    });
    it('uma frase por bloqueio, mudo antes de surdo', () => {
        expect(avisoDeVoz({ mudoForcado: true })).toHaveLength(1);
        expect(avisoDeVoz({ surdoForcado: true })[0]).toContain('só ouve o Mestre');
        const duas = avisoDeVoz({ mudoForcado: true, surdoForcado: true });
        expect(duas).toHaveLength(2);
        expect(duas[0]).toContain('Mudo');
        expect(duas[1]).toContain('Surdo');
    });
});
