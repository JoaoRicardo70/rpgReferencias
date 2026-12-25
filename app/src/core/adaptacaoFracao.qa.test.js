import { describe, it, expect, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { temFracaoManual, definirFracaoManual, getFracaoAdaptacao, registrarTurnoAdaptacao } from './adaptacao';
import { fracaoDaAdaptacao, textoComOrigem, FRACAO_POR_CATEGORIA } from './origemAdaptacao';
import { aplicarAdaptacaoNoTurno } from './adaptacaoTurno';
import { getPoderParaDisputa } from './disputaPoder';
import { aplicarModeloNaFicha } from './modelosPoder';

const clone = (o) => JSON.parse(JSON.stringify(o));
const item = (categoria, extra = {}) => ({ id: 'p1', nome: 'Poder A', categoria, ativa: true, ...extra });
const ref = { tipo: 'poder', id: 'p1', nome: 'Poder A' };
const ficha = (categoria, combate = {}, extra = {}) => ({
    poderes: categoria ? [item(categoria, extra)] : [],
    combate: { adaptacaoLigada: true, adaptacaoFracao: 50, ...(categoria ? { adaptacaoOrigem: ref } : {}), ...combate },
});

describe('temFracaoManual', () => {
    it.each([
        ['50 sem marca é automático', { adaptacaoFracao: 50 }, false],
        ['"50" texto sem marca é automático', { adaptacaoFracao: '50' }, false],
        ['50 com marca é manual', { adaptacaoFracao: 50, adaptacaoFracaoManual: true }, true],
        ['marca não literal com 50 não vale', { adaptacaoFracao: 50, adaptacaoFracaoManual: 'true' }, false],
        ['5 sem marca é manual legado', { adaptacaoFracao: 5 }, true],
        ['0 é manual', { adaptacaoFracao: 0 }, true],
        ['vazio', { adaptacaoFracao: '' }, false],
        ['null', { adaptacaoFracao: null }, false],
        ['undefined com marca', { adaptacaoFracaoManual: true }, false],
        ['texto lixo', { adaptacaoFracao: 'abc', adaptacaoFracaoManual: true }, false],
        ['NaN', { adaptacaoFracao: NaN }, false],
        ['Infinity numérico', { adaptacaoFracao: Infinity }, false],
    ])('%s', (_, combate, esperado) => expect(temFracaoManual({ combate })).toBe(esperado));
    it('sem ficha ou sem combate é automático', () => {
        for (const f of [null, undefined, {}, { combate: null }]) expect(temFracaoManual(f)).toBe(false);
    });
});

describe('definirFracaoManual', () => {
    it.each([[30, 30], [0, 0], [100, 100], [101, 100], [-5, 0], ['70', 70], [50, 50], [12.5, 12.5]])('grava %j como %j com a marca', (v, esperado) => {
        const f = { combate: {} };
        definirFracaoManual(f, v);
        expect(f.combate).toEqual({ adaptacaoFracao: esperado, adaptacaoFracaoManual: true });
    });
    it.each([null, undefined, ''])('%j volta à automática e apaga a marca, sem mexer no resto', (v) => {
        const f = { combate: { adaptacaoFracao: 90, adaptacaoFracaoManual: true, adaptacaoSoma: 7 } };
        definirFracaoManual(f, v);
        expect(f.combate).toStrictEqual({ adaptacaoFracao: 50, adaptacaoSoma: 7 });
    });
    it('cria o combate quando falta ou é inválido; ficha nula não quebra', () => {
        for (const f of [{}, { combate: 'x' }, { combate: null }]) { definirFracaoManual(f, 20); expect(f.combate.adaptacaoFracao).toBe(20); }
        expect(() => definirFracaoManual(null, 10)).not.toThrow();
    });
});

describe('fracaoDaAdaptacao por categoria', () => {
    it('constantes', () => expect(FRACAO_POR_CATEGORIA).toEqual({ infinity: 65, singularidade: 80 }));
    it.each([['poder', 50], ['habilidade', 50], ['forma', 50], ['habilidadeRaca', 50], ['ocular', 50], ['infinity', 65], ['Infinities', 65], ['singularidade', 80]])('%s = %i', (cat, v) => {
        expect(fracaoDaAdaptacao(ficha(cat))).toMatchObject({ valor: v, manual: false, daCategoria: v });
    });
    it('sem origem, origem livre e origem que sumiu = 50', () => {
        expect(fracaoDaAdaptacao(ficha(null)).valor).toBe(50);
        expect(fracaoDaAdaptacao({ combate: { adaptacaoOrigem: { tipo: 'livre', nome: 'Treino' } } }).valor).toBe(50);
        expect(fracaoDaAdaptacao({ poderes: [], combate: { adaptacaoOrigem: ref } }).valor).toBe(50);
        expect(fracaoDaAdaptacao(null).valor).toBe(50);
    });
    it.each([0, 5, 50, 100])('manual %i vence a categoria, que continua informada', (v) => {
        const f = ficha('singularidade');
        definirFracaoManual(f, v);
        expect(fracaoDaAdaptacao(f)).toMatchObject({ valor: v, manual: true, daCategoria: 80, categoria: 'Singularidade' });
    });
    it('evolução do item muda a fração sozinha; o manual não muda', () => {
        const f = ficha('poder');
        expect(fracaoDaAdaptacao(f).valor).toBe(50);
        f.poderes[0].categoria = 'infinity';
        expect(fracaoDaAdaptacao(f).valor).toBe(65);
        f.poderes[0].categoria = 'singularidade';
        expect(fracaoDaAdaptacao(f).valor).toBe(80);
        definirFracaoManual(f, 10);
        f.poderes[0].categoria = 'infinity';
        expect(fracaoDaAdaptacao(f).valor).toBe(10);
        definirFracaoManual(f, null);
        expect(fracaoDaAdaptacao(f).valor).toBe(65);
    });
    it('origem do modelo (não escolhida) também usa a categoria', () => {
        const f = { poderes: [item('infinity', { modelo: { adaptacao: { ligou: true } } })], combate: {} };
        expect(fracaoDaAdaptacao(f).valor).toBe(65);
    });
});

describe('textoComOrigem e a porcentagem da diferença', () => {
    const frase = (nome = 'Goblin') => `Adaptação: +32,5% neste turno (oponente ${nome} +50% mais forte) — Poder ×1,325`;
    const secreta = () => ficha('infinity', {}, { secreta: true });
    it('origem secreta com fração automática 65/80: sem a diferença e sem o nome do item', () => {
        for (const cat of ['infinity', 'singularidade']) {
            const r = textoComOrigem(ficha(cat, {}, { secreta: true }), frase());
            expect(r).toBe('Adaptação: +32,5% neste turno (oponente Goblin mais forte) — Poder ×1,325');
        }
    });
    it('origem do modelo com fração automática diferente de 50: idem', () => {
        const f = { poderes: [item('singularidade', { modelo: { adaptacao: { ligou: true } } })], combate: {} };
        expect(textoComOrigem(f, frase())).toBe('Adaptação: +32,5% neste turno (oponente Goblin mais forte) — Poder ×1,325');
    });
    it('milhar e decimal pt-BR também saem', () => {
        const r = textoComOrigem(secreta(), 'Adaptação: +1.000% neste turno (oponente Vilao +12.345,6789% mais forte) — Poder ×11');
        expect(r).toBe('Adaptação: +1.000% neste turno (oponente Vilao mais forte) — Poder ×11');
    });
    it('nome de oponente que imita o fim da frase não preserva a diferença real', () => {
        for (const nome of ['Goblin +5% mais forte) —', 'Vilao +1% mais forte) — x +2% mais forte) —']) {
            const r = textoComOrigem(secreta(), frase(nome));
            expect(r).not.toContain('+50%');
            expect(r).toBe(`Adaptação: +32,5% neste turno (oponente ${nome} mais forte) — Poder ×1,325`);
        }
    });
    it('origem secreta com 50 automático mantém a diferença', () => {
        expect(textoComOrigem(ficha('poder', {}, { secreta: true }), frase())).toBe(frase());
    });
    it('origem secreta com fração manual mostra', () => {
        expect(textoComOrigem(ficha('infinity', { adaptacaoFracao: 40 }, { secreta: true }), frase())).toBe(frase());
    });
    it('origem nomeada mostra a diferença e o nome', () => {
        expect(textoComOrigem(ficha('infinity'), frase())).toBe(frase().replace('Adaptação:', 'Adaptação de Poder A (Infinity):'));
    });
    it('frases sem diferença ficam intactas', () => {
        const f = 'Adaptação: mantém +25% neste turno (você supera Goblin; repete o ganho anterior) — Poder ×2';
        expect(textoComOrigem(secreta(), f)).toBe(f);
        expect(textoComOrigem(secreta(), null)).toBe('');
    });
});

describe('o ganho do turno usa a fração em vigor', () => {
    const poder = getPoderParaDisputa(ficha(null), 1);
    const ctx = { oponente: { nome: 'Goblin', poder: poder * 1.5 }, divisorPoderMesa: 1 };
    it.each([[null, 25], ['poder', 25], ['habilidade', 25], ['infinity', 32.5], ['singularidade', 40]])('origem %s: ganho %f', (cat, ganho) => {
        const f = ficha(cat);
        const base = getPoderParaDisputa(f, 1);
        const r = aplicarAdaptacaoNoTurno(f, { ...ctx, oponente: { nome: 'Goblin', poder: base * 1.5 } });
        expect(r.gain).toBeCloseTo(ganho, 6);
        expect(f.combate.adaptacaoUltimo.gain).toBeCloseTo(ganho, 6);
    });
    it.each([[0, 0], [10, 5], [100, 50]])('manual %i em Singularidade: ganho %i', (fr, ganho) => {
        const f = ficha('singularidade', { adaptacaoFracao: fr });
        const base = getPoderParaDisputa(f, 1);
        expect(aplicarAdaptacaoNoTurno(f, { ...ctx, oponente: { nome: 'Goblin', poder: base * 1.5 } }).gain).toBeCloseTo(ganho, 6);
    });
    it('medida sem fracao cai na da ficha; fracao 0 é respeitada', () => {
        const medida = { poderPortador: 100, poderOponente: 200, nomeOponente: 'Goblin' };
        expect(registrarTurnoAdaptacao(ficha(null, { adaptacaoFracao: 30 }), medida).gain).toBe(30);
        expect(registrarTurnoAdaptacao(ficha(null), { ...medida, fracao: 0 }).gain).toBe(0);
    });
});

describe('store real: carregarDadosFicha', () => {
    const st = () => useStore.getState();
    beforeEach(() => st().resetFicha());
    const carregar = (dados) => { st().carregarDadosFicha(clone(dados), 'Heroi'); return st().minhaFicha; };
    it('ficha padrão é automática', () => {
        expect(temFracaoManual(st().minhaFicha)).toBe(false);
        expect(fracaoDaAdaptacao(st().minhaFicha)).toMatchObject({ valor: 50, manual: false });
    });
    it('50 manual sobrevive à ida e volta', () => {
        st().updateFicha(f => definirFracaoManual(f, 50));
        const salvo = clone(st().minhaFicha);
        st().resetFicha();
        const f = carregar(salvo);
        expect(temFracaoManual(f)).toBe(true);
        expect(getFracaoAdaptacao(f)).toBe(50);
    });
    it('voltar à automática não ressuscita a marca ao recarregar por cima', () => {
        st().updateFicha(f => definirFracaoManual(f, 30));
        carregar(st().minhaFicha);
        st().updateFicha(f => definirFracaoManual(f, null));
        const salvo = clone(st().minhaFicha);
        expect('adaptacaoFracaoManual' in salvo.combate).toBe(false);
        expect('adaptacaoFracaoManual' in carregar(salvo).combate).toBe(false);
        expect(temFracaoManual(st().minhaFicha)).toBe(false);
    });
    it('carga de dados sem a marca apaga a marca que estava em memória', () => {
        st().updateFicha(f => definirFracaoManual(f, 50));
        carregar({ combate: { adaptacaoFracao: 50 } });
        expect(temFracaoManual(st().minhaFicha)).toBe(false);
    });
});

describe('modelo Verg Avesta', () => {
    const aplicar = (f, valor, extra = {}) => {
        const r = aplicarModeloNaFicha(f, { isMestre: true, confirmarExcecao: true, modeloId: 'vergAvesta', selecao: ['crescimentoAdaptacao'], params: valor === undefined ? {} : { fracaoDaDiferenca: valor }, id: 1, ...extra });
        expect(r.ok).toBe(true);
        return f;
    };
    it.each([undefined, 50, '50'])('parâmetro %j = automático, liga a Adaptação', (v) => {
        const f = aplicar({ poderes: [], contadores: [] }, v);
        expect(f.combate.adaptacaoLigada).toBe(true);
        expect(temFracaoManual(f)).toBe(false);
    });
    it('parâmetro 50 apaga a marca e o valor antigos', () => {
        const f = aplicar({ poderes: [], contadores: [], combate: { adaptacaoFracao: 12, adaptacaoFracaoManual: true } }, 50);
        expect(f.combate.adaptacaoFracao).toBe(50);
        expect('adaptacaoFracaoManual' in f.combate).toBe(false);
    });
    it.each([0, 30, 65, 100])('parâmetro %i = manual', (v) => {
        const f = aplicar({ poderes: [], contadores: [] }, v);
        expect(f.combate).toMatchObject({ adaptacaoFracao: v, adaptacaoFracaoManual: true });
    });
    it('reaplicar de 30 para 50 volta à automática', () => {
        const f = aplicar({ poderes: [], contadores: [] }, 30);
        aplicar(f, 50);
        expect(temFracaoManual(f)).toBe(false);
    });
});
