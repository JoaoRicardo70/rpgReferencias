import { describe, it, expect, beforeEach } from 'vitest';
import { fraseDoAviso } from './personalidadeSexta.js';
import {
    vidaDaFicha, porcentagemDeVida, fotoParaAvisos, avisosNovos, textoFaladoDoAviso,
    avisosFalados, definirAvisosFalados, CHAVE_VOZ, LIMIARES_VIDA,
} from './avisosSexta.js';

const ficha = (atual, base = 100) => ({ vida: { base, atual } });
const foto = (over = {}) => ({ meuNome: 'Ana', vida: { atual: 100, pct: 100 }, emCombate: false, vezDe: null, proximo: null, turno: '', ...over });
const vida = (atual) => ({ atual, pct: atual });
const zero = () => 0;
const op = { momento: 1, sorteio: zero };

describe('vidaDaFicha / porcentagemDeVida', () => {
    it('calcula atual e pct', () => {
        expect(vidaDaFicha(ficha(18))).toMatchObject({ atual: 18, pct: 18 });
        expect(porcentagemDeVida(ficha(50))).toBe(50);
    });
    it('sem ficha ou sem vida → null', () => {
        expect(vidaDaFicha(null)).toBeNull();
        expect(vidaDaFicha({})).toBeNull();
        expect(porcentagemDeVida({})).toBeNull();
    });
    it('atual indefinido = cheia; negativo e acima são limitados', () => {
        expect(vidaDaFicha({ vida: { base: 100 } }).pct).toBe(100);
        expect(vidaDaFicha(ficha(-5)).pct).toBe(0);
        expect(vidaDaFicha(ficha(500)).pct).toBe(100);
    });
});

describe('fotoParaAvisos', () => {
    const resumo = { combateAtivo: true, rodadaAtual: 2, turnoAtualIndex: 1, ordem: [{ nome: 'A' }, { nome: 'Ana' }, { nome: 'C' }] };
    it('combate ativo: vezDe e próximo', () => {
        const f = fotoParaAvisos({ minhaFicha: ficha(80), meuNome: 'Ana', resumoTurno: resumo });
        expect(f).toMatchObject({ emCombate: true, vezDe: 'Ana', proximo: 'C', meuNome: 'Ana' });
        expect(f.turno).toBe('2#1#A|Ana|C');
    });
    it('índice fora/negativo dá a volta', () => {
        expect(fotoParaAvisos({ resumoTurno: { ...resumo, turnoAtualIndex: 4 } }).vezDe).toBe('Ana');
        expect(fotoParaAvisos({ resumoTurno: { ...resumo, turnoAtualIndex: -1 } }).vezDe).toBe('C');
    });
    it('sem combateAtivo, ordem vazia ou undefined → fora de combate', () => {
        expect(fotoParaAvisos({ resumoTurno: { ...resumo, combateAtivo: false } }).emCombate).toBe(false);
        expect(fotoParaAvisos({ resumoTurno: { ordem: [], combateAtivo: true } }).emCombate).toBe(false);
        expect(fotoParaAvisos().emCombate).toBe(false);
    });
    it('um só na ordem: sem próximo', () => {
        expect(fotoParaAvisos({ resumoTurno: { combateAtivo: true, ordem: [{ nome: 'Ana' }], turnoAtualIndex: 0 } }).proximo).toBeNull();
    });
});

describe('avisosNovos', () => {
    it('primeira foto (antes null) → nada', () => {
        expect(avisosNovos(null, foto({ emCombate: true, vezDe: 'Ana', turno: 'x' }))).toEqual([]);
    });
    it('mudança de nome → nada', () => {
        expect(avisosNovos(foto(), foto({ meuNome: 'Outro', vida: vida(5) }))).toEqual([]);
    });
    it('cruzar 50% avisa atenção', () => {
        const r = avisosNovos(foto({ vida: vida(60) }), foto({ vida: vida(45) }), op);
        expect(r).toHaveLength(1);
        expect(r[0]).toMatchObject({ tipo: 'vida', nivel: 'atencao', tom: 'jogador' });
        expect(r[0].texto).toBe(fraseDoAviso('vida', 'jogador', { pct: 45, sorteio: 0 }));
        expect(r[0].texto).toMatch(/45%/);
    });
    it('vários limiares de uma vez: pega o pior (perigo)', () => {
        const r = avisosNovos(foto({ vida: vida(80) }), foto({ vida: vida(8) }), op);
        expect(r.filter(a => a.tipo === 'vida')).toHaveLength(1);
        expect(r[0]).toMatchObject({ nivel: 'perigo', tom: 'perigo' });
        expect(r[0].texto).toBe(fraseDoAviso('vida', 'perigo', { pct: 8, sorteio: 0 }));
        expect(r[0].texto).toMatch(/8%/);
    });
    it('zero de vida', () => {
        const r = avisosNovos(foto({ vida: vida(20) }), foto({ vida: vida(0) }), op);
        expect(r[0].tipo).toBe('vida');
        expect(r[0].tom).toBe('perigo');
        expect(r[0].texto).toBe(fraseDoAviso('vida', 'perigo', { pct: 0, sorteio: 0 }));
        expect(r[0].texto).toMatch(/zerada/);
    });
    it('criador (Natsu Ackermann) recebe o tom criador; perigo vence', () => {
        const a = avisosNovos(foto({ meuNome: 'Natsu Ackermann', vida: vida(60) }), foto({ meuNome: 'Natsu Ackermann', vida: vida(45) }), op);
        expect(a[0].tom).toBe('criador');
        expect(a[0].texto).toBe(fraseDoAviso('vida', 'criador', { pct: 45, sorteio: 0 }));
        const b = avisosNovos(foto({ meuNome: 'Natsu Ackermann', vida: vida(60) }), foto({ meuNome: 'Natsu Ackermann', vida: vida(20) }), op);
        expect(b[0].tom).toBe('perigo');
    });
    it('o sorteio escolhe a variação', () => {
        const f = (s) => avisosNovos(foto({ vida: vida(60) }), foto({ vida: vida(45) }), { momento: 1, sorteio: () => s })[0].texto;
        expect(f(0)).not.toBe(f(0.99));
    });
    it('teto subiu (pct cai, atual igual) → nada', () => {
        expect(avisosNovos(foto({ vida: { atual: 40, pct: 60 } }), foto({ vida: { atual: 40, pct: 30 } }))).toEqual([]);
    });
    it('cura ou já estava abaixo → nada', () => {
        expect(avisosNovos(foto({ vida: vida(30) }), foto({ vida: vida(40) }))).toEqual([]);
        expect(avisosNovos(foto({ vida: vida(40) }), foto({ vida: vida(35) }))).toEqual([]);
    });
    it('exatamente no limiar conta como cruzado', () => {
        expect(LIMIARES_VIDA).toEqual([50, 25, 10]);
        expect(avisosNovos(foto({ vida: vida(51) }), foto({ vida: vida(50) }))).toHaveLength(1);
    });
    it('sem vida em um dos lados → nada', () => {
        expect(avisosNovos(foto({ vida: null }), foto({ vida: vida(1) }))).toEqual([]);
    });
    it('combate começou', () => {
        const r = avisosNovos(foto(), foto({ emCombate: true, vezDe: 'X', proximo: 'Y', turno: 't' }), op);
        expect(r.map(a => a.tipo)).toEqual(['combate']);
        expect(r[0]).toMatchObject({ nivel: 'info', tom: 'jogador', texto: fraseDoAviso('combate', 'jogador', { sorteio: 0 }) });
    });
    it('combate começou e é a minha vez: combate + vez', () => {
        const r = avisosNovos(foto(), foto({ emCombate: true, vezDe: 'Ana', turno: 't' }));
        expect(r.map(a => a.tipo)).toEqual(['combate', 'vez']);
    });
    it('sua vez / próximo só quando o turno muda', () => {
        const ant = foto({ emCombate: true, vezDe: 'X', proximo: 'Ana', turno: '1' });
        expect(avisosNovos(ant, { ...ant, vezDe: 'Ana', proximo: 'Z', turno: '2' })[0]).toMatchObject({ tipo: 'vez', nivel: 'destaque' });
        expect(avisosNovos({ ...ant, turno: '0', proximo: 'Q' }, ant)[0].tipo).toBe('proximo');
        expect(avisosNovos(ant, { ...ant })).toEqual([]);
    });
    it('ids únicos', () => {
        const r = avisosNovos(foto({ vida: vida(60) }), foto({ vida: vida(40), emCombate: true, vezDe: 'Ana', turno: 't' }), { momento: 123 });
        expect(new Set(r.map(a => a.id)).size).toBe(r.length);
    });
});

describe('texto falado e voz', () => {
    beforeEach(() => localStorage.clear());
    it('remove emojis', () => {
        expect(textoFaladoDoAviso('⚠️ Sua Vida está em 20%.')).toBe('Sua Vida está em 20%.');
        expect(textoFaladoDoAviso(null)).toBe('');
    });
    it('persistência', () => {
        expect(avisosFalados()).toBe(false);
        definirAvisosFalados(true);
        expect(localStorage.getItem(CHAVE_VOZ)).toBe('1');
        expect(avisosFalados()).toBe(true);
        definirAvisosFalados(false);
        expect(avisosFalados()).toBe(false);
    });
});
