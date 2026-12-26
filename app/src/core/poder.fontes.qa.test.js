import { describe, it, expect } from 'vitest';
import { getGlobalMultipliers, getPoderDiretoMultiplier } from './poder.js';

const ef = (propriedade, valor) => ({ atributo: 'poder_direto', propriedade, valor });
const ficha = () => ({
    dano: { mBase: 2, mGeral: 3, mFormas: 4, mAbsoluto: 5, mUnico: '2, 3,abc,-1,0', mPotencial: 2 },
    vida: { mFormas: 3 },
    inventario: [{ nome: 'E', equipado: true, bonusTipo: 'mult_dano', bonusValor: 4, efeitosPassivos: [ef('mabs', 1)] }],
    ataquesElementais: [{ nome: 'T', equipado: true, bonusTipo: 'mult_dano', bonusValor: 2 }],
    passivas: [{ nome: 'v', ativo: true, desc: 'MBASE: 1 MGERAL: 2 MFORMAS: 1 MABS: 1 MUNICO: 1,5' }],
    poderes: [{ nome: 'Ki', ativa: true, efeitos: [ef('mgeral', 4), ef('munico', 3)] }, { nome: 'Off', ativa: false, efeitos: [ef('mgeral', 100)], efeitosPassivos: [ef('mformas', 2)] }],
    seresSelados: [{ nome: 'K', ativo: true, efeitos: [ef('mbase', 2)] }],
    ganhosPermanentes: { poderCalculado: 0.5, fatorPoder: 2 },
    ganhosCombate: { poderCalculado: 0.25, fatorPoder: 1.5 },
});
const soma = (o) => Object.values(o).reduce((a, v) => a + v, 0);

describe('getGlobalMultipliers — fontes', () => {
    it('números esperados (calculados à mão)', () => {
        const g = getGlobalMultipliers(ficha());
        expect(g.finalB).toBe(1 + 2 + 1);
        expect(g.finalG).toBe(1 + 3 + 2 + 0.5 + 0.25);
        expect(g.finalF).toBe(1 + 3 + 2 + 1);
        expect(g.finalA).toBe(1 + 5 + 1);
        expect(g.finalP).toBe(2);
        expect(g.finalUni).toBe(2 * 3 * 4 * 2 * 1.5);
        expect(g.totalDano).toBeCloseTo(4 * 6.75 * 7 * 2 * 3);
    });
    it('1 + Σ fontes = final e produto de fontesUnico = finalUni', () => {
        const g = getGlobalMultipliers(ficha());
        expect(1 + soma(g.fontes.MBASE)).toBeCloseTo(g.finalB);
        expect(1 + soma(g.fontes.MGERAL)).toBeCloseTo(g.finalG);
        expect(1 + soma(g.fontes.MFORMAS)).toBeCloseTo(g.finalF);
        expect(1 + soma(g.fontes.MABS)).toBeCloseTo(g.finalA);
        expect(g.fontesUnico.reduce((a, f) => a * f.valor, 1)).toBeCloseTo(g.finalUni);
        expect(g.fontesUnico.map(f => f.nome)).toEqual(['Ficha_Manual', 'Ficha_Manual', 'Item: E', 'Técnica: T', 'V']);
    });
    it('ficha vazia: grupos vazios e neutros', () => {
        const g = getGlobalMultipliers({});
        expect(g.fontes).toEqual({ MBASE: {}, MGERAL: {}, MFORMAS: {}, MABS: {} });
        expect(g.fontesUnico).toEqual([]);
        expect(g.totalDano).toBe(1);
    });
    it('mexer nas fontes devolvidas não contamina a chamada seguinte', () => {
        const f = ficha();
        const a = getGlobalMultipliers(f);
        a.fontes.MGERAL.Ficha_Manual = 999; a.fontesUnico.push({ nome: 'x', valor: 9 });
        const b = getGlobalMultipliers(f);
        expect(b.fontes.MGERAL.Ficha_Manual).toBe(3);
        expect(b.fontesUnico).toHaveLength(5);
    });
    it('ficha null devolve neutros', () => {
        expect(getGlobalMultipliers(null)).toMatchObject({ finalB: 1, finalG: 1, finalF: 1, finalA: 1, finalP: 1, finalUni: 1, totalDano: 1 });
    });
});

describe('getPoderDiretoMultiplier — coletor opcional', () => {
    it('mesmo valor com e sem array, e o array recebe os efeitos', () => {
        const fontes = [];
        const sem = getPoderDiretoMultiplier(ficha());
        const com = getPoderDiretoMultiplier(ficha(), fontes);
        expect(com).toBe(sem);
        expect(sem).toBe(2 * 4 * 2 * 1 * 3); // mbase 2, mgeral 4, mformas 2, mabs 1, munico 3
        expect(fontes).toEqual([
            { nome: 'Poder: Ki', propriedade: 'mgeral', valor: 4 },
            { nome: 'Poder: Ki', propriedade: 'munico', valor: 3 },
            { nome: 'Poder: Off', propriedade: 'mformas', valor: 2 },
            { nome: 'Pacto: K', propriedade: 'mbase', valor: 2 },
            { nome: 'Item: E', propriedade: 'mabs', valor: 1 },
        ]);
    });
    it('não coleta o que não entra (valor inválido, munico <= 0, propriedade desconhecida)', () => {
        const fontes = [];
        expect(getPoderDiretoMultiplier({ poderes: [{ ativa: true, efeitos: [ef('mgeral', 'x'), ef('munico', 0), ef('base', 5)] }] }, fontes)).toBe(1);
        expect(fontes).toEqual([]);
    });
    it('Entropia ativa aparece como fonte', () => {
        const fontes = [];
        const f = { entropias: [{ id: 'a', nome: 'Caos', ativa: true, efeitos: [ef('mgeral', 2)] }] };
        expect(getPoderDiretoMultiplier(f, fontes)).toBe(2);
        expect(fontes[0]).toMatchObject({ propriedade: 'mgeral', valor: 2 });
    });
    it('ficha null = 1', () => expect(getPoderDiretoMultiplier(null, [])).toBe(1));
});
