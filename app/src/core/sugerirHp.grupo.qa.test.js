// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { combinarAtacantes, sugerirHp, sugerirVida, simularDanoMedio } from './sugerirHp';

const stat = (base) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 });
const ficha = (extra = {}) => ({ vida: { ...stat(1000000), atual: 1000000 }, forca: stat(100000), poderes: [], inventario: [], passivas: [], ataquesElementais: [], combate: {}, dominios: {}, ataqueConfig: {}, ...extra });
const arma = { id: 'a1', nome: 'Espada', tipo: 'arma', equipado: true, dadosQtd: 1000, dadosFaces: 1 };

const valores = (v, poderNpc = 7) => ({ esperado: v, semCritico: v, critico: v * 2, fatal: v * 4, poderNpc });
const fixo = (v) => ({ ...valores(v), avaliar: vi.fn((npc) => valores(v * (npc?.fator ?? 1), npc?.poder ?? 7)) });

describe('combinarAtacantes (QA)', () => {
    it('mantém a ordem e devolve nome, ataques e os danos de cada um', () => {
        const t = combinarAtacantes([
            { nome: 'Ana', dano: fixo(100), ataques: 3, taxaAcertoPct: 100 },
            { nome: 'Bia', dano: fixo(10), ataques: 2.5, taxaAcertoPct: '40' },
        ], {});
        expect(t.partes).toEqual([
            { nome: 'Ana', ataques: 3, semCritico: 100, critico: 200, fatal: 400, esperado: 100, total: 300 },
            { nome: 'Bia', ataques: 2.5, semCritico: 10, critico: 20, fatal: 40, esperado: 10, total: 10 },
        ]);
        expect(t.esperado).toBe(310);
    });
    it('atacante sem dano e atacante com 0% de acerto somam zero', () => {
        const t = combinarAtacantes([
            { nome: 'Nada', dano: fixo(0), ataques: 10, taxaAcertoPct: 100 },
            { nome: 'Erra', dano: fixo(500), ataques: 10, taxaAcertoPct: 0 },
            { nome: 'Parado', dano: fixo(500), ataques: 0, taxaAcertoPct: 100 },
        ], {});
        expect(t.partes.map(x => x.total)).toEqual([0, 0, 0]);
        expect(t.esperado).toBe(0);
    });
    it('limita a taxa de acerto a 0..100 e trata texto inválido como zero', () => {
        const t = combinarAtacantes([
            { nome: 'A', dano: fixo(100), ataques: 1, taxaAcertoPct: 250 },
            { nome: 'B', dano: fixo(100), ataques: 1, taxaAcertoPct: -5 },
            { nome: 'C', dano: fixo(100), ataques: 'x', taxaAcertoPct: 100 },
            { nome: 'D', dano: fixo(100), ataques: 1, taxaAcertoPct: '' },
        ], {});
        expect(t.partes.map(x => x.total)).toEqual([100, 0, 0, 0]);
    });
    it('avaliar reaplica cada dano na ficha nova do NPC e usa o Poder novo', () => {
        const a = fixo(100);
        const t = combinarAtacantes([{ nome: 'A', dano: a, ataques: 2, taxaAcertoPct: 100 }], {});
        const npcNovo = { fator: 0.5, poder: 99 };
        const r = t.avaliar(npcNovo);
        expect(a.avaliar).toHaveBeenLastCalledWith(npcNovo);
        expect(r.esperado).toBe(100);
        expect(r.poderNpc).toBe(99);
        expect(t.esperado).toBe(200);
    });
    it('ignora entradas vazias ou sem dano; sem NPC usa os valores já simulados', () => {
        const a = fixo(100);
        const t = combinarAtacantes([null, { nome: 'X' }, { nome: 'A', dano: a, ataques: 1, taxaAcertoPct: 100 }], null);
        expect(t.partes.map(x => x.nome)).toEqual(['A']);
        expect(t.esperado).toBe(100);
        expect(a.avaliar).not.toHaveBeenCalled();
        expect(combinarAtacantes(undefined, null)).toMatchObject({ partes: [], esperado: 0, poderNpc: 0 });
    });
    it('com fichas reais: o total é a soma das partes e a Vida sugerida aguenta o total já com o Poder novo', () => {
        const npc = ficha({ isNPC: true });
        const lista = ['A', 'B', 'C'].map((nome, i) => ({ nome, ataques: 10 + i, taxaAcertoPct: 75, dano: simularDanoMedio({ atacante: ficha({ inventario: [arma] }), nomeNpc: 'Chefe', npc, divisorPoderMesa: 1 }) }));
        const total = combinarAtacantes(lista, npc);
        expect(total.esperado).toBe(total.partes.reduce((s, x) => s + x.total, 0));
        total.partes.forEach((x, i) => expect(x.total).toBe(sugerirHp({ ataques: lista[i].ataques, taxaAcertoPct: 75, danoEsperado: x.esperado })));
        const vida = sugerirVida({ dano: total, npc, ataques: 1, taxaAcertoPct: 100 });
        expect(vida.erro).toBeUndefined();
        expect(vida.hp).toBeGreaterThanOrEqual(vida.precisa);
        expect(vida.precisa).toBe(vida.danoNovo.partes.reduce((s, x) => s + x.total, 0));
    });
    it('grupo em que ninguém acerta: sugerirVida devolve 0', () => {
        const total = combinarAtacantes([{ nome: 'A', dano: fixo(100), ataques: 10, taxaAcertoPct: 0 }], null);
        expect(sugerirVida({ dano: total, npc: ficha({ isNPC: true }), ataques: 1, taxaAcertoPct: 100 })).toEqual({ hp: 0 });
    });
});
