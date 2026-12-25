import { describe, it, expect, afterEach } from 'vitest';
import { registrarEstadosDaMesa } from './condicoes.js';
import { restosDePrisao } from './livrar.js';

const heroi = () => ({
    condicoes: [{ id: 'cond_correntes', stacks: 1 }],
    combate: { tentativaLivrar: { id: 'liv_1', estado: 'cond_correntes', teste: 'forca', total: 15 }, dicaInstinto: { prisoes: ['cond_correntes:'], texto: 'O elo da esquerda' } }
});

afterEach(() => registrarEstadosDaMesa([]));

describe('restosDePrisao com condição criada pelo Mestre', () => {
    it('catálogo ainda não carregou: não apaga nada', () => {
        expect(restosDePrisao(heroi())).toEqual([]);
    });
});
