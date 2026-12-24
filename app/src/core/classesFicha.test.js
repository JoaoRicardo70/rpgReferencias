import { describe, it, expect } from 'vitest';
import { CLASSES_REGULARES_BASE, CLASSES_EXTRA_BASE, classeDaFicha } from './classesFicha';

const f = (classe, extra = {}) => ({ bio: { classe }, ...extra });

describe('classeDaFicha', () => {
    it('sem classe: null', () => {
        expect(classeDaFicha(null)).toBeNull();
        expect(classeDaFicha(undefined)).toBeNull();
        expect(classeDaFicha({})).toBeNull();
        expect(classeDaFicha(f(''))).toBeNull();
        expect(classeDaFicha(f(null))).toBeNull();
    });
    it('classe base por nome, ignorando caixa e pontuacao', () => {
        expect(classeDaFicha(f('Saber')).id).toBe('saber');
        expect(classeDaFicha(f('ARCHER')).id).toBe('archer');
        expect(classeDaFicha(f('Alter Ego')).id).toBe('alterego');
        expect(classeDaFicha(f('alterego')).id).toBe('alterego');
        expect(classeDaFicha(f('alter-ego!')).id).toBe('alterego');
        expect(classeDaFicha(f('Moon Cancer')).id).toBe('mooncancer');
    });
    it('desconhecida: null', () => {
        expect(classeDaFicha(f('Inexistente'))).toBeNull();
    });
    it('nome so de pontuacao normaliza para vazio e casa com a classe "?" (comportamento atual)', () => {
        expect(classeDaFicha(f('?')).id).toBe('desconhecido');
        expect(classeDaFicha(f('!!!')).id).toBe('desconhecido');
    });
    it('override global do Compendio vence a base', () => {
        const glob = { x: { nome: 'saber', icone: 'X', iconeUrl: 'http://i' } };
        // Mesclada com a classe padrão (ganha a cor/ícone do site quando a mesa não tem), mas o que a mesa mudou vence.
        expect(classeDaFicha(f('Saber'), glob)).toMatchObject(glob.x);
    });
    // BUG de fonte: com chaves diferentes e mesmo nome, Object.values acha o global primeiro; o da ficha nao vence.
    it.fails('override da ficha (chave diferente, mesmo nome) vence o global', () => {
        const glob = { x: { nome: 'Saber', icone: 'G' } };
        const loc = { y: { nome: 'Saber', icone: 'L' } };
        const r = classeDaFicha(f('Saber', { compendioOverrides: { classes: loc } }), glob);
        expect(r.icone).toBe('L');
    });
    it('override com chave igual: o da ficha substitui o global', () => {
        const r = classeDaFicha(f('Saber', { compendioOverrides: { classes: { k: { nome: 'Saber', icone: 'L' } } } }), { k: { nome: 'Saber', icone: 'G' } });
        expect(r.icone).toBe('L');
    });
    it('override deletado e ignorado', () => {
        const glob = { x: { nome: 'Saber', icone: 'X', deletado: true } };
        expect(classeDaFicha(f('Saber'), glob).id).toBe('saber');
        expect(classeDaFicha(f('Custom'), { c: { nome: 'Custom', deletado: true } })).toBeNull();
    });
    it('override novo (classe customizada) e achado', () => {
        const glob = { c: { nome: 'Custom', icone: 'C' } };
        expect(classeDaFicha(f('custom'), glob)).toBe(glob.c);
    });
    it('override sem nome e ignorado', () => {
        expect(classeDaFicha(f('Saber'), { a: { icone: 'x' } }).id).toBe('saber');
    });
});

describe('listas de classes', () => {
    it('ids unicos (dentro e entre as listas)', () => {
        const ids = [...CLASSES_REGULARES_BASE, ...CLASSES_EXTRA_BASE].map(c => c.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(CLASSES_REGULARES_BASE.length).toBe(7);
    });
});
