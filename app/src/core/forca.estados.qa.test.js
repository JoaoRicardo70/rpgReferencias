import { describe, it, expect } from 'vitest';
import { produce } from 'immer';
import {
    custoDaTecnica, estadosDaTecnica, definirEstadosTecnica, ensinarTecnica, esquecerTecnica, definirMaestria, usarTecnicaDaForca,
} from './forca';

const ID = 'neutro-telecinese';
const comTecnica = (reg = { maestriaPct: 0, usos: 0 }) => ({ energiaForca: { max: 200 }, forcaConexao: { acesso: true, afinidades: { luz: 100, sombrio: 100, neutro: 100 }, tecnicas: { [ID]: reg } } });

describe('QA forca — estadosDaTecnica', () => {
    it('lê e normaliza os estados da técnica', () => {
        const f = comTecnica({ maestriaPct: 0, usos: 0, estados: [{ id: 'sangrando', stacks: '3', duracao: '2' }, { id: 'nao-existe' }] });
        expect(estadosDaTecnica(f, ID)).toEqual([{ id: 'sangrando', stacks: 3, duracao: 2 }]);
    });
    it.each([
        ['ficha nula', null],
        ['sem forcaConexao', {}],
        ['sem tecnicas', { forcaConexao: {} }],
        ['técnica desconhecida', comTecnica()],
    ])('%s -> []', (_, ficha) => {
        expect(estadosDaTecnica(ficha, 'nao-conhecida')).toEqual([]);
    });
    it('estados não-array viram []', () => {
        expect(estadosDaTecnica(comTecnica({ estados: 'sangrando' }), ID)).toEqual([]);
        expect(estadosDaTecnica(comTecnica({ estados: { 0: { id: 'sangrando' } } }), ID)).toEqual([]);
    });
});

describe('QA forca — definirEstadosTecnica', () => {
    it('grava normalizado e preserva maestria e usos', () => {
        const f = comTecnica({ maestriaPct: 40, usos: 7 });
        expect(definirEstadosTecnica(f, ID, [{ id: 'sangrando', stacks: 99, teste: { atributo: 'constituicao', cd: '15' } }])).toBe(true);
        expect(f.forcaConexao.tecnicas[ID]).toEqual({ maestriaPct: 40, usos: 7, estados: [{ id: 'sangrando', stacks: 6, teste: { atributo: 'constituicao', cd: 15 } }] });
    });
    it('lista vazia, inválida ou null apaga o campo estados', () => {
        [[], null, undefined, [{ id: 'xyz' }], 'abc'].forEach((lista) => {
            const f = comTecnica({ maestriaPct: 10, usos: 1, estados: [{ id: 'sangrando', stacks: 1 }] });
            expect(definirEstadosTecnica(f, ID, lista)).toBe(true);
            expect(f.forcaConexao.tecnicas[ID]).toEqual({ maestriaPct: 10, usos: 1 });
            expect('estados' in f.forcaConexao.tecnicas[ID]).toBe(false);
        });
    });
    it('técnica não conhecida: false e não cria registro', () => {
        const f = comTecnica();
        expect(definirEstadosTecnica(f, 'luz-limpar-a-mente', [{ id: 'sangrando', stacks: 1 }])).toBe(false);
        expect(f.forcaConexao.tecnicas['luz-limpar-a-mente']).toBeUndefined();
    });
    it('ficha sem forcaConexao: false, sem quebrar', () => {
        const f = {};
        expect(definirEstadosTecnica(f, ID, [{ id: 'sangrando', stacks: 1 }])).toBe(false);
    });
    it('funciona dentro de produce (Immer) sem mutar o original', () => {
        const original = comTecnica({ maestriaPct: 0, usos: 0 });
        const novo = produce(original, (d) => { definirEstadosTecnica(d, ID, [{ id: 'sangrando', stacks: 2 }]); });
        expect(original.forcaConexao.tecnicas[ID].estados).toBeUndefined();
        expect(novo.forcaConexao.tecnicas[ID].estados).toEqual([{ id: 'sangrando', stacks: 2 }]);
    });
    it('estados sobrevivem a Usar, definirMaestria e ensinar de novo; esquecer apaga', () => {
        const f = comTecnica({ maestriaPct: 0, usos: 0 });
        definirEstadosTecnica(f, ID, [{ id: 'sangrando', stacks: 1 }]);
        const r = usarTecnicaDaForca(f, ID, custoDaTecnica(f, ID).min);
        expect(r.ok).toBe(true);
        definirMaestria(f, ID, 50);
        ensinarTecnica(f, ID);
        expect(estadosDaTecnica(f, ID)).toEqual([{ id: 'sangrando', stacks: 1 }]);
        expect(f.forcaConexao.tecnicas[ID].usos).toBe(1);
        esquecerTecnica(f, ID);
        expect(estadosDaTecnica(f, ID)).toEqual([]);
        ensinarTecnica(f, ID);
        expect(estadosDaTecnica(f, ID)).toEqual([]);
    });
});
