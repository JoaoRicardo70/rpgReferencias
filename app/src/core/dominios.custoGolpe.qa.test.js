// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { montarHabilidadesDoGolpe } from './configGolpe';
import { calcularDano } from './engine';
import { energiasDeclaradas } from './energiasDaFicha';
import { energiasDoGolpe } from './identificacao';
import { slotsDaAba } from './hotbar3D';

// QA — o Domínio do elemento barateia o que a Técnica do Grimório DRENA (configGolpe → engine), a energia declarada
// (energiasDaFicha) e o custo mostrado na hotbar 3D. O Poder do golpe continua contando o Custo cheio.

const vital = (base, atual) => ({ base, nome: 'v', atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
const fichaBase = (extra = {}) => ({
    forca: vital(100), destreza: vital(80), inteligencia: vital(100), vida: vital(1000), corpo: vital(500),
    mana: vital(1000, 1e9), aura: vital(1000, 1e9), chakra: vital(1000, 1e9),
    dano: { base: 0, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mPotencial: 1, mUnico: '1.0' },
    poderes: [], inventario: [], passivas: [], ataquesElementais: [], bio: {}, combate: {}, hierarquia: {}, dominios: {}, ...extra,
});
const tec = (o = {}) => ({ id: 't1', nome: 'Bola', equipado: true, elemento: 'Fogo', custoValor: 10, energiaCombustao: 'chakra', dadosExtraQtd: 1, dadosExtraFaces: 6, ...o });
const inatoFogo = { id: 'pi', nome: 'Inato', ativa: true, vertente: 'Elemental', elemento: 'Fogo', custoPercentual: 0 };

const habs = (f, skillCfg = {}) => montarHabilidadesDoGolpe({ ficha: f, magias: f.ataquesElementais, poderes: f.poderes.filter(p => p.ativa), skillCfg });
const dano = (f, skillCfg) => {
    const r = calcularDano({ minhaFicha: f, configArma: { energiaCombustao: 'mana', percEnergia: 0 }, configHabilidades: habs(f, skillCfg), itensEquipados: [] });
    expect(r.erro).toBeUndefined();
    return r;
};
const drenoDe = (r, key) => (r.drenos.find(d => d.key === key) || {}).valor || 0;
const brutoPoder = (r, energia) => r.custosPoder.filter(c => c.energia === energia).reduce((s, c) => s + c.bruto, 0);
const comDominio = (nivel, extra = {}) => fichaBase({ dominios: { Fogo: { nivel, categoria: 'elementos_basicos' } }, ...extra });

describe('configGolpe: fatorCustoDominio na Técnica', () => {
    it('nível 4 → 0,6; Custo cadastrado continua 10', () => {
        const [h] = habs(comDominio(4, { ataquesElementais: [tec()] }));
        expect(h.fatorCustoDominio).toBe(0.6);
        expect(h.custoPercentual).toBe(10);
        expect(h.vertente).toBe('magia');
    });
    it('sem Domínio: sem a propriedade', () => {
        const [h] = habs(fichaBase({ ataquesElementais: [tec()] }));
        expect(h).not.toHaveProperty('fatorCustoDominio');
    });
    it('Absoluto (nível 9): fator 0', () => {
        expect(habs(comDominio(9, { ataquesElementais: [tec()] }))[0].fatorCustoDominio).toBe(0);
    });
    it('elemento inato nunca recebe o fator (já é livre)', () => {
        const [, h] = habs(comDominio(5, { poderes: [inatoFogo], ataquesElementais: [tec()] }));
        expect(h.vertente).toBe('elemental');
        expect(h).not.toHaveProperty('fatorCustoDominio');
    });
    it('fator é do elemento DA magia (Gelo não usa o Domínio de Fogo)', () => {
        const [a, b] = habs(comDominio(6, { ataquesElementais: [tec(), tec({ id: 't2', elemento: 'Gelo' })] }));
        expect(a.fatorCustoDominio).toBe(0.4);
        expect(b).not.toHaveProperty('fatorCustoDominio');
    });
    it('magia sem elemento usa o Domínio de Neutro', () => {
        const [h] = habs(fichaBase({ dominios: { Neutro: { nivel: 3 } }, ataquesElementais: [tec({ elemento: '' })] }));
        expect(h.fatorCustoDominio).toBe(0.7);
    });
    it('elemento do piso da Hierarquia (Infinity Elemental) já é inato: sem fator, segue livre', () => {
        const f = fichaBase({ hierarquia: { infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Fogo' }, ataquesElementais: [tec()] });
        const [h] = habs(f);
        expect(h.vertente).toBe('elemental');
        expect(h).not.toHaveProperty('fatorCustoDominio');
    });
    it('Poderes (Habilidades) não recebem o fator', () => {
        const f = comDominio(5, { poderes: [{ id: 'p1', nome: 'P', ativa: true, elemento: 'Fogo', custoPercentual: 10 }] });
        expect(habs(f)[0]).not.toHaveProperty('fatorCustoDominio');
    });
});

describe('engine: drena custo × fator, Poder do golpe com Custo cheio', () => {
    it('nível 4: dreno de 10% com Domínio = dreno de 6% sem Domínio', () => {
        const comDom = dano(comDominio(4, { ataquesElementais: [tec()] }));
        const seis = dano(fichaBase({ ataquesElementais: [tec({ custoValor: 6 })] }));
        const dez = dano(fichaBase({ ataquesElementais: [tec()] }));
        expect(drenoDe(comDom, 'chakra')).toBeGreaterThan(0);
        expect(drenoDe(comDom, 'chakra')).toBe(drenoDe(seis, 'chakra'));
        expect(drenoDe(comDom, 'chakra')).toBeLessThan(drenoDe(dez, 'chakra'));
        // o Poder do golpe conta os 10% cheios
        expect(brutoPoder(comDom, 'chakra')).toBe(brutoPoder(dez, 'chakra'));
        expect(brutoPoder(comDom, 'chakra')).toBeGreaterThan(brutoPoder(seis, 'chakra'));
    });
    it('nível 9 (Absoluto): não drena nada, mas o Poder continua com o Custo cheio', () => {
        const r = dano(comDominio(9, { ataquesElementais: [tec()] }));
        expect(drenoDe(r, 'chakra')).toBe(0);
        expect(brutoPoder(r, 'chakra')).toBe(brutoPoder(dano(fichaBase({ ataquesElementais: [tec()] })), 'chakra'));
    });
    it('sem energia suficiente para o cheio, mas suficiente para o descontado: conjura', () => {
        const pouca = { chakra: vital(1000, 70) }; // cheio (10%) = 100, descontado (nível 4) = 60
        const semDom = calcularDano({ minhaFicha: fichaBase({ ...pouca, ataquesElementais: [tec()] }), configArma: {}, configHabilidades: habs(fichaBase({ ...pouca, ataquesElementais: [tec()] })), itensEquipados: [] });
        expect(semDom.erro).toMatch(/CHAKRA/);
        const f = comDominio(4, { ...pouca, ataquesElementais: [tec()] });
        expect(dano(f).drenos.find(d => d.key === 'chakra').valor).toBeLessThanOrEqual(70);
    });
    it('fator fora de [0,1] ou não numérico é ignorado/limitado no engine', () => {
        const f = fichaBase({ ataquesElementais: [tec()] });
        const base = habs(f);
        const run = (fator) => calcularDano({ minhaFicha: f, configArma: {}, configHabilidades: base.map(h => ({ ...h, fatorCustoDominio: fator })), itensEquipados: [] });
        const cheio = drenoDe(run(undefined), 'chakra');
        expect(drenoDe(run(5), 'chakra')).toBe(cheio);
        expect(drenoDe(run('0.5'), 'chakra')).toBe(cheio);
        expect(drenoDe(run(NaN), 'chakra')).toBe(cheio);
        expect(drenoDe(run(-1), 'chakra')).toBe(0);
    });
    it('como Poder: nada drena; custo cheio (Reflexo) usa o custo com desconto', () => {
        const liberada = (nivel) => comDominio(nivel, { combate: { conjuraComoPoder: true }, ataquesElementais: [tec({ custoValorMax: 30 })] });
        const cfg = { t1: { comoPoder: true, percComoPoder: 20, energiaCombustao: 'chakra' } };
        const r4 = dano(liberada(4), cfg);
        const r0 = dano(fichaBase({ combate: { conjuraComoPoder: true }, ataquesElementais: [tec({ custoValorMax: 30 })] }), cfg);
        const normal6 = dano(fichaBase({ ataquesElementais: [tec({ custoValor: 6 })] }));
        expect(r4.drenos).toEqual([]);
        expect(r4.custoCheioTotal).toBe(drenoDe(normal6, 'chakra'));
        expect(r4.custoCheioTotal).toBeLessThan(r0.custoCheioTotal);
        expect(dano(liberada(9), cfg).custoCheioTotal).toBe(0);
    });
    it('caminho normal: custoCheioTotal = o que foi drenado (com desconto)', () => {
        const r = dano(comDominio(5, { ataquesElementais: [tec()] }));
        expect(r.custoCheioTotal).toBe(drenoDe(r, 'chakra'));
    });
    it('pagar acima do mínimo: o extra sai cheio (o desconto vale só para o mínimo)', () => {
        const f = comDominio(4, { ataquesElementais: [tec({ custoValorMax: 30 })] });
        const cfg = { t1: { energiaCombustao: 'chakra', percCusto: 20 } };
        const r = dano(f, cfg);
        const so6 = drenoDe(dano(fichaBase({ ataquesElementais: [tec({ custoValor: 6 })] })), 'chakra');
        const so10 = drenoDe(dano(fichaBase({ ataquesElementais: [tec()] })), 'chakra');
        expect(drenoDe(r, 'chakra')).toBe(so6 + so10); // 6% (mínimo com desconto) + 10% extra
    });
});

describe('energiasDaFicha: Técnica com custo zero pelo Domínio', () => {
    it('nível 4: ainda declara a energia', () => {
        expect(energiasDeclaradas(comDominio(4, { ataquesElementais: [tec()] }))).toEqual(['chakra']);
    });
    it('nível 9: continua declarando a energia (o Poder do golpe conta o Custo cheio; Acerto e Dano batem)', () => {
        expect(energiasDeclaradas(comDominio(9, { ataquesElementais: [tec()] }))).toEqual(['chakra']);
    });
    it('nível 9 pagando acima do mínimo: declara', () => {
        expect(energiasDeclaradas(comDominio(9, { ataquesElementais: [tec({ custoValorMax: 30, percCusto: 20 })] }))).toEqual(['chakra']);
    });
    it('inato com Domínio 9: continua declarando as três energias (Ressonância)', () => {
        expect([...energiasDeclaradas(comDominio(9, { poderes: [inatoFogo], ataquesElementais: [tec()] }))].sort()).toEqual(['aura', 'chakra', 'mana']);
    });
    it('Domínio 9 de OUTRO elemento não afeta', () => {
        expect(energiasDeclaradas(fichaBase({ dominios: { Gelo: { nivel: 9 } }, ataquesElementais: [tec()] }))).toEqual(['chakra']);
    });
    it('Acerto (energiasDeclaradas) e Dano (energiasDoGolpe) concordam com Domínio 4', () => {
        const f = comDominio(4, { ataquesElementais: [tec()] });
        const r = dano(f);
        expect([...energiasDoGolpe(r.drenos, r.custosPoder)].sort()).toEqual([...energiasDeclaradas(f)].sort());
    });
    it('Acerto (energiasDeclaradas) e Dano (energiasDoGolpe) concordam com Domínio Absoluto', () => {
        const f = comDominio(9, { ataquesElementais: [tec()] });
        const r = dano(f);
        expect([...energiasDoGolpe(r.drenos, r.custosPoder)].sort()).toEqual([...energiasDeclaradas(f)].sort());
    });
});

describe('hotbar3D: Grimório mostra o custo com desconto', () => {
    const detalhe = (f) => slotsDaAba(f, 'grimorio')[0].detalhes;
    it('nível 4: Custo 6', () => {
        expect(detalhe(comDominio(4, { ataquesElementais: [tec({ alcanceQuad: 0 })] }))).toEqual(['Custo 6']);
    });
    it('sem Domínio: Custo 10', () => {
        expect(detalhe(fichaBase({ ataquesElementais: [tec()] }))).toEqual(['Custo 10']);
    });
    it('Absoluto ou inato: sem linha de custo', () => {
        expect(detalhe(comDominio(9, { ataquesElementais: [tec()] }))).toEqual([]);
        expect(detalhe(fichaBase({ poderes: [inatoFogo], ataquesElementais: [tec()] }))).toEqual([]);
    });
    it('fracionário em duas casas (7% no nível 7 → 2.1)', () => {
        expect(detalhe(comDominio(7, { ataquesElementais: [tec({ custoValor: 7 })] }))).toEqual(['Custo 2.1']);
    });
    it('ficha sem dominios/hierarquia não quebra', () => {
        expect(slotsDaAba({ ataquesElementais: [{ id: 'a', custoValor: 5 }] }, 'grimorio')[0].detalhes).toEqual(['Custo 5']);
    });
});
