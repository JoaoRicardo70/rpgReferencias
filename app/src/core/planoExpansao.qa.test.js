import { describe, it, expect } from 'vitest';
import { planoDe, emPlanosDiferentes, motivoOutroPlano, chavesDePlanosAbertos } from './planoExpansao';

const fp = (chave, extra = {}) => ({ combate: { planoExpansao: chave === null ? undefined : { chave, dono: 'Vilao', nome: 'Alma', ...extra } } });
const sem = () => ({ combate: {} });

describe('planoDe', () => {
    it('devolve a chave da marca', () => { expect(planoDe(fp('e1|5'))).toBe('e1|5'); });
    it('vazio sem marca, sem combate, sem ficha', () => {
        expect(planoDe(sem())).toBe('');
        expect(planoDe({})).toBe('');
        expect(planoDe(null)).toBe('');
        expect(planoDe(undefined)).toBe('');
    });
    it('marca invalida (nao objeto / sem chave) vira vazio', () => {
        expect(planoDe({ combate: { planoExpansao: 'x' } })).toBe('');
        expect(planoDe({ combate: { planoExpansao: {} } })).toBe('');
        expect(planoDe({ combate: { planoExpansao: { chave: '' } } })).toBe('');
        expect(planoDe({ combate: { planoExpansao: null } })).toBe('');
    });
    it('marca velha e ignorada quando a chave nao esta em chavesValidas', () => {
        expect(planoDe(fp('e1|5'), new Set(['outra']))).toBe('');
        expect(planoDe(fp('e1|5'), new Set())).toBe('');
        expect(planoDe(fp('e1|5'), new Set(['e1|5']))).toBe('e1|5');
    });
    it('chave numerica vira texto', () => { expect(planoDe({ combate: { planoExpansao: { chave: 7 } } })).toBe('7'); });
});

describe('emPlanosDiferentes', () => {
    it('vazio x vazio e igual', () => { expect(emPlanosDiferentes(sem(), sem())).toBe(false); });
    it('mesmo plano: false', () => { expect(emPlanosDiferentes(fp('a'), fp('a'))).toBe(false); });
    it('plano x fora: true nos dois sentidos', () => {
        expect(emPlanosDiferentes(fp('a'), sem())).toBe(true);
        expect(emPlanosDiferentes(sem(), fp('a'))).toBe(true);
    });
    it('dois planos distintos: true', () => { expect(emPlanosDiferentes(fp('a'), fp('b'))).toBe(true); });
    it('ficha ausente: false', () => {
        expect(emPlanosDiferentes(null, fp('a'))).toBe(false);
        expect(emPlanosDiferentes(fp('a'), undefined)).toBe(false);
    });
    it('marca velha nos dois lados nao separa', () => {
        expect(emPlanosDiferentes(fp('a'), sem(), new Set())).toBe(false);
        expect(emPlanosDiferentes(fp('a'), fp('b'), new Set())).toBe(false);
        expect(emPlanosDiferentes(fp('a'), sem(), new Set(['a']))).toBe(true);
    });
});

describe('motivoOutroPlano', () => {
    it('null quando mesmo plano ou ambos fora', () => {
        expect(motivoOutroPlano(fp('a'), fp('a'))).toBeNull();
        expect(motivoOutroPlano(sem(), sem())).toBeNull();
        expect(motivoOutroPlano(null, fp('a'))).toBeNull();
    });
    it('ator dentro: texto "Você está no plano" com nome e dono', () => {
        const t = motivoOutroPlano(fp('a'), sem());
        expect(t).toMatch(/Você está no plano da Expansão Alma \(Vilao\)/);
        expect(t).toMatch(/só alcança quem está lá dentro/);
    });
    it('alvo dentro: texto "O alvo está no plano"', () => {
        const t = motivoOutroPlano(sem(), fp('a'));
        expect(t).toMatch(/O alvo está no plano da Expansão Alma \(Vilao\)/);
        expect(t).toMatch(/quem está fora não o alcança/);
    });
    it('ator em um plano e alvo em outro: usa o texto do ator', () => {
        expect(motivoOutroPlano(fp('a'), fp('b', { nome: 'Outra' }))).toMatch(/Você está no plano da Expansão Alma/);
    });
    it('marca sem nome/dono: texto generico', () => {
        const f = { combate: { planoExpansao: { chave: 'a' } } };
        expect(motivoOutroPlano(f, sem())).toMatch(/plano de uma Expansão:/);
        const g = { combate: { planoExpansao: { chave: 'a', nome: 'X' } } };
        expect(motivoOutroPlano(g, sem())).toMatch(/da Expansão X:/);
    });
    it('marca velha: sem motivo', () => {
        expect(motivoOutroPlano(fp('a'), sem(), new Set())).toBeNull();
    });
});

describe('chavesDePlanosAbertos', () => {
    const p = (extra) => ({ id: 'e', categoria: 'expansao', ativa: true, expansaoAtiva: { plano: 'k1' }, ...extra });
    it('so conta itens ativa com expansaoAtiva.plano', () => {
        const v = chavesDePlanosAbertos({
            Vilao: { poderes: [p()] },
            Chefe: { poderes: [p({ ativa: false, expansaoAtiva: { plano: 'k2' } })] },
            Heroi: { poderes: [p({ expansaoAtiva: { cenaId: 'c1' } })] },
            Aliado: { poderes: [p({ expansaoAtiva: undefined }), p({ expansaoAtiva: { plano: 'k3' } })] },
        });
        expect([...v].sort()).toEqual(['k1', 'k3']);
    });
    it('tolera fichas nulas, sem poderes e entrada vazia', () => {
        expect(chavesDePlanosAbertos({ A: null, B: {}, C: { poderes: 'x' }, D: { poderes: [null] } }).size).toBe(0);
        expect(chavesDePlanosAbertos(null).size).toBe(0);
        expect(chavesDePlanosAbertos(undefined).size).toBe(0);
    });
    it('cache pela referencia: mesma entrada devolve o mesmo Set; nova entrada recalcula', () => {
        const f = { Vilao: { poderes: [p()] } };
        expect(chavesDePlanosAbertos(f)).toBe(chavesDePlanosAbertos(f));
        const g = { Vilao: { poderes: [p({ expansaoAtiva: { plano: 'zz' } })] } };
        expect([...chavesDePlanosAbertos(g)]).toEqual(['zz']);
    });
});
