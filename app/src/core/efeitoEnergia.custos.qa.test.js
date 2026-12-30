import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { registrarEstadosDaMesa } from './condicoes';
import { calcularDano, calcularReducao } from './engine';
import { calcularCustosPorTurno, cobrarCustoDeAtivacao } from './custoPorTurno';
import { custoDoReflexo } from './reflexo';
import { planejarUsoSuporte } from '../services/suporte';
import { getVitalMxDisplay, getTetoExibidoComFator, FATOR_EXIBICAO_VITAIS } from './vitals';

// QA - condição que encarece a energia (custoMais) em todos os gastos.
beforeAll(() => { registrarEstadosDaMesa({ cond_circuito: { nome: 'Circuito Elétrico', mecanica: { custoMais: 40, custoMaisEnergia: 'mana' } } }); vi.spyOn(Math, 'random').mockReturnValue(0.5); });
afterAll(() => { registrarEstadosDaMesa({}); vi.restoreAllMocks(); });

const stat = (extra = {}) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: 1e9, reducaoCusto: 0, regeneracao: 0, ...extra });
const condicao = [{ id: 'cond_circuito', stacks: 1 }];
const ficha = (com, extra = {}) => ({ forca: stat(), mana: stat(), aura: stat(), dano: { base: 0, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mPotencial: 1, mUnico: '1.0' }, poderes: [], inventario: [], ataquesElementais: [], ...(com ? { condicoes: condicao } : {}), ...extra });
const tecnica = (energia) => ({ id: 't', nome: 'Golpe', dadosQtd: 2, dadosFaces: 10, custoPercentual: 10, statusUsados: ['forca'], energiaCombustao: energia, efeitos: [] });
const golpe = (com, energia = 'mana') => calcularDano({ minhaFicha: ficha(com), configArma: { statusUsados: [], energiaCombustao: 'mana', percEnergia: 0 }, configHabilidades: [tecnica(energia)], itensEquipados: [] });

describe('golpe (calcularDano)', () => {
    it('drena 40% a mais; dano e Poder do custo não mudam', () => {
        const sem = golpe(false);
        const com = golpe(true);
        expect(sem.drenos[0].valor).toBeGreaterThan(0);
        expect(com.drenos[0].valor).toBe(Math.floor(sem.drenos[0].valor * 1.4));
        expect(com.dano).toBe(sem.dano);
        expect(com.custosPoder).toEqual(sem.custosPoder);
    });
    it('outra energia não encarece', () => expect(golpe(true, 'aura').drenos).toEqual(golpe(false, 'aura').drenos));
    it('sem saldo para o custo encarecido o golpe é recusado', () => {
        const preco = golpe(false).drenos[0].valor;
        const r = calcularDano({ minhaFicha: ficha(true, { mana: stat({ atual: preco }) }), configArma: { statusUsados: [], percEnergia: 0 }, configHabilidades: [tecnica('mana')], itensEquipados: [] });
        expect(r.erro).toContain('MANA');
    });
});

describe('escudo (calcularReducao)', () => {
    const escudo = (com) => calcularReducao({ energiaKey: 'mana', perc: 10, multBase: 1, minhaFicha: ficha(com), itensEquipados: [], rE: 1 });
    it('cobra 40% a mais sem aumentar o escudo', () => {
        const sem = escudo(false);
        const com = escudo(true);
        expect(sem.erro).toBeUndefined();
        expect(com.drenos[0].valor).toBe(Math.floor(sem.drenos[0].valor * 1.4));
        const limpo = ({ drenos, ...r }) => ({ total: r.total, escudoReduzido: r.escudoReduzido });
        expect(limpo(com)).toEqual(limpo(sem));
    });
});

describe('custo por turno e ativação', () => {
    const poder = { id: 'p', nome: 'Aura Viva', ativa: true, custoPorTurno: { energia: 'mana', valor: 10, modo: 'fixo' } };
    it('por turno', () => {
        const bruto = (com) => calcularCustosPorTurno(ficha(com, { poderes: [poder] })).gastos[0].bruto;
        expect(bruto(false)).toBe(10 * FATOR_EXIBICAO_VITAIS);
        expect(bruto(true)).toBeCloseTo(14 * FATOR_EXIBICAO_VITAIS);
    });
    it('por turno sem saldo para o valor encarecido desliga', () => {
        const r = calcularCustosPorTurno(ficha(true, { poderes: [poder], mana: stat({ atual: 12 * FATOR_EXIBICAO_VITAIS }) }));
        expect(r.gastos).toEqual([]);
        expect(r.desligar).toHaveLength(1);
    });
    it('na ativação', () => {
        const f = ficha(true, { mana: stat({ atual: 100 * FATOR_EXIBICAO_VITAIS }) });
        expect(cobrarCustoDeAtivacao(f, { ...poder, cobrarAoAtivar: true }).ok).toBe(true);
        expect(f.mana.atual).toBeCloseTo(86 * FATOR_EXIBICAO_VITAIS);
    });
});

describe('reflexo e suporte', () => {
    const item = (custoModo) => ({ reflexo: { energia: 'mana', custoModo, custoPercentual: 10, comoPoder: false } });
    it('reflexo com custo fixo e "igual"', () => {
        const mx = getVitalMxDisplay('mana', ficha(false));
        expect(custoDoReflexo(ficha(false), item('fixo')).valor).toBe(Math.floor(mx * 0.1));
        expect(custoDoReflexo(ficha(true), item('fixo')).valor).toBe(Math.floor(mx * 0.1 * 1.4));
        expect(custoDoReflexo(ficha(true), item('igual'), 100).valor).toBe(140);
        expect(custoDoReflexo(ficha(true), item('igual'), undefined).valor).toBe(0);
    });
    it('suporte', () => {
        const usar = (com) => planejarUsoSuporte({ item: { id: 'i', nome: 'Benção', suporte: { modo: 'uso', custoPercentual: 10, energia: 'mana', buffs: [{ atributo: 'forca', propriedade: 'base', valor: 1 }], alvos: 'aliados' } }, meuNome: 'Heroi', fichas: { Heroi: ficha(com), Aliado: ficha(false) }, aliados: ['Aliado'] });
        const mx = getVitalMxDisplay('mana', ficha(false));
        expect(usar(false).custo.valor).toBe(Math.floor(mx * 0.1));
        expect(usar(true).custo.valor).toBe(Math.floor(mx * 0.1 * 1.4));
        expect(getTetoExibidoComFator('mana', ficha(true))).toBe(getTetoExibidoComFator('mana', ficha(false)));
    });
});
