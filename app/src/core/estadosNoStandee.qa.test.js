import { describe, it, expect } from 'vitest';
import { estadosDoStandee, descreverEstadosDoStandee, MAX_NO_STANDEE } from './estadosNoStandee';
import { ESTADOS } from './condicoes';

const ficha = (...condicoes) => ({ condicoes });

describe('estadosDoStandee - QA', () => {
    it('todos os estados (inclusive os novos) têm ícone e nome próprios', () => {
        expect(ESTADOS.length).toBe(49);
        ESTADOS.forEach(e => {
            const r = estadosDoStandee(ficha({ id: e.id, stacks: 1 }), 5);
            expect(r.itens).toEqual([{ id: e.id, icone: e.icone, nome: e.nome, stacks: 1 }]);
            expect(r.itens[0].icone).toBeTruthy();
            expect(r.itens[0].icone).not.toBe('❔');
            expect(r.itens[0].nome).toBeTruthy();
            expect(r.itens[0].nome).not.toBe(e.id);
        });
    });
    it('todos os 49 juntos: limite respeitado e resto = 49 - limite', () => {
        const todos = ESTADOS.map(e => ({ id: e.id, stacks: 1 }));
        const r = estadosDoStandee(ficha(...todos));
        expect(r.itens).toHaveLength(MAX_NO_STANDEE);
        expect(r.resto).toBe(49 - MAX_NO_STANDEE);
        const total = estadosDoStandee(ficha(...todos), 100);
        expect(total.itens).toHaveLength(49);
        expect(total.resto).toBe(0);
    });
    it('entradas inválidas na lista são ignoradas sem quebrar', () => {
        const r = estadosDoStandee(ficha(null, undefined, 42, 'queimado', {}, { id: 7, stacks: 2 }, { id: 'queimado', stacks: 'x' }, { id: 'lento', stacks: 2 }));
        expect(r.itens.map(e => e.id)).toEqual(['lento']);
        expect(r.resto).toBe(0);
    });
    it('condicoes que não é array (objeto, string, número, null) dá vazio', () => {
        [{ condicoes: {} }, { condicoes: 'queimado' }, { condicoes: 5 }, { condicoes: null }, 'x', 0, undefined].forEach(f => {
            expect(estadosDoStandee(f)).toEqual({ itens: [], resto: 0 });
        });
    });
    it('stacks negativos, zero e NaN não aparecem', () => {
        expect(estadosDoStandee(ficha({ id: 'queimado', stacks: -3 }, { id: 'lento', stacks: 0 }, { id: 'sangrando', stacks: NaN }))).toEqual({ itens: [], resto: 0 });
    });
    it('max negativo, NaN, undefined-> padrão, string, Infinity', () => {
        const f = ficha({ id: 'queimado', stacks: 1 }, { id: 'lento', stacks: 1 });
        expect(estadosDoStandee(f, -4)).toEqual({ itens: [], resto: 2 });
        expect(estadosDoStandee(f, NaN)).toEqual({ itens: [], resto: 2 });
        expect(estadosDoStandee(f, 'abc')).toEqual({ itens: [], resto: 2 });
        expect(estadosDoStandee(f, undefined).itens).toHaveLength(2);
        expect(estadosDoStandee(f, 1.9).itens).toHaveLength(1);
        expect(estadosDoStandee(f, '1').itens).toHaveLength(1);
        const inf = estadosDoStandee(f, Infinity);
        expect(inf.resto).toBe(0);
        expect(inf.itens).toHaveLength(2);
    });
    it('não muta a ficha de entrada', () => {
        const f = ficha({ id: 'lento', stacks: 1 }, { id: 'queimado', stacks: 4 });
        const copia = JSON.parse(JSON.stringify(f));
        estadosDoStandee(f);
        expect(f).toEqual(copia);
    });
    it('estado novo (paralisado) com stacks aparece com ícone', () => {
        const r = estadosDoStandee(ficha({ id: 'paralisado', stacks: 2 }));
        expect(r.itens[0]).toMatchObject({ id: 'paralisado', icone: '⚡', stacks: 2 });
    });
});

describe('descreverEstadosDoStandee - QA', () => {
    it('só resto, só itens, stacks 1 sem ×', () => {
        expect(descreverEstadosDoStandee({ resto: 3 })).toBe('mais 3');
        expect(descreverEstadosDoStandee({ itens: [{ nome: 'Lento', stacks: 1 }] })).toBe('Lento');
        expect(descreverEstadosDoStandee({ itens: [{ nome: 'Lento', stacks: 2 }] })).toBe('Lento ×2');
        expect(descreverEstadosDoStandee({ itens: [], resto: 0 })).toBe('');
        expect(descreverEstadosDoStandee({ itens: [], resto: -2 })).toBe('');
    });
    it('integra com estadosDoStandee', () => {
        expect(descreverEstadosDoStandee(estadosDoStandee(ficha({ id: 'queimado', stacks: 3 }, { id: 'lento', stacks: 1 })))).toBe('Queimado ×3, Lento');
    });
});
