import { describe, it, expect } from 'vitest';
import { anexarNaLista, removerDaLista } from './listaFirebase';
import * as criacao from './sextaFeiraCriacao';

describe('anexarNaLista', () => {
    it('array: anexa no fim sem mutar', () => {
        const a = [{ id: 1 }];
        const r = anexarNaLista(a, { id: 2 });
        expect(r).toEqual([{ id: 1 }, { id: 2 }]);
        expect(a).toHaveLength(1);
        expect(r).not.toBe(a);
    });
    it('objeto indexado do Firebase', () => {
        expect(anexarNaLista({ 0: { id: 'a' }, 1: { id: 'b' } }, { id: 'c' }).map(x => x.id)).toEqual(['a', 'b', 'c']);
    });
    it('null, undefined e tipos primitivos viram lista nova', () => {
        [null, undefined, 5, 'texto', true].forEach(v => expect(anexarNaLista(v, { id: 1 })).toEqual([{ id: 1 }]));
    });
    it('filtra buracos', () => {
        expect(anexarNaLista([null, { id: 1 }, undefined, 0, false], { id: 2 })).toEqual([{ id: 1 }, { id: 2 }]);
        expect(anexarNaLista({ 0: null, 2: { id: 1 } }, { id: 2 })).toEqual([{ id: 1 }, { id: 2 }]);
    });
});

describe('removerDaLista', () => {
    it('remove por id comparando como string', () => {
        expect(removerDaLista([{ id: 1 }, { id: 2 }], '1')).toEqual([{ id: 2 }]);
        expect(removerDaLista([{ id: '1' }, { id: 2 }], 2)).toEqual([{ id: '1' }]);
    });
    it('objeto indexado e buracos', () => {
        expect(removerDaLista({ 0: { id: 'a' }, 1: null, 2: { id: 'b' } }, 'a')).toEqual([{ id: 'b' }]);
    });
    it('id inexistente mantém tudo; null/undefined dão []', () => {
        expect(removerDaLista([{ id: 1 }], 99)).toEqual([{ id: 1 }]);
        expect(removerDaLista(null, 1)).toEqual([]);
        expect(removerDaLista(undefined, 1)).toEqual([]);
    });
    it('não muta a lista original', () => {
        const a = [{ id: 1 }, { id: 2 }];
        removerDaLista(a, 1);
        expect(a).toHaveLength(2);
    });
});

describe('reexportes de sextaFeiraCriacao', () => {
    it('são as mesmas funções', () => {
        expect(criacao.anexarNaLista).toBe(anexarNaLista);
        expect(criacao.removerDaLista).toBe(removerDaLista);
    });
});
