import { describe, it, expect } from 'vitest';
import { energiasDeclaradas, elementosInatosDaFicha } from './energiasDaFicha';
import { montarHabilidadesDoGolpe } from './configGolpe';
import { calcularDano } from './engine';
import { energiasDoGolpe } from './identificacao';

const stat = (atual, base = 1000000) => ({ base, atual, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1 });
const ficha = (extra = {}) => ({
    vida: stat(1000000), mana: stat(1000000), aura: stat(1000000), chakra: stat(1000000), corpo: stat(1000000), forca: stat(100), inteligencia: stat(100),
    poderes: [], inventario: [], passivas: [], ataquesElementais: [], hierarquia: {}, ...extra,
});
const poder = (o = {}) => ({ id: 'p1', nome: 'P', ativa: true, custoPercentual: 10, energiaCombustao: 'aura', dadosQtd: 1, dadosFaces: 6, ...o });
const tec = (o = {}) => ({ id: 't1', nome: 'T', equipado: true, custoValor: 10, energiaCombustao: 'chakra', elemento: 'Fogo', dadosExtraQtd: 1, dadosExtraFaces: 6, ...o });
const arma = { id: 'a1', nome: 'E', tipo: 'arma', equipado: true, armaTipo: 'espada', dadosQtd: 1, dadosFaces: 6 };
const ord = (a) => [...a].sort();

const doDano = (f) => {
    const poderes = f.poderes.filter(p => p && p.ativa);
    const magias = f.ataquesElementais.filter(m => m && m.equipado && m.tipoMecanica !== 'suporte');
    const skillCfg = {};
    [...poderes, ...magias].forEach(x => { skillCfg[x.id] = { energiaCombustao: x.energiaCombustao || 'mana', comoPoder: !!x.comoPoder, percComoPoder: x.percComoPoder, ...(x.percCusto !== undefined && { percCusto: x.percCusto }) }; });
    const configHabilidades = montarHabilidadesDoGolpe({ ficha: f, poderes, magias, skillCfg });
    const cfg = f.ataqueConfig || {};
    const r = calcularDano({ minhaFicha: f, configArma: { energiaCombustao: cfg.armaEnergiaCombustao || 'mana', percEnergia: cfg.armaPercEnergia || 0 }, configHabilidades, itensEquipados: f.inventario.filter(i => i.equipado) });
    expect(r.erro).toBeUndefined();
    return ord(energiasDoGolpe(r.drenos, r.custosPoder));
};
const confere = (f, esperado) => { expect(ord(energiasDeclaradas(f))).toEqual(ord(esperado)); expect(doDano(f)).toEqual(ord(esperado)); };

describe('energiasDeclaradas x calcularDano', () => {
    it('ficha vazia / nula / listas invalidas', () => {
        expect(energiasDeclaradas(null)).toEqual([]);
        expect(energiasDeclaradas(undefined)).toEqual([]);
        expect(energiasDeclaradas('x')).toEqual([]);
        expect(energiasDeclaradas({})).toEqual([]);
        expect(energiasDeclaradas({ poderes: null, ataquesElementais: { a: tec() }, inventario: 'x' })).toEqual([]);
        expect(energiasDeclaradas({ poderes: [null], ataquesElementais: [null], inventario: [null], ataqueConfig: { armaPercEnergia: 5 } })).toEqual([]);
        confere(ficha({ poderes: [poder({ custoPercentual: 0 })] }), []);
    });
    it('custo normal de Habilidade e Tecnica', () => confere(ficha({ poderes: [poder()], ataquesElementais: [tec()] }), ['aura', 'chakra']));
    it('energia omitida vale mana', () => confere(ficha({ poderes: [poder({ energiaCombustao: undefined })] }), ['mana']));
    it('desligado, desequipado, suporte e custo 0 nao contam', () => confere(ficha({ poderes: [poder({ ativa: false }), poder({ id: 'p2', custoPercentual: 0 })], ataquesElementais: [tec({ equipado: false }), tec({ id: 't2', tipoMecanica: 'suporte' })] }), []));
    it('conjurado como Poder: as tres energias', () => confere(ficha({ combate: { conjuraComoPoder: true }, poderes: [poder({ comoPoder: true, energiaCombustao: 'corpo' })] }), ['mana', 'aura', 'chakra']));
    it('comoPoder sem a capacidade liberada paga normal', () => confere(ficha({ poderes: [poder({ comoPoder: true })] }), ['aura']));
    it('semComoPoder paga normal', () => confere(ficha({ combate: { conjuraComoPoder: true }, poderes: [poder({ comoPoder: true, semComoPoder: true })] }), ['aura']));
    it('elemental inato em Tecnica: as tres energias', () => confere(ficha({ hierarquia: { poder: true, poderVertente: 'Elemental', poderElemento: 'Fogo' }, ataquesElementais: [tec({ energiaCombustao: 'corpo' })] }), ['mana', 'aura', 'chakra']));
    it('inato com custo escolhido acima do minimo soma a energia da fonte', () => confere(ficha({ hierarquia: { infinity: true, infinityVertente: 'Elemental', infinityElemento: 'fogo' }, ataquesElementais: [tec({ energiaCombustao: 'corpo', custoValorMax: 30, percCusto: 20 })] }), ['mana', 'aura', 'chakra', 'corpo']));
    it('custo minimo 0 com custo escolhido acima', () => confere(ficha({ poderes: [poder({ custoPercentual: 0, custoPercentualMax: 20, percCusto: 5 })] }), ['aura']));
    it('percCusto invalido vale o minimo', () => confere(ficha({ poderes: [poder({ custoPercentual: 0, custoPercentualMax: 20, percCusto: 'abc' })] }), []));
    it('arma com energia', () => confere(ficha({ inventario: [arma], ataqueConfig: { armaPercEnergia: 10, armaEnergiaCombustao: 'corpo' } }), ['corpo']));
    it('energia de arma sem arma equipada nao conta', () => confere(ficha({ poderes: [poder({ custoPercentual: 0 })], inventario: [{ ...arma, equipado: false }], ataqueConfig: { armaPercEnergia: 10 } }), []));
    it('Tecnica anulada nao entra no golpe: a energia dela nao deve contar (como no calcularDano)', () => {
        const f = ficha({ ataquesElementais: [tec()], anulacoes: [{ id: 'an1', fonte: 'Vilao', ref: { campo: 'ataquesElementais', id: 't1' } }] });
        expect(energiasDeclaradas(f)).toEqual([]);
    });
    it('Habilidade anulada: a energia dela nao deve contar', () => {
        const f = ficha({ poderes: [poder()], anulacoes: [{ id: 'an1', fonte: 'Vilao', ref: { campo: 'poderes', id: 'p1' } }] });
        expect(energiasDeclaradas(f)).toEqual([]);
    });
    it('elementosInatosDaFicha com dados invalidos', () => {
        expect(elementosInatosDaFicha(null)).toEqual([]);
        expect(elementosInatosDaFicha({ poderes: {}, hierarquia: null })).toEqual([]);
        expect(elementosInatosDaFicha({ poderes: [{ ativa: true, vertente: 'Elemental', elemento: ' Gelo ' }] })).toEqual(['gelo']);
    });
});
