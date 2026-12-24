import { describe, it, expect } from 'vitest';
import { baseDoTeste, preparoDoTeste } from './testesFicha';
import { SAVES, SKILLS, testePorId, ehTesteValido, rotuloDoAtributoDeTeste, ATRIBUTO_MEDIA_ENERGIAS } from './listaDeTestes';
import { modificadorDezena } from './utils';

const comEnergias = (mana, aura, chakra, corpo) => ({ mana: { base: mana }, aura: { base: aura }, chakra: { base: chakra }, corpo: { base: corpo } });

describe('baseDoTeste', () => {
    it('atributo comum continua lendo a base do atributo', () => {
        expect(baseDoTeste({ forca: { base: 120 } }, 'forca')).toBe(120);
    });
    it('media das 4 energias', () => {
        expect(baseDoTeste(comEnergias(100, 200, 300, 400), ATRIBUTO_MEDIA_ENERGIAS)).toBe(250);
    });
    it('energia ausente conta como 0', () => {
        expect(baseDoTeste({ mana: { base: 400 } }, ATRIBUTO_MEDIA_ENERGIAS)).toBe(100);
    });
    it.each([[{}], [null], [undefined]])('ficha vazia (%s) da 0 sem NaN', (ficha) => {
        expect(baseDoTeste(ficha, ATRIBUTO_MEDIA_ENERGIAS)).toBe(0);
    });
    it('base em texto e somada como numero, sem concatenar', () => {
        expect(baseDoTeste(comEnergias('100', '100', '100', '100'), ATRIBUTO_MEDIA_ENERGIAS)).toBe(100);
    });
});

describe('testes poder e vontade', () => {
    it.each(['poder', 'vontade'])('%s usa a dezena da media', (id) => {
        expect(ehTesteValido(id)).toBe(true);
        expect(testePorId(id).attr).toBe(ATRIBUTO_MEDIA_ENERGIAS);
        expect(preparoDoTeste(comEnergias(100, 200, 300, 400), id).mod).toBe(modificadorDezena(250));
        expect(preparoDoTeste(comEnergias(100, 200, 300, 400), id).mod).toBe(25);
    });
    it.each(['poder', 'vontade'])('%s em ficha vazia: mod 0 e prof 0', (id) => {
        const p = preparoDoTeste({}, id);
        expect(p.mod).toBe(0);
        expect(p.prof).toBe(0);
    });
    it('proficiencia vale pelo id do teste', () => {
        expect(preparoDoTeste({ proficiencias: { vontade: 2 }, proficienciaBase: 3 }, 'vontade').prof).toBe(6);
    });
    it('ids unicos entre resistencias e pericias', () => {
        const ids = [...SAVES, ...SKILLS].map(t => t.id);
        expect(new Set(ids).size).toBe(ids.length);
    });
    it('rotulo do atributo', () => {
        expect(rotuloDoAtributoDeTeste(ATRIBUTO_MEDIA_ENERGIAS)).toBe('média das energias');
        expect(rotuloDoAtributoDeTeste('forca')).toBe('forca');
        expect(rotuloDoAtributoDeTeste(undefined)).toBe('');
    });
});
