import { describe, it, expect } from 'vitest';
import {
    normalizarCopia, copiasDaFicha, copiasEmEfeito, efeitosDasCopias, registrarCopia, aprovarCopia, removerCopia,
    aprendidasDeOutros, rotuloAlvoCopia, LIMITE_COPIAS,
} from './matrizCopias.js';

// QA — Matriz Utilitária (ficha.combate.copias).

const util = (nivel) => (nivel === 1 ? { poder: true, poderVertente: 'Utilitário' }
    : nivel === 2 ? { infinity: true, infinityVertente: 'Utilitario' }
        : nivel === 3 ? { singularidade: '2', singularidadeVertente: 'Utilitario' } : {});
const copia = (id, extra = {}) => ({ id, nome: `C${id}`, efeito: '', alvo: 'acerto', valor: 2, estado: 'ativa', ...extra });
const ficha = (nivel, copias = []) => ({ hierarquia: util(nivel), combate: { copias } });

describe('normalizarCopia', () => {
    it('padrões: livre, valor 0, ativa (antiga)', () => {
        expect(normalizarCopia({ nome: ' Kamui ', efeito: ' some ' }, 2)).toMatchObject({ id: 'c2', nome: 'Kamui', efeito: 'some', alvo: 'livre', valor: 0, estado: 'ativa' });
    });
    it('valor limitado a ±50 e arredondado', () => {
        expect(normalizarCopia({ valor: 80 }).valor).toBe(50);
        expect(normalizarCopia({ valor: -999 }).valor).toBe(-50);
        expect(normalizarCopia({ valor: '3.6' }).valor).toBe(4);
        expect(normalizarCopia({ valor: 'abc' }).valor).toBe(0);
    });
    it('alvo inválido => livre; pendente mantido', () => {
        expect(normalizarCopia({ alvo: 'dano', estado: 'pendente' })).toMatchObject({ alvo: 'livre', estado: 'pendente' });
    });
    it('copiasDaFicha aceita objeto e ignora lixo', () => {
        expect(copiasDaFicha({ combate: { copias: { a: copia('a'), b: null } } }).map(c => c.id)).toEqual(['a']);
        expect(copiasDaFicha(null)).toEqual([]);
    });
});

describe('copiasEmEfeito / efeitosDasCopias', () => {
    it('só ativas com efeito, até a capacidade (as mais antigas primeiro)', () => {
        const f = ficha(1, [copia('1'), copia('p', { estado: 'pendente' }), copia('l', { alvo: 'livre' }), copia('z', { valor: 0 }), copia('2'), copia('3')]);
        expect(copiasEmEfeito(f).map(c => c.id)).toEqual(['1', '2']);
    });
    it('capacidade 4 e 6 por nível', () => {
        const seis = Array.from({ length: 8 }, (_, i) => copia(`${i}`));
        expect(copiasEmEfeito(ficha(2, seis))).toHaveLength(4);
        expect(copiasEmEfeito(ficha(3, seis))).toHaveLength(6);
    });
    it('sem Vertente Utilitário: nenhuma em efeito', () => {
        expect(copiasEmEfeito(ficha(0, [copia('1')]))).toEqual([]);
        expect(efeitosDasCopias(ficha(0, [copia('1')]))).toEqual([]);
    });
    it('efeitos BASE com nome, atributo e valor', () => {
        expect(efeitosDasCopias(ficha(1, [copia('1', { nome: 'Sharingan', alvo: 'evasiva', valor: -3 })]))).toEqual([
            { nome: 'Cópia: Sharingan', atributo: 'evasiva', propriedade: 'base', valor: -3 },
        ]);
    });
});

describe('registrarCopia', () => {
    it('jogador: pendente, com autor; normalizada', () => {
        const f = {};
        const c = registrarCopia(f, { nome: ' Rasengan ', efeito: 'esfera', alvo: 'acerto', valor: '70' }, { autor: 'Ana', agora: 9 });
        expect(c).toMatchObject({ nome: 'Rasengan', efeito: 'esfera', alvo: 'acerto', valor: 50, estado: 'pendente', autor: 'Ana' });
        expect(f.combate.copias).toHaveLength(1);
    });
    it('Mestre: já ativa', () => {
        const f = { combate: {} };
        expect(registrarCopia(f, { nome: 'X' }, { isMestre: true })).toMatchObject({ estado: 'ativa', alvo: 'livre', valor: 0 });
    });
    it('recusa sem ficha/nome; respeita limite; corta textos', () => {
        expect(registrarCopia(null, { nome: 'x' })).toBeNull();
        expect(registrarCopia({}, { nome: '  ' })).toBeNull();
        const cheia = { combate: { copias: Array.from({ length: LIMITE_COPIAS }, (_, i) => copia(`${i}`)) } };
        expect(registrarCopia(cheia, { nome: 'x' })).toBeNull();
        const c = registrarCopia({}, { nome: 'n'.repeat(100), efeito: 'e'.repeat(300) });
        expect(c.nome).toHaveLength(80);
        expect(c.efeito).toHaveLength(200);
    });
});

describe('aprovarCopia / removerCopia', () => {
    it('aprovar muda pendente para ativa; já ativa ou inexistente => false', () => {
        const f = ficha(1, [copia('1', { estado: 'pendente' })]);
        expect(copiasEmEfeito(f)).toEqual([]);
        expect(aprovarCopia(f, '1')).toBe(true);
        expect(f.combate.copias[0].estado).toBe('ativa');
        expect(copiasEmEfeito(f)).toHaveLength(1);
        expect(aprovarCopia(f, '1')).toBe(false);
        expect(aprovarCopia(f, 'zz')).toBe(false);
    });
    it('remover', () => {
        const f = ficha(1, [copia('1'), copia('2')]);
        expect(removerCopia(f, '1')).toBe(true);
        expect(f.combate.copias.map(c => c.id)).toEqual(['2']);
        expect(removerCopia(f, '1')).toBe(false);
    });
    it('rotuloAlvoCopia', () => {
        expect(rotuloAlvoCopia('iniciativa')).toBe('Iniciativa');
        expect(rotuloAlvoCopia('x')).toBe('Só anotação');
    });
});

describe('aprendidasDeOutros', () => {
    it('ensinadoPor e despertarSingularidade em poderes e técnicas', () => {
        const f = {
            poderes: [
                { nome: 'Kaioken', ensinadoPor: ' Kaio ' },
                { nome: 'Instinto', despertarSingularidade: { entradaId: 'e', de: 'Goku' } },
                { nome: 'Própria' },
                { nome: '', ensinadoPor: 'X' },
            ],
            ataquesElementais: { a: { nome: 'Chidori', ensinadoPor: 'Kakashi' }, b: null },
        };
        expect(aprendidasDeOutros(f)).toEqual([
            { nome: 'Kaioken', de: 'Kaio', como: 'ensinada' },
            { nome: 'Instinto', de: 'Goku', como: 'singularidade' },
            { nome: 'Chidori', de: 'Kakashi', como: 'ensinada' },
        ]);
    });
    it('ensinadoPor tem precedência; ficha vazia => []', () => {
        expect(aprendidasDeOutros({ poderes: [{ nome: 'A', ensinadoPor: 'B', despertarSingularidade: { de: 'C' } }] })[0].como).toBe('ensinada');
        expect(aprendidasDeOutros(null)).toEqual([]);
    });
});
