import { describe, it, expect } from 'vitest';
import {
    chaveDaPosicao, lembrarPasso, deveRessincronizar, podarAteOEco, LEMBRAR_PASSOS, LEMBRAR_PASSO_POR,
} from './teclado3D';
import { trajetoDoPassoDoTeclado, posicaoNoTrajeto, RITMO_MINIMO_DO_TECLADO } from './movimento3D';

describe('trajetoDoPassoDoTeclado', () => {
    it('sem distância ou entrada inválida: null', () => {
        expect(trajetoDoPassoDoTeclado([1, 0, 1], [1, 0, 1], 0.25)).toBeNull();
        expect(trajetoDoPassoDoTeclado(null, [1, 0, 1], 0.25)).toBeNull();
        expect(trajetoDoPassoDoTeclado([1, 0], [1, 0, 2], 0.25)).toBeNull();
        expect(trajetoDoPassoDoTeclado([1, 0, 1], [NaN, 0, 2], 0.25)).toBeNull();
        expect(trajetoDoPassoDoTeclado([1, 0, 1], 'x', 0.25)).toBeNull();
    });
    it('duração é o ritmo, com mínimo', () => {
        expect(trajetoDoPassoDoTeclado([0, 0, 0], [1, 0, 0], 0.25).duracao).toBe(0.25);
        expect(trajetoDoPassoDoTeclado([0, 0, 0], [1, 0, 0], 0.5).duracao).toBe(0.5);
        expect(trajetoDoPassoDoTeclado([0, 0, 0], [1, 0, 0], 0.001).duracao).toBe(RITMO_MINIMO_DO_TECLADO);
        expect(trajetoDoPassoDoTeclado([0, 0, 0], [1, 0, 0], 0).duracao).toBe(RITMO_MINIMO_DO_TECLADO);
        expect(trajetoDoPassoDoTeclado([0, 0, 0], [1, 0, 0], undefined).duracao).toBe(RITMO_MINIMO_DO_TECLADO);
    });
    it('flags: teclado, encadeado e comprimento', () => {
        const t = trajetoDoPassoDoTeclado([0, 0, 0], [3, 0, 4], 0.25);
        expect(t.teclado).toBe(true);
        expect(t.encadeado).toBe(true);
        expect(t.comprimento).toBeCloseTo(5);
        expect(t.pontos).toEqual([[0, 0, 0], [3, 0, 4]]);
    });
    it('voando: true se origem ou destino estão no ar; false no chão', () => {
        expect(trajetoDoPassoDoTeclado([0, 0, 0], [1, 0, 0], 0.25).voando).toBe(false);
        expect(trajetoDoPassoDoTeclado([0, 0, 0], [1, 1.3, 0], 0.25).voando).toBe(true);
        expect(trajetoDoPassoDoTeclado([0, 2, 0], [1, 0, 0], 0.25).voando).toBe(true);
        expect(trajetoDoPassoDoTeclado([0, 0, 0], [1, 0.005, 0], 0.25).voando).toBe(false);
    });
    it('velocidade constante: em t=0.5 está no ponto médio (também subindo)', () => {
        const t = trajetoDoPassoDoTeclado([2.5, 0, 2.5], [2.5, 1.4, 3.5], 0.25);
        const m = posicaoNoTrajeto(t, 0.5);
        expect(m[0]).toBeCloseTo(2.5); expect(m[1]).toBeCloseTo(0.7); expect(m[2]).toBeCloseTo(3);
        expect(posicaoNoTrajeto(t, 0)).toEqual([2.5, 0, 2.5]);
        expect(posicaoNoTrajeto(t, 1)).toEqual([2.5, 1.4, 3.5]);
        const q = posicaoNoTrajeto(t, 0.25);
        expect(q[1]).toBeCloseTo(0.35);
    });
    it('aceita ritmo/coordenadas numéricas em string', () => {
        const t = trajetoDoPassoDoTeclado(['0', '0', '0'], ['2', '0', '0'], '0.5');
        expect(t.comprimento).toBeCloseTo(2);
        expect(t.duracao).toBe(0.5);
    });
});

describe('chaveDaPosicao', () => {
    it('arredonda e junta x_y_z', () => {
        expect(chaveDaPosicao({ x: 3, y: 4, z: 2 })).toBe('3_4_2');
        expect(chaveDaPosicao({ x: 3.4, y: 3.6, z: 1.5 })).toBe('3_4_2');
    });
    it('vazio e inválido', () => {
        expect(chaveDaPosicao(null)).toBe('');
        expect(chaveDaPosicao(undefined)).toBe('');
        expect(chaveDaPosicao({})).toBe('0_0_0');
        expect(chaveDaPosicao({ x: 'a', y: NaN, z: undefined })).toBe('0_0_0');
    });
});

describe('lembrarPasso', () => {
    it('acrescenta no fim, sem mutar a lista original', () => {
        const a = [];
        const b = lembrarPasso(a, '1_1_0', 0);
        expect(a).toEqual([]);
        expect(b).toEqual([{ chave: '1_1_0', quando: 0 }]);
        const c = lembrarPasso(b, '1_2_0', 1);
        expect(c.map(p => p.chave)).toEqual(['1_1_0', '1_2_0']);
    });
    it('dedupe: a mesma chave é renovada e vai para o fim', () => {
        let l = lembrarPasso([], 'a', 0);
        l = lembrarPasso(l, 'b', 1);
        l = lembrarPasso(l, 'a', 2);
        expect(l).toEqual([{ chave: 'b', quando: 1 }, { chave: 'a', quando: 2 }]);
    });
    it('vencidos saem (> validade), no limite ainda ficam', () => {
        let l = lembrarPasso([], 'a', 0);
        l = lembrarPasso(l, 'b', LEMBRAR_PASSO_POR);
        expect(l.map(p => p.chave)).toEqual(['a', 'b']);
        l = lembrarPasso(l, 'c', LEMBRAR_PASSO_POR + 0.01);
        expect(l.map(p => p.chave)).toEqual(['b', 'c']);
    });
    it('no máximo LEMBRAR_PASSOS (os mais recentes)', () => {
        let l = [];
        for (let i = 0; i < LEMBRAR_PASSOS + 10; i++) l = lembrarPasso(l, `k${i}`, i * 0.1);
        expect(l).toHaveLength(LEMBRAR_PASSOS);
        expect(l.at(-1).chave).toBe(`k${LEMBRAR_PASSOS + 9}`);
        expect(l[0].chave).toBe('k10');
    });
    it('max e validade customizados; lista inválida vira vazia', () => {
        const l = lembrarPasso([{ chave: 'x', quando: 0 }, { chave: 'y', quando: 1 }], 'z', 2, { max: 2, validade: 100 });
        expect(l.map(p => p.chave)).toEqual(['y', 'z']);
        expect(lembrarPasso(null, 'a', 0)).toEqual([{ chave: 'a', quando: 0 }]);
        expect(lembrarPasso([null, undefined], 'a', 0)).toEqual([{ chave: 'a', quando: 0 }]);
    });
});

describe('deveRessincronizar', () => {
    const alvo = { x: 5, y: 5, z: 0 };
    it('sem alvo: true', () => {
        expect(deveRessincronizar(null, { x: 1, y: 1, z: 0 }, [], 0)).toBe(true);
        expect(deveRessincronizar(undefined, alvo, [], 0)).toBe(true);
    });
    it('regras iguais ao alvo: false', () => {
        expect(deveRessincronizar(alvo, { x: 5, y: 5, z: 0 }, [], 100)).toBe(false);
    });
    it('eco recente de um passo enviado: false', () => {
        const env = [{ chave: '5_4_0', quando: 10 }];
        expect(deveRessincronizar(alvo, { x: 5, y: 4, z: 0 }, env, 12)).toBe(false);
    });
    it('posição desconhecida: true', () => {
        const env = [{ chave: '5_4_0', quando: 10 }];
        expect(deveRessincronizar(alvo, { x: 9, y: 9, z: 0 }, env, 11)).toBe(true);
        expect(deveRessincronizar(alvo, { x: 9, y: 9, z: 0 }, undefined, 11)).toBe(true);
    });
    it('eco vencido: true (no limite ainda vale)', () => {
        const env = [{ chave: '5_4_0', quando: 10 }];
        expect(deveRessincronizar(alvo, { x: 5, y: 4, z: 0 }, env, 10 + LEMBRAR_PASSO_POR)).toBe(false);
        expect(deveRessincronizar(alvo, { x: 5, y: 4, z: 0 }, env, 10 + LEMBRAR_PASSO_POR + 0.1)).toBe(true);
    });
    it('validade customizada', () => {
        const env = [{ chave: '5_4_0', quando: 0 }];
        expect(deveRessincronizar(alvo, { x: 5, y: 4, z: 0 }, env, 2, 1)).toBe(true);
        expect(deveRessincronizar(alvo, { x: 5, y: 4, z: 0 }, env, 2, 5)).toBe(false);
    });
});

describe('podarAteOEco', () => {
    const l = [{ chave: 'a', quando: 0 }, { chave: 'b', quando: 1 }, { chave: 'c', quando: 2 }];
    it('remove os anteriores ao eco, mantendo ele', () => {
        expect(podarAteOEco(l, 'b').map(p => p.chave)).toEqual(['b', 'c']);
        expect(podarAteOEco(l, 'c').map(p => p.chave)).toEqual(['c']);
    });
    it('primeiro ou desconhecido: igual', () => {
        expect(podarAteOEco(l, 'a')).toBe(l);
        expect(podarAteOEco(l, 'zzz')).toBe(l);
    });
    it('lista inválida: vazia', () => {
        expect(podarAteOEco(null, 'a')).toEqual([]);
        expect(podarAteOEco(undefined, 'a')).toEqual([]);
    });
    it('não muta a original', () => {
        const copia = JSON.stringify(l);
        podarAteOEco(l, 'c');
        expect(JSON.stringify(l)).toBe(copia);
    });
});
