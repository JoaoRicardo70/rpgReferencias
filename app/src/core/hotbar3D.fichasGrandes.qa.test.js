import { describe, it, expect } from 'vitest';
import { buscarSlots, elementosDosSlots, filtrarPorElemento, slotsFixados, alternarFixado, lerFixados, salvarFixados, MAX_FIXADOS, slotsDeTodas } from './hotbar3D';

const memoria = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, m }; };

describe('hotbar3D QA - bordas', () => {
    it('buscarSlots tolera entradas inválidas', () => {
        expect(buscarSlots(null, 'x')).toEqual([]);
        expect(buscarSlots(undefined, '')).toEqual([]);
        expect(buscarSlots([null, { nome: 'A', rotuloTipo: 'T' }], 'a')).toEqual([{ nome: 'A', rotuloTipo: 'T' }]);
        expect(buscarSlots([{ nome: 'A', rotuloTipo: 'T' }], null)).toHaveLength(1);
    });
    it('buscarSlots: palavra que não existe em nenhum campo zera', () => {
        expect(buscarSlots([{ nome: 'Fogo', rotuloTipo: 'Técnica' }], 'fogo agua')).toEqual([]);
    });
    it('elementosDosSlots agrupa sem acento/caixa e ignora sem elemento / null', () => {
        const r = elementosDosSlots([{ elemento: 'Água', cor: '#1' }, { elemento: 'agua' }, { elemento: '' }, null, { elemento: 'Fogo' }]);
        expect(r.map(e => [e.id, e.quantidade])).toEqual([['agua', 2], ['fogo', 1]]);
        expect(r[0].nome).toBe('Água');
        expect(elementosDosSlots(null)).toEqual([]);
    });
    it('filtrarPorElemento: sem elemento devolve tudo; id desconhecido devolve vazio', () => {
        const s = [{ elemento: 'Fogo' }, { elemento: 'Gelo' }];
        expect(filtrarPorElemento(s, null)).toBe(s);
        expect(filtrarPorElemento(s, 'fogo')).toHaveLength(1);
        expect(filtrarPorElemento(s, 'x')).toEqual([]);
        expect(filtrarPorElemento(null, 'fogo')).toEqual([]);
    });
    it('slotsFixados mantém a ordem e descarta o que sumiu', () => {
        const todos = [{ chave: 'a' }, { chave: 'b' }];
        expect(slotsFixados(todos, ['b', 'z', 'a']).map(s => s.chave)).toEqual(['b', 'a']);
        expect(slotsFixados(null, null)).toEqual([]);
    });
    it('alternarFixado: fixa, solta, limita a 30 e ignora lixo', () => {
        expect(alternarFixado([], 'a')).toEqual(['a']);
        expect(alternarFixado(['a', 'b'], 'a')).toEqual(['b']);
        expect(alternarFixado(['a'], '')).toEqual(['a']);
        expect(alternarFixado([1, 'a', null], 'b')).toEqual(['a', 'b']);
        const trinta = Array.from({ length: MAX_FIXADOS }, (_, i) => 'k' + i);
        const r = alternarFixado(trinta, 'novo');
        expect(r).toHaveLength(MAX_FIXADOS);
        expect(r[0]).toBe('k1');
        expect(r[MAX_FIXADOS - 1]).toBe('novo');
        expect(alternarFixado(undefined, 'a')).toEqual(['a']);
    });
    it('lerFixados/salvarFixados: ida e volta, nome sanitizado, sem nome ou armazenamento', () => {
        const mem = memoria();
        salvarFixados('Zé.#$[]/x', ['a', 'b'], mem);
        expect(Object.keys(mem.m)).toEqual(['rpgHotbar3D_Zé______x']);
        expect(lerFixados('Zé.#$[]/x', mem)).toEqual(['a', 'b']);
        salvarFixados('', ['a'], mem);
        expect(Object.keys(mem.m)).toHaveLength(1);
        expect(lerFixados('', mem)).toEqual([]);
        expect(lerFixados('x', null)).toEqual([]);
        expect(() => salvarFixados('x', ['a'], null)).not.toThrow();
    });
    it('lerFixados: JSON ruim, não-array, itens não-string e excesso', () => {
        const mem = memoria();
        mem.setItem('rpgHotbar3D_x', '{ruim');
        expect(lerFixados('x', mem)).toEqual([]);
        mem.setItem('rpgHotbar3D_x', '{"a":1}');
        expect(lerFixados('x', mem)).toEqual([]);
        mem.setItem('rpgHotbar3D_x', JSON.stringify(['a', 1, null, 'b']));
        expect(lerFixados('x', mem)).toEqual(['a', 'b']);
        mem.setItem('rpgHotbar3D_x', JSON.stringify(Array.from({ length: 50 }, (_, i) => 'k' + i)));
        const r = lerFixados('x', mem);
        expect(r).toHaveLength(MAX_FIXADOS);
        expect(r[0]).toBe('k20');
    });
    it('salvarFixados engole erro do armazenamento cheio', () => {
        const cheio = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
        expect(() => salvarFixados('x', ['a'], cheio)).not.toThrow();
    });
    it('slotsDeTodas: sem ficha vazio e cada slot traz a aba', () => {
        expect(slotsDeTodas(null)).toEqual([]);
        const r = slotsDeTodas({ ataquesElementais: [{ id: 1, nome: 'T', elemento: 'Fogo' }], inventario: [{ id: 2, tipo: 'arma', nome: 'E' }] });
        expect(r.map(s => s.aba)).toEqual(['grimorio', 'armas']);
    });
});
