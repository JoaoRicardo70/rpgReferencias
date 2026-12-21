import { describe, it, expect } from 'vitest';
import { chaveFirebaseDoInstante, instanteDaChaveFirebase } from './chaveFirebase';
import * as sessao from './sextaFeiraSessao';

describe('chaveFirebase', () => {
    it('round-trip de instantes', () => {
        [0, 1, 63, 64, 1700000000000, Date.now(), 2 ** 47].forEach(ms => {
            expect(instanteDaChaveFirebase(chaveFirebaseDoInstante(ms))).toBe(ms);
        });
    });
    it('chave tem 20 caracteres e termina com 12 hifens', () => {
        const k = chaveFirebaseDoInstante(1700000000000);
        expect(k).toHaveLength(20);
        expect(k.endsWith('-'.repeat(12))).toBe(true);
        expect(chaveFirebaseDoInstante(0)).toBe('-'.repeat(20));
    });
    it('entradas estranhas viram instante 0 / truncam', () => {
        expect(chaveFirebaseDoInstante(-5)).toBe('-'.repeat(20));
        expect(chaveFirebaseDoInstante('abc')).toBe('-'.repeat(20));
        expect(chaveFirebaseDoInstante(null)).toBe('-'.repeat(20));
        expect(chaveFirebaseDoInstante(65.9)).toBe(chaveFirebaseDoInstante(65));
    });
    it('chaves ordenam como os instantes', () => {
        expect(chaveFirebaseDoInstante(1000) < chaveFirebaseDoInstante(2000)).toBe(true);
    });
    it('aceita chave real de push (20 chars com aleatório)', () => {
        const k = chaveFirebaseDoInstante(1700000000000).slice(0, 8) + 'abcdefghijkl';
        expect(instanteDaChaveFirebase(k)).toBe(1700000000000);
    });
    it('entrada inválida retorna null', () => {
        [undefined, null, 123, {}, [], '', 'curta', 'abc', '!!!!!!!!xxxx', 'abcdefg.'].forEach(v => {
            expect(instanteDaChaveFirebase(v)).toBeNull();
        });
    });
    it('reexportes de sextaFeiraSessao são as mesmas funções', () => {
        expect(sessao.chaveFirebaseDoInstante).toBe(chaveFirebaseDoInstante);
        expect(sessao.instanteDaChaveFirebase).toBe(instanteDaChaveFirebase);
    });
});
