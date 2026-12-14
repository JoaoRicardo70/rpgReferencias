import { describe, it, expect } from 'vitest';
import { esteticaDoRetrato, urlParaMascara } from './avatar';

const PADRAO = { moldura: '', modo: 'screen', cor: '#ffffff', fotoNaMoldura: true, opColor: 1, opMultiply: 0.85, opOverlay: 0.6, iconeClasse: '', iconeTamanho: 70, iconeOffsetY: -45 };

describe('esteticaDoRetrato', () => {
    it('defaults sem ficha/estetica', () => {
        expect(esteticaDoRetrato(null)).toEqual(PADRAO);
        expect(esteticaDoRetrato(undefined)).toEqual(PADRAO);
        expect(esteticaDoRetrato({})).toEqual(PADRAO);
        expect(esteticaDoRetrato({ estetica: {} })).toEqual(PADRAO);
    });
    it('overrides', () => {
        const r = esteticaDoRetrato({ estetica: { molduraAvatar: 'm.png', modoMoldura: 'normal', corMoldura: '#ff0000', fotoNaMoldura: false, molduraOpColor: 0.3, molduraOpMultiply: 0.2, molduraOpOverlay: 0.1, iconeClasse: 'i.png', iconeTamanho: 100, iconeOffsetY: -10 } });
        expect(r).toEqual({ moldura: 'm.png', modo: 'normal', cor: '#ff0000', fotoNaMoldura: false, opColor: 0.3, opMultiply: 0.2, opOverlay: 0.1, iconeClasse: 'i.png', iconeTamanho: 100, iconeOffsetY: -10 });
    });
    it('numeros como string viram numero', () => {
        const r = esteticaDoRetrato({ estetica: { molduraOpColor: '0.5', iconeTamanho: '90', iconeOffsetY: '-20' } });
        expect(r.opColor).toBe(0.5); expect(r.iconeTamanho).toBe(90); expect(r.iconeOffsetY).toBe(-20);
    });
    it('zero e mantido', () => {
        const r = esteticaDoRetrato({ estetica: { molduraOpColor: 0, molduraOpMultiply: '0', molduraOpOverlay: 0, iconeOffsetY: 0, iconeTamanho: 0 } });
        expect(r.opColor).toBe(0); expect(r.opMultiply).toBe(0); expect(r.opOverlay).toBe(0); expect(r.iconeOffsetY).toBe(0); expect(r.iconeTamanho).toBe(0);
    });
    it('null, vazio e nao numerico caem no padrao', () => {
        const r = esteticaDoRetrato({ estetica: { molduraOpColor: null, molduraOpMultiply: '', molduraOpOverlay: 'abc', iconeTamanho: undefined, iconeOffsetY: NaN, molduraAvatar: '', modoMoldura: '', corMoldura: '' } });
        expect(r).toEqual(PADRAO);
    });
    it('fotoNaMoldura so false desliga', () => {
        expect(esteticaDoRetrato({ estetica: { fotoNaMoldura: null } }).fotoNaMoldura).toBe(true);
        expect(esteticaDoRetrato({ estetica: { fotoNaMoldura: 0 } }).fotoNaMoldura).toBe(true);
        expect(esteticaDoRetrato({ estetica: { fotoNaMoldura: false } }).fotoNaMoldura).toBe(false);
    });
});

describe('esteticaDoRetrato: modo whitelist', () => {
    const modos = ['normal', 'screen', 'multiply', 'overlay', 'lighten', 'darken', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'];
    it.each(modos)('aceita %s', (m) => { expect(esteticaDoRetrato({ estetica: { modoMoldura: m } }).modo).toBe(m); });
    it.each(['foo', 'Screen', 'url(x)', 'inherit', '5', ' multiply'])('invalido %s vira screen', (m) => { expect(esteticaDoRetrato({ estetica: { modoMoldura: m } }).modo).toBe('screen'); });
    it('nao string vira screen', () => { expect(esteticaDoRetrato({ estetica: { modoMoldura: {} } }).modo).toBe('screen'); expect(esteticaDoRetrato({ estetica: { modoMoldura: null } }).modo).toBe('screen'); });
});

describe('urlParaMascara', () => {
    it('envolve em url("")', () => { expect(urlParaMascara('http://a/b.png')).toBe('url("http://a/b.png")'); });
    it('tira aspas, barras e quebras de linha', () => {
        expect(urlParaMascara('a"b\\c\nd\re')).toBe('url("abcde")');
        expect(urlParaMascara('x"); background:red;("')).not.toContain('"); ');
    });
    it('vazio/nulo', () => {
        expect(urlParaMascara('')).toBe('url("")');
        expect(urlParaMascara(null)).toBe('url("")');
        expect(urlParaMascara(undefined)).toBe('url("")');
    });
});
