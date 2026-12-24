import { describe, it, expect } from 'vitest';
import { juntarConversas, identidadeMensagem } from './conversaSexta';

const M = (t, extra = {}) => ({ role: 'user', texto: t, ...extra });
const textos = (l) => l.map(m => m.texto);
const juntar = (a, b) => textos(juntarConversas(a.map(t => M(t)), b.map(t => M(t))));

describe('identidadeMensagem', () => {
    it('usa só role|tipo|recadoId|texto', () => {
        expect(identidadeMensagem({ role: 'ai', tipo: 'resumo', recadoId: 'r1', texto: 't', estado: 'x' })).toBe('ai|resumo|r1|t');
        expect(identidadeMensagem(M('t', { persona: 'a' }))).toBe(identidadeMensagem(M('t')));
    });
    it('diferencia role, tipo e recadoId', () => {
        const ids = [M('t'), M('t', { role: 'ai' }), M('t', { tipo: 'resumo' }), M('t', { recadoId: '1' })].map(identidadeMensagem);
        expect(new Set(ids).size).toBe(4);
    });
    it('aceita null, primitivos e texto não-string', () => {
        expect(identidadeMensagem(null)).toBe('null');
        expect(identidadeMensagem('a')).toBe('a');
        expect(identidadeMensagem({ role: 'ai', texto: 5 })).toBe('ai|||');
    });
});

describe('juntarConversas', () => {
    it.each([
        ['iguais', ['a', 'b'], ['a', 'b'], ['a', 'b']],
        ['janela da mesa no fim, mesa andou', ['1', '2', '3'], ['2', '3', '4'], ['1', '2', '3', '4']],
        ['mensagem inserida no meio pela mesa', ['a', 'b', 'c'], ['a', 'x', 'b', 'c'], ['a', 'x', 'b', 'c']],
        ['mensagem inserida no meio pela local', ['a', 'x', 'b', 'c'], ['a', 'b', 'c'], ['a', 'x', 'b', 'c']],
        ['repetidas legítimas preservadas', ['ok', 'x', 'ok'], ['ok', 'x'], ['ok', 'x', 'ok']],
        ['repetida nova só da mesa entra', ['a', 'ok'], ['a', 'ok', 'ok'], ['a', 'ok', 'ok']],
        ['escolhe o maior trecho', ['a', 'z', 'a', 'b', 'c'], ['a', 'b', 'c'], ['a', 'z', 'a', 'b', 'c']],
    ])('%s', (_n, l, m, esperado) => { expect(juntar(l, m)).toEqual(esperado); });

    it('entradas inválidas viram lista vazia', () => {
        expect(juntarConversas(null, undefined)).toEqual([]);
        expect(juntarConversas('x', [M('a')])).toEqual([M('a')]);
    });
    it('no trecho igual vence o objeto local e as entradas não são mutadas', () => {
        const local = [M('a', { v: 'l' })], mesa = [M('a', { v: 'm' }), M('b')];
        const r = juntarConversas(local, mesa);
        expect(r[0]).toBe(local[0]);
        expect(local).toHaveLength(1);
        expect(mesa).toHaveLength(2);
    });
    it('é idempotente: juntar o resultado com a mesma mesa não cresce', () => {
        const mesa = [M('a'), M('pc')];
        const um = juntarConversas([M('a'), M('cel')], mesa);
        expect(textos(juntarConversas(um, mesa))).toEqual(textos(um));
    });
    it('janela grande (60 de 200) com novas dos dois lados', () => {
        const todas = Array.from({ length: 200 }, (_, i) => `m${i}`);
        expect(juntar([...todas, 'cel'], [...todas.slice(-59), 'pc'])).toEqual([...todas, 'pc', 'cel']);
    });
    it('mensagem que só a mesa tem no COMEÇO da janela não duplica o resto', () => {
        expect(juntar(['a', 'b', 'c'], ['x', 'a', 'b', 'c'])).toEqual(['x', 'a', 'b', 'c']);
    });
});
