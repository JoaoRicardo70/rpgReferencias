import { describe, it, expect } from 'vitest';
import {
    configVidaCombate, detalharVidaCombate, fatorVidaCombate, fatorResistencia, medianaVidaJogadores, paraBarra,
    vidaMaxEmPontos, participaDaVidaCombate, textoNaBarra, paraPontos
} from './vidaCombate.js';
import { aplicarDanoNaVida } from './danoVida.js';
import { calcularDanoRapido } from './danoRapido.js';
import { aplicarAoAcertarNoRascunho } from './aoAcertar.js';
import { getVidaMaxBrutaNpc } from './gavetaNpc.js';

const ficha = (base, extra = {}) => ({ vida: { base, atual: base }, ...extra });
const exibida = (f) => getVidaMaxBrutaNpc(f) / 1000;
const mesa = (extra = {}) => ({ ativa: 'c1', vidaCombate: { ativa: true, golpeReferencia: 4000, golpes: 20, ...extra } });

describe('Vida de Combate: configuração e régua', () => {
    it('desligada por padrão e com valores padrão', () => {
        expect(configVidaCombate({})).toMatchObject({ ativa: false, quando: 'sempre', golpeReferencia: 4000, golpes: 20 });
        expect(fatorVidaCombate(ficha(100000000), {})).toBe(1);
    });

    it('golpe de referência tira 1/golpes da barra de quem está na mediana', () => {
        const f = ficha(100000000);
        const c = mesa({ vidaMediana: exibida(f) });
        const fator = fatorVidaCombate(f, c);
        expect(detalharVidaCombate(f, c).vidaCombate).toBe(80000);
        expect(paraBarra(4000, fator) / exibida(f)).toBeCloseTo(1 / 20, 4);
    });

    it('a resistência pela Vida da ficha fica entre 0,7 e 1,5', () => {
        expect(fatorResistencia(1, 1000000)).toBe(0.7);
        expect(fatorResistencia(100000000, 1000)).toBe(1.5);
        expect(fatorResistencia(100, 0)).toBe(1);
    });

    it('mediana só dos jogadores', () => {
        const a = ficha(10000000), b = ficha(30000000), n = ficha(900000000, { isNPC: true });
        expect(medianaVidaJogadores({ a, b, n })).toBe(Math.round((exibida(a) + exibida(b)) / 2));
        expect(medianaVidaJogadores({})).toBe(0);
    });

    it('automático: jogador participa, NPC não; o Mestre pode inverter', () => {
        expect(participaDaVidaCombate(ficha(1))).toBe(true);
        expect(participaDaVidaCombate(ficha(1, { isNPC: true }))).toBe(false);
        expect(participaDaVidaCombate(ficha(1, { isNPC: true, vidaCombate: { modo: 'sim' } }))).toBe(true);
        expect(participaDaVidaCombate(ficha(1, { vidaCombate: { modo: 'nao' } }))).toBe(false);
    });

    it('só com combate iniciado quando assim configurado', () => {
        const f = ficha(100000000);
        const c = mesa({ quando: 'combate', vidaMediana: exibida(f) });
        expect(fatorVidaCombate(f, c)).toBe(1);
        expect(fatorVidaCombate(f, { ...c, combates: { c1: { ativo: true } } })).not.toBe(1);
    });

    it('ajuste do personagem aumenta a Vida de Combate', () => {
        const f = ficha(100000000, { vidaCombate: { ajuste: 2 } });
        const c = mesa({ vidaMediana: exibida(f) });
        expect(detalharVidaCombate(f, c).vidaCombate).toBe(160000);
    });

    it('paraBarra e vidaMaxEmPontos', () => {
        expect(paraBarra(10, 1)).toBe(10);
        expect(paraBarra(0, 5)).toBe(0);
        expect(paraBarra(1, 0.001)).toBe(1);
        expect(paraBarra(100, 12)).toBe(1200);
        expect(vidaMaxEmPontos(1200, 12)).toBe(100);
        expect(textoNaBarra(100, 100)).toBe('');
        expect(textoNaBarra(100, 1200)).toContain('1.200');
    });
});

describe('Vida de Combate: aplicação', () => {
    it('o dano na ficha sai pelo fator, e o escudo absorve em pontos de golpe', () => {
        const f = { vida: { atual: 100000000 }, escudos: [{ id: 'e', nome: 'E', valor: 1000, tipo: 'escudo' }] };
        const r = aplicarDanoNaVida(f, 3000, { fatorVida: 10 });
        expect(r.restante).toBe(2000);
        expect(r.danoNaBarra).toBe(20000);
        expect(f.vida.atual).toBe(80000000);
    });

    it('sem fator, o resultado é o de antes', () => {
        const f = { vida: { atual: 100000000 } };
        aplicarDanoNaVida(f, 3000);
        expect(f.vida.atual).toBe(97000000);
    });

    it('prévia do Dano Rápido mostra a barra com o fator', () => {
        const alvo = ficha(100000000);
        const sem = calcularDanoRapido({ alvo: { nome: 'a', ficha: alvo }, fichaDoAlvo: alvo, dano: 100 });
        const com = calcularDanoRapido({ alvo: { nome: 'a', ficha: alvo }, fichaDoAlvo: alvo, dano: 100, fatorVida: 3 });
        expect(com.valor).toBe(sem.valor);
        expect(sem.vidaAntes - com.vidaDepois).toBe(300);
    });

    it('cura ao acertar: valor fixo escala, percentual não', () => {
        const base = ficha(100000000);
        const max = getVidaMaxBrutaNpc(base);
        const a = { vida: { ...base.vida, atual: 1000 } };
        aplicarAoAcertarNoRascunho(a, [{ tipo: 'curarAtacante', modo: 'fixo', valor: 10 }], { fatorVida: 5 });
        expect(a.vida.atual).toBe(1000 + 50 * 1000);
        const b = { vida: { ...base.vida, atual: 1000 } };
        aplicarAoAcertarNoRascunho(b, [{ tipo: 'curarAtacante', modo: 'percMax', valor: 10 }], { fatorVida: 5 });
        expect(b.vida.atual).toBeCloseTo(1000 + max / 10, 0);
    });
});

describe('Vida de Combate: dado proporcional e combate em qualquer cena', () => {
    it('o dado proporcional vira pontos e volta à mesma fração da barra; escudo absorve em pontos', () => {
        const alvo = ficha(100000000);
        const base = { alvo: { nome: 'a', ficha: alvo }, fichaDoAlvo: alvo, dano: 35, danoDeDado: true };
        const sem = calcularDanoRapido(base);
        const com = calcularDanoRapido({ ...base, fatorVida: 25 });
        expect(com.valor).toBe(paraPontos(sem.valor, 25));
        expect(Math.abs(com.naBarra - sem.naBarra)).toBeLessThanOrEqual(25);
    });

    it('com um combate iniciado em outra cena a régua já vale', () => {
        const f = ficha(100000000);
        const c = mesa({ quando: 'combate', vidaMediana: exibida(f) });
        expect(fatorVidaCombate(f, { ...c, combates: { outra: { ativo: true } } })).not.toBe(1);
    });
});
