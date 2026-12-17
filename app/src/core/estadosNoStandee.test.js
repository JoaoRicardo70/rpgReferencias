import { describe, it, expect } from 'vitest';
import { estadosDoStandee, descreverEstadosDoStandee, MAX_NO_STANDEE } from './estadosNoStandee';

const ficha = (...condicoes) => ({ condicoes });

describe('estadosDoStandee', () => {
    it('sem ficha ou sem estados: vazio', () => {
        expect(estadosDoStandee(null)).toEqual({ itens: [], resto: 0 });
        expect(estadosDoStandee({})).toEqual({ itens: [], resto: 0 });
        expect(estadosDoStandee(ficha({ id: 'inventado', stacks: 2 }, { id: 'queimado', stacks: 0 }))).toEqual({ itens: [], resto: 0 });
    });
    it('ícone, nome e stacks de cada estado', () => {
        const r = estadosDoStandee(ficha({ id: 'queimado', stacks: 3 }));
        expect(r.itens).toEqual([{ id: 'queimado', icone: '🔥', nome: 'Queimado', stacks: 3 }]);
        expect(r.resto).toBe(0);
    });
    it('negativos antes das situações; mais stacks primeiro; empate na ordem da ficha', () => {
        const r = estadosDoStandee(ficha({ id: 'escondido', stacks: 6 }, { id: 'lento', stacks: 1 }, { id: 'sangrando', stacks: 4 }, { id: 'queimado', stacks: 1 }));
        expect(r.itens.map(e => e.id)).toEqual(['sangrando', 'lento', 'queimado', 'escondido']);
    });
    it('passa do limite: os que sobram viram resto', () => {
        const muitos = ['sangrando', 'queimado', 'exausto', 'envenenado', 'criogenia', 'lento', 'vulneravel'].map(id => ({ id, stacks: 1 }));
        const r = estadosDoStandee(ficha(...muitos));
        expect(r.itens).toHaveLength(MAX_NO_STANDEE);
        expect(r.resto).toBe(muitos.length - MAX_NO_STANDEE);
        expect(estadosDoStandee(ficha(...muitos), 2)).toMatchObject({ resto: muitos.length - 2 });
        expect(estadosDoStandee(ficha(...muitos), 0).itens).toEqual([]);
    });
    it('stacks limitados a 6 e repetidos juntados (regra da ficha)', () => {
        const r = estadosDoStandee(ficha({ id: 'queimado', stacks: 99 }, { id: 'queimado', stacks: 2 }));
        expect(r.itens).toEqual([{ id: 'queimado', icone: '🔥', nome: 'Queimado', stacks: 6 }]);
    });
});

describe('descreverEstadosDoStandee', () => {
    it('descreve com stacks e o resto', () => {
        expect(descreverEstadosDoStandee({ itens: [{ nome: 'Queimado', stacks: 3 }, { nome: 'Lento', stacks: 1 }], resto: 2 })).toBe('Queimado ×3, Lento, mais 2');
        expect(descreverEstadosDoStandee()).toBe('');
    });
});
