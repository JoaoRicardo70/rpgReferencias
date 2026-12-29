import { describe, it, expect } from 'vitest';
import { ELEMENTOS_LOGIA, LIMITE_LOGIAS, chaveDoNome, comLogia, ehFisicoSemEnergia, logiaLigada, logiasLiberadas } from './modoLogia';
import { getPassosReducaoDano, aplicarReducoesSequenciais } from './reducaoDano';
import { concentracoesDe, passosDaVantagemElemental } from './vantagemElemental';
import { reduzirDanoNoAlvo } from './alvoCombate';
import { calcularDanoRapido } from './danoRapido';
import { sanitizarNome } from '../stores/useStore';

// QA - Modo Logia: regras puras e integração com as reduções, vantagens e Dano Rápido.

const cena = (logias, extra = {}) => ({ zonas: [], logias, ...extra });
const ficha = (extra = {}) => ({ logiaAtiva: 'fogo', poderes: [], ...extra });
const CENA = cena({ Goblin: ['fogo'] });
const alvo = (f = ficha()) => ({ isPersonagem: true, nome: 'Goblin', personagemNome: 'Goblin', ficha: f });
const dano = (opts = {}, f, elemento = null) => reduzirDanoNoAlvo(alvo(f), 1000, elemento, { cenario: CENA, energias: [], ...opts }).final;

describe('liberação', () => {
    it('sem liberação a marca da ficha não vale', () => {
        expect(logiaLigada(ficha(), 'Goblin', cena(undefined))).toBe('');
        expect(logiaLigada(ficha(), 'Goblin', null)).toBe('');
        expect(logiaLigada(ficha(), 'Goblin', cena({ Heroi: ['fogo'] }))).toBe('');
        expect(logiaLigada(ficha(), 'Goblin', cena({ Goblin: ['agua'] }))).toBe('');
        expect(dano({ cenario: cena({}) })).toBe(1000);
    });
    it('liberar, ligar e retirar', () => {
        const l = comLogia(undefined, 'Goblin', 'fogo', true);
        expect(logiaLigada(ficha(), 'Goblin', cena(l))).toBe('fogo');
        const sem = comLogia(l, 'Goblin', 'fogo', false);
        expect(sem).toEqual({});
        expect(logiaLigada(ficha(), 'Goblin', cena(sem))).toBe('');
        expect(l).toEqual({ Goblin: ['fogo'] });
    });
    it('um elemento por vez: a ficha guarda só um, mesmo com vários liberados', () => {
        const c = cena({ Goblin: ['fogo', 'agua'] });
        expect(logiaLigada(ficha({ logiaAtiva: 'agua' }), 'Goblin', c)).toBe('agua');
        expect(logiaLigada(ficha({ logiaAtiva: ['fogo', 'agua'] }), 'Goblin', c)).toBe('');
    });
    it('Verdadeiro é liberação separada do normal', () => {
        expect(logiaLigada(ficha({ logiaAtiva: 'fogo verdadeiro' }), 'Goblin', CENA)).toBe('');
        expect(logiaLigada(ficha(), 'Goblin', cena({ Goblin: ['fogo verdadeiro'] }))).toBe('');
    });
    it('"sem elemento" não é Logia', () => {
        expect(ELEMENTOS_LOGIA.some(e => e.id === 'fisico')).toBe(false);
        expect(comLogia({}, 'Goblin', 'fisico', true)).toEqual({});
        expect(logiaLigada(ficha({ logiaAtiva: 'fisico' }), 'Goblin', cena({ Goblin: ['fisico'] }))).toBe('');
    });
    it.each(['Sr. Goblin', 'A#1', 'B$', 'C[2]', 'D/E', '  Vilao  '])('nome com caractere proibido no Firebase: %s', (nome) => {
        const l = comLogia({}, nome, 'fogo', true);
        const chave = Object.keys(l)[0];
        expect(chave).not.toMatch(/[.#$[\]/]/);
        expect(chave).toBe(sanitizarNome(nome));
        expect(chaveDoNome(chave)).toBe(chave);
        expect(logiasLiberadas(cena(l), nome)).toEqual(['fogo']);
        expect(logiasLiberadas(cena(l), chave)).toEqual(['fogo']);
    });
    it('lista como objeto (Firebase), repetidos e limite', () => {
        expect(logiasLiberadas(cena({ Goblin: { 0: 'fogo', 2: 'agua', 3: 'fogo' } }), 'Goblin')).toEqual(['fogo', 'agua']);
        expect(comLogia({ Goblin: { a: 'fogo' } }, 'Goblin', 'agua', true)).toEqual({ Goblin: ['fogo', 'agua'] });
        let l = {};
        ELEMENTOS_LOGIA.slice(0, LIMITE_LOGIAS + 3).forEach(e => { l = comLogia(l, 'Goblin', e.id, true); });
        expect(logiasLiberadas(cena(l), 'Goblin')).toHaveLength(LIMITE_LOGIAS);
        expect(l.Goblin).toContain(ELEMENTOS_LOGIA[LIMITE_LOGIAS + 2].id);
    });
    it('dados malformados não quebram', () => {
        const ruins = [null, 1, 'fogo', [], { Goblin: 'fogo' }, { Goblin: null }, { Goblin: 5 }, { Goblin: [null, 3, {}, 'xyz'] }];
        ruins.forEach((logias) => {
            expect(logiasLiberadas(cena(logias), 'Goblin')).toEqual([]);
            expect(() => comLogia(logias, 'Goblin', 'fogo', true)).not.toThrow();
        });
        [null, undefined, '', 0].forEach(n => expect(logiasLiberadas(CENA, n)).toEqual([]));
        [null, undefined, {}, { logiaAtiva: 7 }, { logiaAtiva: {} }].forEach(f => expect(logiaLigada(f, 'Goblin', CENA)).toBe(''));
        expect(logiasLiberadas(cena({}), 'constructor')).toEqual([]);
    });
});

describe('golpe Físico sem energia', () => {
    it('zera; com energia, elemento ou tipo não físico, causa dano', () => {
        expect(dano()).toBe(0);
        expect(dano({}, undefined, 'fisico')).toBe(0);
        expect(dano({ tiposDano: ['cortante'] })).toBe(0);
        expect(dano({ tiposDano: ['contundente'] })).toBe(0);
        expect(dano({ energias: ['mana'] })).toBe(1000);
        ['magico', 'energetico', 'psiquico'].forEach(t => expect(dano({ tiposDano: [t] })).toBe(1000));
        expect(dano({}, undefined, 'raio')).toBe(1000);
    });
    it('só a energia Corpo não acerta; com outra energia, acerta', () => {
        expect(dano({ energias: ['corpo'] })).toBe(0);
        expect(dano({ energias: ['corpo', 'aura'] })).toBe(1000);
        expect(ehFisicoSemEnergia({ energias: ['corpo'] })).toBe(true);
    });
    it('Domínio Simples de quem golpeia: 50%, também com Dano Verdadeiro', () => {
        [false, true].forEach(verdadeiro => expect(dano({ verdadeiro, dominioSimples: true })).toBe(500));
        expect(dano({ verdadeiro: true, dominioSimples: true }, ficha({ logiaAtiva: null }))).toBe(1000);
    });
    it('nem Verdadeiro nem Lacerante acertam um golpe Físico sem energia', () => {
        expect(dano({ verdadeiro: true })).toBe(0);
        expect(dano({ verdadeiro: true, energias: ['mana'] })).toBe(1000);
        expect(dano({ verdadeiro: true, energias: undefined })).toBe(1000);
        expect(dano({ verdadeiro: true }, ficha({ logiaAtiva: null }))).toBe(1000);
        expect(reduzirDanoNoAlvo(alvo(), 1000, null, { cenario: CENA, energias: [], verdadeiro: true })).toMatchObject({ final: 0, atravessou: true });
        const r = reduzirDanoNoAlvo(alvo(), 1000, null, { cenario: CENA, energias: [], tiposDano: ['lacerante'] });
        expect(r.final).toBe(0);
        expect(r.texto).toContain('Modo Logia');
    });
    it('energia desconhecida e desligado: dano normal', () => {
        expect(dano({ energias: undefined })).toBe(1000);
        expect(dano({}, ficha({ logiaAtiva: null }))).toBe(1000);
        expect(ehFisicoSemEnergia({})).toBe(false);
        expect(ehFisicoSemEnergia({ energias: null })).toBe(false);
        expect(ehFisicoSemEnergia()).toBe(false);
    });
    it('opção logia desligada nas reduções não muda nada', () => {
        expect(getPassosReducaoDano(ficha(), null, undefined, '', [], { energias: [] })).toHaveLength(0);
        const p = getPassosReducaoDano(ficha(), null, undefined, '', [], { energias: [], logia: true });
        expect(aplicarReducoesSequenciais(1000, p).final).toBe(0);
    });
});

describe('o corpo é o elemento', () => {
    it('concentração "em si"', () => {
        expect(concentracoesDe(ficha(), 'Goblin', CENA)).toEqual([{ elemento: 'fogo', onde: 'si', fonte: 'Modo Logia' }]);
        expect(concentracoesDe(ficha(), 'Goblin', cena({}))).toEqual([]);
    });
    it('Água +50%, Vento -50%', () => {
        expect(dano({ energias: [] }, undefined, 'agua')).toBe(1500);
        expect(dano({ energias: [] }, undefined, 'vento')).toBe(500);
        expect(dano({ cenario: cena({}) }, undefined, 'agua')).toBe(1000);
        expect(passosDaVantagemElemental({ elemento: 'agua', fichaAlvo: ficha(), nomeAlvo: 'Goblin', cenario: CENA })).toHaveLength(1);
    });
});

describe('Dano Rápido', () => {
    const rapido = (extra = {}) => calcularDanoRapido({ alvo: { nome: 'Goblin', ficha: ficha() }, fichaDoAlvo: ficha(), dano: 1000, cenario: CENA, atacante: { nome: 'Vilao', ficha: {} }, ...extra }).valor;
    it('com atacante: físico zera', () => expect(rapido()).toBe(0));
    it('sem atacante: causa dano', () => expect(rapido({ atacante: null })).toBe(1000));
    it('tipo mágico e elemento passam; Verdadeiro físico, não', () => {
        expect(rapido({ tiposDano: ['magico'] })).toBe(1000);
        expect(rapido({ elemento: 'agua' })).toBe(1500);
        expect(rapido({ verdadeiro: true })).toBe(0);
        expect(rapido({ verdadeiro: true, atacante: null })).toBe(1000);
        expect(rapido({ energias: ['corpo'] })).toBe(0);
    });
    it('desligado ou sem cena: nada muda', () => {
        expect(rapido({ cenario: cena({}) })).toBe(1000);
        expect(rapido({ cenario: null })).toBe(1000);
    });
});
