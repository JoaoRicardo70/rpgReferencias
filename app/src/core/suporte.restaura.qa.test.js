import { describe, it, expect } from 'vitest';
import {
    normalizarSuporte, normalizarRestauraSuporte, rolarRestauraSuporte, ehConsumivel, quantidadeDoConsumivel, suporteDoItem, fontesDeSuporte,
    LIMITES_SUPORTE,
} from './suporte.js';

const TODAS = ['mana', 'aura', 'chakra', 'corpo'];

describe('normalizarRestauraSuporte', () => {
    it('dados + fixo + perc + energias validas', () => {
        expect(normalizarRestauraSuporte({ dadosQtd: 1, dadosFaces: 12, fixo: 4, perc: 10, energias: ['aura'] }))
            .toEqual({ dadosQtd: 1, dadosFaces: 12, fixo: 4, perc: 10, energias: ['aura'] });
    });
    it('so fixo, so perc ou so dados ja bastam', () => {
        expect(normalizarRestauraSuporte({ fixo: 5, energias: ['mana'] })).not.toBeNull();
        expect(normalizarRestauraSuporte({ perc: 5, energias: ['mana'] })).not.toBeNull();
        expect(normalizarRestauraSuporte({ dadosQtd: 2, energias: ['mana'] })).not.toBeNull();
    });
    it('energias na ordem canonica, sem repetidas, sem desconhecidas', () => {
        const r = normalizarRestauraSuporte({ fixo: 1, energias: ['corpo', 'mana', 'mana', 'xyz', '__proto__', 5, null] });
        expect(r.energias).toEqual(['mana', 'corpo']);
    });
    it('sem energia valida ou sem valor: null', () => {
        expect(normalizarRestauraSuporte({ fixo: 5, energias: [] })).toBeNull();
        expect(normalizarRestauraSuporte({ fixo: 5 })).toBeNull();
        expect(normalizarRestauraSuporte({ fixo: 5, energias: 'mana' })).toBeNull();
        expect(normalizarRestauraSuporte({ fixo: 5, energias: ['vida', 'pv'] })).toBeNull();
        expect(normalizarRestauraSuporte({ fixo: 0, perc: 0, dadosQtd: 0, energias: TODAS })).toBeNull();
    });
    it('entradas hostis: null/array/string/numero', () => {
        [null, undefined, 'x', 5, true].forEach(v => expect(normalizarRestauraSuporte(v)).toBeNull());
        expect(normalizarRestauraSuporte([])).toBeNull();
    });
    it('negativos, NaN e Infinity viram 0; perc limitado a 100; dados limitados', () => {
        expect(normalizarRestauraSuporte({ fixo: -5, perc: -1, dadosQtd: -2, energias: ['mana'] })).toBeNull();
        expect(normalizarRestauraSuporte({ fixo: NaN, perc: 'abc', energias: ['mana'] })).toBeNull();
        expect(normalizarRestauraSuporte({ perc: 999, energias: ['mana'] }).perc).toBe(100);
        const r = normalizarRestauraSuporte({ dadosQtd: 5000, dadosFaces: 99999, energias: ['mana'] });
        expect(r.dadosQtd).toBe(LIMITES_SUPORTE.dadosQtd);
        expect(r.dadosFaces).toBe(LIMITES_SUPORTE.dadosFaces);
        expect(normalizarRestauraSuporte({ dadosQtd: 1, dadosFaces: 0, energias: ['mana'] }).dadosFaces).toBe(2);
        expect(normalizarRestauraSuporte({ dadosQtd: 1, dadosFaces: 'x', energias: ['mana'] }).dadosFaces).toBe(20);
    });
    it('numeros em texto sao aceitos', () => {
        expect(normalizarRestauraSuporte({ fixo: '7', perc: '2.5', energias: ['mana'] })).toMatchObject({ fixo: 7, perc: 2.5 });
    });
});

describe('normalizarSuporte com restaura', () => {
    it('so restaura e suporte valido (sem cura, escudo e buffs)', () => {
        const s = normalizarSuporte({ restaura: { fixo: 10, energias: ['aura'] } });
        expect(s).not.toBeNull();
        expect(s.restaura.energias).toEqual(['aura']);
        expect(s.buffs).toEqual([]);
        expect(s.cura).toBeUndefined();
        expect(s.modo).toBe('uso');
    });
    it('restaura invalida sem mais nada: null', () => {
        expect(normalizarSuporte({ restaura: { fixo: 10, energias: [] } })).toBeNull();
        expect(normalizarSuporte({ restaura: { fixo: 0, energias: ['mana'] } })).toBeNull();
    });
    it('passivo com restaura: ignorada; so ela => null; com cura o resto fica', () => {
        expect(normalizarSuporte({ modo: 'passivo', restaura: { fixo: 10, energias: ['mana'] } })).toBeNull();
        const s = normalizarSuporte({ modo: 'passivo', cura: { fixo: 3 }, restaura: { fixo: 10, energias: ['mana'] } });
        expect(s).not.toBeNull();
        expect('restaura' in s).toBe(false);
    });
    it('coexiste com cura, escudo e buffs', () => {
        const s = normalizarSuporte({ cura: { fixo: 5 }, escudo: { valor: 7 }, restaura: { perc: 10, energias: ['chakra'] }, buffs: [{ atributo: 'forca', propriedade: 'base', valor: 3 }] });
        expect(s.cura && s.escudo && s.restaura).toBeTruthy();
        expect(s.buffs).toHaveLength(1);
    });
    it('idempotente', () => {
        const s = normalizarSuporte({ restaura: { dadosQtd: 1, dadosFaces: 6, fixo: 2, perc: 5, energias: ['corpo', 'mana'] } });
        expect(normalizarSuporte(s)).toEqual(s);
    });
    it('compatibilidade: suporte sem restaura nao ganha a chave e fica igual ao de antes', () => {
        const antigo = { cura: { fixo: 10, dadosQtd: 1, dadosFaces: 6 }, buffs: [{ atributo: 'forca', propriedade: 'base', valor: 3 }], duracao: 2, alvos: 'aliados' };
        const s = normalizarSuporte(antigo);
        expect('restaura' in s).toBe(false);
        expect(Object.keys(s)).not.toContain('restaura');
        expect(normalizarSuporte({ ...antigo, restaura: undefined })).toEqual(s);
        expect(normalizarSuporte({ ...antigo, restaura: null })).toEqual(s);
        expect(normalizarSuporte({ ...antigo, restaura: { fixo: 0, energias: [] } })).toEqual(s);
    });
});

describe('rolarRestauraSuporte', () => {
    it('uma rolagem: fixo + soma dos dados, perc e energias', () => {
        const rolagens = [];
        const r = rolarRestauraSuporte({ restaura: { dadosQtd: 3, dadosFaces: 6, fixo: 4, perc: 10, energias: ['mana', 'aura'] } }, (f) => { rolagens.push(f); return 2; });
        expect(rolagens).toEqual([6, 6, 6]);
        expect(r).toEqual({ pontos: 10, perc: 10, energias: ['mana', 'aura'] });
    });
    it('sem restaura ou suporte invalido: null', () => {
        expect(rolarRestauraSuporte({ cura: { fixo: 5 } })).toBeNull();
        expect(rolarRestauraSuporte(null)).toBeNull();
        expect(rolarRestauraSuporte({ modo: 'passivo', restaura: { fixo: 5, energias: ['mana'] } })).toBeNull();
    });
    it('rolagem aleatoria padrao fica entre 1 e faces', () => {
        for (let i = 0; i < 50; i++) {
            const r = rolarRestauraSuporte({ restaura: { dadosQtd: 1, dadosFaces: 4, energias: ['mana'] } });
            expect(r.pontos).toBeGreaterThanOrEqual(1);
            expect(r.pontos).toBeLessThanOrEqual(4);
        }
    });
});

describe('Consumivel: ehConsumivel / quantidadeDoConsumivel', () => {
    it('so tipo consumivel', () => {
        expect(ehConsumivel({ tipo: 'consumivel' })).toBe(true);
        ['mundano', 'arma', undefined, ''].forEach(t => expect(ehConsumivel({ tipo: t })).toBe(false));
        expect(ehConsumivel(null)).toBe(false);
        expect(ehConsumivel(undefined)).toBe(false);
    });
    it.each([
        [undefined, 1], [null, 1], ['', 1], [0, 0], ['0', 0], [1, 1], ['3', 3], [2.7, 2], ['2.9', 2], [-1, 0], [-0.5, 0], ['abc', 0], [NaN, 0], [' ', 0], [1e3, 1000],
    ])('quantidade %p => %p', (q, esperado) => {
        expect(quantidadeDoConsumivel({ quantidade: q })).toBe(esperado);
    });
    it('item sem a chave quantidade ou nulo conta como 1', () => {
        expect(quantidadeDoConsumivel({})).toBe(1);
        expect(quantidadeDoConsumivel(null)).toBe(1);
        expect(quantidadeDoConsumivel(undefined)).toBe(1);
    });
});

describe('suporteDoItem e fontesDeSuporte', () => {
    const passivo = { modo: 'passivo', buffs: [{ atributo: 'forca', propriedade: 'base', valor: 3 }] };
    it('consumivel gravado como passivo vira uso', () => {
        expect(suporteDoItem({ tipo: 'consumivel', suporte: passivo }).modo).toBe('uso');
    });
    it('consumivel passivo so com cura de energia (que no uso nao existe): null', () => {
        expect(suporteDoItem({ tipo: 'consumivel', suporte: { modo: 'passivo', cura: { energias: { mana: 5 } } } })).toBeNull();
    });
    it('nao consumivel passivo continua passivo', () => {
        expect(suporteDoItem({ tipo: 'arma', suporte: passivo }).modo).toBe('passivo');
    });
    it('sem suporte ou item nulo: null', () => {
        expect(suporteDoItem({ tipo: 'consumivel' })).toBeNull();
        expect(suporteDoItem(null)).toBeNull();
        expect(suporteDoItem(undefined)).toBeNull();
    });
    it('compatibilidade: item sem restaura da o mesmo resultado de normalizarSuporte', () => {
        const suporte = { cura: { fixo: 5 }, alvos: 'si' };
        expect(suporteDoItem({ tipo: 'arma', suporte })).toEqual(normalizarSuporte(suporte));
    });
    it('fontesDeSuporte ignora consumivel equipado, mesmo passivo, e mantem os demais itens', () => {
        const ficha = { inventario: [
            { nome: 'Pocao', tipo: 'consumivel', equipado: true, suporte: passivo },
            { nome: 'Anel', tipo: 'arma', equipado: true, suporte: passivo },
        ] };
        expect(fontesDeSuporte(ficha).map(f => f.nome)).toEqual(['Anel']);
    });
});
