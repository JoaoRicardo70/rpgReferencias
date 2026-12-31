import { describe, it, expect, beforeAll } from 'vitest';
import { calcularReducao } from './engine';
import { getVitalMxDisplay } from './vitals';
import { registrarEstadosDaMesa } from './condicoes';

// QA - estados que encarecem a defesa aumentam o gasto, nunca o Escudo.
beforeAll(() => { registrarEstadosDaMesa({ cond_circuito: { nome: 'Circuito', mecanica: { custoMais: 40, custoMaisEnergia: 'mana' } } }); });

const KEYS = ['mana', 'aura', 'chakra'];
const c = (id, stacks = 1, forca) => ({ id, stacks, ...(forca ? { forca } : {}) });
const ficha = (condicoes, extra = {}) => {
    const f = { forca: { base: 1000000 }, destreza: { base: 1000000 }, ...(condicoes ? { condicoes } : {}) };
    KEYS.forEach(k => { f[k] = { base: 1000000, nome: k }; });
    KEYS.forEach(k => { f[k].atual = getVitalMxDisplay(k, f); Object.assign(f[k], extra[k] || {}); });
    return f;
};
const rodar = (f, energiaKey = 'mana', perc = 10, itens = []) => calcularReducao({ energiaKey, perc, multBase: 2, minhaFicha: f, itensEquipados: itens, rE: null });
const gasto = (r) => r.drenos.reduce((s, d) => s + d.valor, 0);
const escudo = (r) => [r.escudoReduzido, r.vitalidade];

describe('calcularReducao: Escudo nao cresce com estados', () => {
    const max = () => getVitalMxDisplay('mana', ficha());

    it('sem estados: gasto = percentual do maximo e escudo = investido x multiplicador', () => {
        const r = rodar(ficha());
        const investido = Math.floor(max() * 0.1);
        expect(gasto(r)).toBe(investido);
        const total = investido * 2;
        const pVit = Math.max(0, String(total).length - 8);
        expect(escudo(r)).toEqual([pVit ? Math.floor(total / 10 ** pVit) : total, pVit]);
    });

    it.each([
        ['queimado 1', [c('queimado', 1)]],
        ['queimado 5', [c('queimado', 5)]],
        ['sangrando 3', [c('sangrando', 3)]],
        ['queimado + sangrando', [c('queimado', 2), c('sangrando', 2)]],
        ['queimado forte', [c('queimado', 2, 2)]],
        ['dilacerante', [c('dilacerante', 3)]],
        ['dolorido', [c('dolorido', 3)]],
        ['condicao da mesa com custoMais', [c('cond_circuito', 2)]],
    ])('%s: gasta mais e o Escudo fica igual', (_n, conds) => {
        const limpo = rodar(ficha());
        const r = rodar(ficha(conds));
        expect(gasto(r)).toBeGreaterThan(gasto(limpo));
        expect(escudo(r)).toEqual(escudo(limpo));
    });

    it('o texto do detalhe mostra o gasto real (encarecido)', () => {
        const r = rodar(ficha([c('queimado', 2)]));
        expect(r.detalhe).toContain(`Gasto: ${gasto(r).toLocaleString('pt-BR')}`);
    });

    it('reducao de custo diminui o gasto e nao muda o Escudo, com e sem estado', () => {
        const red = { mana: { reducaoCusto: 50 } };
        const limpo = rodar(ficha());
        const r1 = rodar(ficha(null, red));
        expect(gasto(r1)).toBeLessThan(gasto(limpo));
        expect(escudo(r1)).toEqual(escudo(limpo));
        const r2 = rodar(ficha([c('queimado', 3)], red));
        expect(gasto(r2)).toBeGreaterThan(gasto(r1));
        expect(escudo(r2)).toEqual(escudo(limpo));
    });

    it('reducao de 100%: gasta 0 e mantem o Escudo', () => {
        const r = rodar(ficha([c('queimado', 3)], { mana: { reducaoCusto: 100 } }));
        expect(gasto(r)).toBe(0);
        expect(escudo(r)).toEqual(escudo(rodar(ficha())));
    });

    it("energiaKey 'poder': tres drenos encarecidos e Escudo igual", () => {
        const limpo = rodar(ficha(), 'poder');
        const r = rodar(ficha([c('sangrando', 3), c('queimado', 1)]), 'poder');
        expect(r.drenos.map(d => d.key)).toEqual(KEYS);
        r.drenos.forEach((d, i) => expect(d.valor).toBeGreaterThan(limpo.drenos[i].valor));
        expect(escudo(r)).toEqual(escudo(limpo));
    });

    it('perc 0 nao gasta nem gera Escudo', () => {
        const r = rodar(ficha([c('queimado', 3)]), 'mana', 0);
        expect(gasto(r)).toBe(0);
        expect(r.escudoReduzido).toBe(0);
    });

    it('energia que cobre o custo normal mas nao o encarecido: erro', () => {
        const atual = Math.floor(max() * 0.1);
        expect(rodar(ficha(null, { mana: { atual } })).erro).toBeUndefined();
        expect(rodar(ficha([c('queimado', 1)], { mana: { atual } }))).toEqual({ erro: 'Sem energia!' });
    });

    it("'poder': basta uma das tres sem saldo para o custo encarecido", () => {
        const atual = Math.floor(max() * 0.1);
        expect(rodar(ficha([c('queimado', 1)], { chakra: { atual } }), 'poder').erro).toBe('Sem energia!');
    });
});
