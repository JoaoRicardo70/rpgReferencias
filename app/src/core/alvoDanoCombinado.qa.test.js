import { describe, it, expect } from 'vitest';
import { normalizarAlvoDano, rotuloAlvoDano, GRUPOS_ALVO_DANO } from './alvoDano';
import { golpeEhDoAlvo, getPassosReducaoDano, aplicarReducoesSequenciais } from './reducaoDano';
import { normalizarEscopoDoCusto } from './reducaoCustoEscopo';
import { ELEMENTOS_SISTEMA } from './elementos';
import { getPolaridadeElemento } from './polaridade';
import { elementoNaCategoria } from './alvoDano';

const ALVO = 'cat:elementos-primordiais&pol:yin';
const prim = ELEMENTOS_SISTEMA.filter(e => elementoNaCategoria(e.id, 'cat:elementos-primordiais'));
const yin = prim.find(e => getPolaridadeElemento(e.id) === 'yin');
const yang = prim.find(e => getPolaridadeElemento(e.id) === 'yang');
const outroYin = ELEMENTOS_SISTEMA.find(e => !prim.includes(e) && getPolaridadeElemento(e.id) === 'yin');
const ficha = (escopo) => ({ poderes: [{ id: 1, nome: 'Fênix', ativa: true, efeitos: [], efeitosPassivos: [{ atributo: 'reducao_dano', propriedade: 'base', valor: 100, escopo }] }] });
const final = (escopo, elemento) => aplicarReducoesSequenciais(1000, getPassosReducaoDano(ficha(escopo), elemento)).final;

describe('alvo combinado', () => {
    it('pré-condição: há Primordial Yin, Primordial Yang e Yin de outra categoria', () => {
        expect(yin && yang && outroYin).toBeTruthy();
    });
    it('normaliza, colapsa repetidos e apara', () => {
        expect(normalizarAlvoDano(ALVO)).toBe(ALVO);
        expect(normalizarAlvoDano(' cat:elementos-primordiais & pol:yin ')).toBe(ALVO);
        expect(normalizarAlvoDano('pol:yin&pol:yin')).toBe('pol:yin');
    });
    it('parte inválida, vazia ou "todos" = null', () => {
        ['cat:nada&pol:yin', 'pol:yin&xyz', 'pol:yin&', '&pol:yin', '&', 'todos&pol:yin'].forEach(v => expect(normalizarAlvoDano(v)).toBeNull());
    });
    it('rótulo usa " + "', () => {
        const partes = ALVO.split('&').map(rotuloAlvoDano);
        expect(rotuloAlvoDano(ALVO)).toBe(partes.join(' + '));
    });
    it('todas as opções combinadas do editor normalizam para si mesmas', () => {
        const ids = GRUPOS_ALVO_DANO.flatMap(g => g.itens.map(i => i.id)).filter(id => id.includes('&'));
        expect(ids.length).toBeGreaterThan(0);
        ids.forEach(id => expect(normalizarAlvoDano(id)).toBe(id));
    });
    it('só vale quando todas as partes valem', () => {
        expect(golpeEhDoAlvo(ALVO, { elemento: yin.id })).toBe(true);
        expect(golpeEhDoAlvo(ALVO, { elemento: yang.id })).toBe(false);
        expect(golpeEhDoAlvo(ALVO, { elemento: outroYin.id })).toBe(false);
        expect(golpeEhDoAlvo(ALVO, { elemento: '' })).toBe(false);
    });
    it('efeito reducao_dano com escopo combinado', () => {
        expect(final(ALVO, yin.id)).toBe(0);
        expect(final(ALVO, yang.id)).toBe(1000);
        expect(final(ALVO, outroYin.id)).toBe(1000);
    });
    it('escopo com parte inválida não reduz nada (falha fechada)', () => {
        expect(final('pol:yin&xyz', yin.id)).toBe(1000);
    });
    it('lista da ficha (reducoesDano) aceita alvo combinado', () => {
        const f = { reducoesDano: [{ id: 1, nome: 'x', percentual: 50, elemento: ALVO }] };
        expect(aplicarReducoesSequenciais(100, getPassosReducaoDano(f, yin.id)).final).toBe(50);
        expect(aplicarReducoesSequenciais(100, getPassosReducaoDano(f, yang.id)).final).toBe(100);
    });
});

describe('escopo de custo combinado', () => {
    it('aceita categoria & polaridade', () => {
        expect(normalizarEscopoDoCusto(ALVO)).toBe(ALVO);
    });
    it('rejeita tipo de golpe ou de dano em qualquer parte', () => {
        ['fogo&tipo:golpe', 'tipo:golpe&fogo', 'fogo&dano:cortante', 'tipo:projetil'].forEach(v => expect(normalizarEscopoDoCusto(v)).toBeNull());
    });
});
