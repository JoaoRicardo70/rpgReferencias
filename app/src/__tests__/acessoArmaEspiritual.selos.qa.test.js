import { describe, it, expect } from 'vitest';
import {
    SELOS_RELICARIO, PARTES_RELICARIO, lerSelosRelicario, temAcessoFantasmaNobre,
    partesVisiveisRelicario, parteSeladaParaJogador, parteDoCapitulo,
} from '../core/acessoArmaEspiritual.js';

const ficha = (arma) => ({ armaEspiritual: arma });
const ids = (f, m) => partesVisiveisRelicario(f, m).map(p => p.id);

describe('SELOS_RELICARIO / lerSelosRelicario', () => {
    it('ids e campos', () => {
        expect(SELOS_RELICARIO.map(s => [s.id, s.campo])).toEqual([['arma', 'acessoArma'], ['verdadeira', 'acessoVerdadeira'], ['fantasma', 'acessoFantasma']]);
    });
    it.each([null, undefined, {}, { armaEspiritual: null }])('ficha %o: só verdadeira', (f) => {
        expect(lerSelosRelicario(f)).toEqual({ arma: false, verdadeira: true, fantasma: false });
    });
    it('flags explícitas', () => {
        expect(lerSelosRelicario(ficha({ acessoArma: true, acessoVerdadeira: false, acessoFantasma: true }))).toEqual({ arma: true, verdadeira: false, fantasma: true });
    });
    it('ficha antiga deriva arma do conteúdo', () => {
        expect(lerSelosRelicario(ficha({ nome: 'X' })).arma).toBe(true);
        expect(lerSelosRelicario(ficha({ nome: ' ' })).arma).toBe(false);
    });
});

describe('partes', () => {
    const casos = [
        [false, false, ['arsenal']],
        [false, true, ['arsenal']],
        [true, false, ['arma', 'arsenal']],
        [true, true, ['arma', 'fantasma', 'arsenal']],
    ];
    it.each(casos)('jogador arma=%s fantasma=%s', (a, f, esperado) => {
        const x = ficha({ acessoArma: a, acessoFantasma: f });
        expect(ids(x, false)).toEqual(esperado);
        expect(temAcessoFantasmaNobre(x)).toBe(a && f);
    });
    it('Mestre vê tudo, mesmo sem ficha', () => {
        expect(ids(null, true)).toEqual(['arma', 'fantasma', 'arsenal']);
    });
    it('parteSeladaParaJogador', () => {
        const [arma, fant, ars] = PARTES_RELICARIO;
        const soArma = ficha({ acessoArma: true });
        expect(parteSeladaParaJogador(arma, soArma)).toBe(false);
        expect(parteSeladaParaJogador(fant, soArma)).toBe(true);
        expect(parteSeladaParaJogador(ars, null)).toBe(false);
        expect(parteSeladaParaJogador(arma, null)).toBe(true);
        expect(parteSeladaParaJogador(null, soArma)).toBe(false);
    });
    it('parteDoCapitulo', () => {
        for (const c of ['altar', 'passivas', 'formas', 'verdadeiras']) expect(parteDoCapitulo(c)).toBe('arma');
        expect(parteDoCapitulo('fantasma')).toBe('fantasma');
        expect(parteDoCapitulo('suprimentos')).toBe('arsenal');
        expect(parteDoCapitulo('nada')).toBeNull();
        expect(parteDoCapitulo(undefined)).toBeNull();
    });
});
