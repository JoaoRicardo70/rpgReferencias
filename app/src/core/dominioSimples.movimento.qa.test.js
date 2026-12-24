import { describe, it, expect } from 'vitest';
import { movimentosNoDominio } from './dominioSimples';

const cenario = { ativa: 'c1', lista: { c1: { escala: 1.5 } } };
const ficha = (x, y, extra = {}) => ({ bio: {}, posicao: { x, y, z: 0, cenaId: 'c1' }, iniciativa: 5, vida: { atual: 10 }, poderes: [], ...extra });
const dono = (extra = {}) => ficha(0, 0, { poderes: [{ id: 1, nome: 'DS', ativa: true, dominioSimples: { raio: 2 } }], ...extra });
const inimigo = (x, y, extra = {}) => ficha(x, y, { isNPC: true, ...extra });
const rodar = (antes, goblin, { d = dono(), cen = cenario, ocultos } = {}) => movimentosNoDominio(d, 'Heroi', antes, { Heroi: d, Goblin: goblin }, cen, ocultos);

describe('movimentosNoDominio', () => {
    it('primeira vista nao conta; entrar e mover contam; parado nao', () => {
        const a = new Map();
        expect(rodar(a, inimigo(1, 0))).toEqual([]);
        expect(rodar(a, inimigo(1, 0))).toEqual([]);
        expect(rodar(a, inimigo(2, 0))).toEqual([{ nome: 'Goblin', como: 'moveu' }]);
        expect(rodar(a, inimigo(9, 0))).toEqual([]);
        expect(rodar(a, inimigo(2, 2))).toEqual([{ nome: 'Goblin', como: 'entrou' }]);
    });
    it('troca de cena nao conta', () => {
        const a = new Map([['Goblin', 'c2,9,0,0']]);
        expect(rodar(a, inimigo(1, 0))).toEqual([]);
    });
    it('sair da cena e voltar conta como primeira vista', () => {
        const a = new Map();
        rodar(a, inimigo(1, 0));
        rodar(a, inimigo(1, 0, { posicao: { x: 1, y: 0, cenaId: 'c2' } }));
        expect(a.has('Goblin')).toBe(false);
        expect(rodar(a, inimigo(2, 0))).toEqual([]);
    });
    it.each([
        ['aliado (jogador)', () => ficha(2, 0), {}],
        ['derrotado', () => inimigo(2, 0, { vida: { atual: 0 } }), {}],
        ['fora da iniciativa', () => inimigo(2, 0, { iniciativa: 0 }), {}],
        ['token oculto', () => inimigo(2, 0), { ocultos: ['Goblin'] }],
        ['dono fora da iniciativa', () => inimigo(2, 0), { d: dono({ iniciativa: 0 }) }],
    ])('%s nao conta', (_n, g, opts) => {
        const a = new Map();
        rodar(a, inimigo(1, 0), opts);
        expect(rodar(a, g(), opts)).toEqual([]);
    });
});
