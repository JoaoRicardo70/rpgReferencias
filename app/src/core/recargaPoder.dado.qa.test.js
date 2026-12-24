import { describe, it, expect, vi, afterEach } from 'vitest';
import { normalizarRecargaConfig, sortearRecarga, recargaDigitadaInvalida, descreverRecargaConfig, descreverRecarga, iniciarRecarga } from './recargaPoder';
import { normalizarHabilidade, usarHabilidade, recargaDaHabilidade, descreverLimites } from './habilidadesPoder';
import { usarDireto } from './usoDireto';
import { prepararImportacao } from './importadorIA';
import { normalizarPoder, normalizarHabilidadesInternas } from './sextaFeiraCriacao';

afterEach(() => vi.restoreAllMocks());

describe('normalizarRecargaConfig', () => {
    it.each([[3, 3], ['3', 3], ['2,9', 2], [500, 99], [0, 0], ['', 0], [null, 0], [undefined, 0], [-2, 0], ['abc', 0],
        ['1d4+1', '1d4+1'], [' 2 D 6 ', '2d6'], ['1d4+0', '1d4'], ['d4', 0], ['1d4-1', 0], ['0d4', 0], ['21d4', 0], ['1d101', 0]])('%s => %s', (entrada, saida) => {
        expect(normalizarRecargaConfig(entrada)).toBe(saida);
    });
});

describe('recargaDigitadaInvalida', () => {
    it.each(['', '  ', '0', 0, null, undefined, '3', 3, '1d4+1', '2d6'])('%s e valido', (v) => expect(recargaDigitadaInvalida(v)).toBe(false));
    it.each(['d4', '1d4-1', 'abc', '-2', '0d6', '1d4+1+1'])('%s e invalido', (v) => expect(recargaDigitadaInvalida(v)).toBe(true));
});

describe('sortearRecarga', () => {
    it('extremos do dado com rng fixo', () => {
        expect(sortearRecarga('1d4+1', () => 0)).toBe(2);
        expect(sortearRecarga('1d4+1', () => 0.999999)).toBe(5);
        expect(sortearRecarga('3d6', () => 0.5)).toBe(12);
    });
    it('teto de 99', () => expect(sortearRecarga('20d100+99', () => 0.999)).toBe(99));
    it('numero passa direto sem rolar', () => {
        const rng = vi.fn();
        expect(sortearRecarga(3, rng)).toBe(3);
        expect(sortearRecarga('lixo', rng)).toBe(0);
        expect(rng).not.toHaveBeenCalled();
    });
    it('textos de selo', () => {
        expect(descreverRecargaConfig('1d4+1')).toBe('⏳ recarga de 1d4+1 turnos');
        expect(descreverRecargaConfig(1)).toBe('⏳ recarga de 1 turno');
        expect(descreverRecargaConfig(0)).toBe('');
        expect(descreverRecarga({ recargaTurnos: '1d4', recargaRestante: 3 })).toBe('⏳ recarga 3');
    });
    it('iniciarRecarga grava o sorteado e preserva a configuracao', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.999999);
        const p = { recargaTurnos: '1d4+1' };
        iniciarRecarga(p);
        expect(p).toEqual({ recargaTurnos: '1d4+1', recargaRestante: 5 });
    });
});

describe('Habilidade com recarga em dado', () => {
    it('de dentro do Poder: grava o texto, sorteia ao usar', () => {
        const hab = normalizarHabilidade({ id: 'h', nome: 'Golpe', recargaTurnos: '1d4+1' });
        expect(hab.recargaTurnos).toBe('1d4+1');
        const poder = { id: 'p', nome: 'P', ativa: true, habilidades: [hab] };
        const f = { poderes: [poder], combate: {} };
        expect(descreverLimites(f, poder, hab)).toContain('⏳ recarga de 1d4+1 turnos');
        vi.spyOn(Math, 'random').mockReturnValue(0);
        expect(usarHabilidade(f, 'p', 'h').ok).toBe(true);
        expect(recargaDaHabilidade(f, poder, hab)).toBe(2);
        expect(usarHabilidade(f, 'p', 'h').ok).toBe(false);
    });
    it('de uso direto: sorteia ao usar', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.999999);
        const f = { poderes: [{ id: 1, nome: 'Bote', uso: 'direto', recargaTurnos: '1d4+1' }], combate: {} };
        const r = usarDireto(f, 1);
        expect(r.motivo).toBe('');
        expect(f.poderes[0].recargaRestante).toBe(5);
        expect(usarDireto(f, 1).ok).toBe(false);
    });
});

describe('importadores aceitam numero e texto', () => {
    it.each([[3, 3], ['3', 3], ['1d4+1', '1d4+1']])('Sexta-Feira Poder %s', (entrada, saida) => {
        const r = normalizarPoder({ nome: 'X', descricao: 'd', recargaTurnos: entrada });
        expect(r.objeto.recargaTurnos).toBe(saida);
    });
    it.each([[3, 3], ['3', 3], ['1d4+1', '1d4+1']])('Importador IA %s', (entrada, saida) => {
        const [i] = prepararImportacao([{ nome: 'X', descricao: 'd', recargaTurnos: entrada }]);
        expect(i.objeto.recargaTurnos).toBe(saida);
    });
    it('habilidades de dentro: dado sem aviso', () => {
        const avisos = [];
        const [h] = normalizarHabilidadesInternas([{ nome: 'A', recargaTurnos: '1d4+1' }], avisos);
        expect(h.recargaTurnos).toBe('1d4+1');
        expect(avisos.join(' ')).not.toMatch(/recarga/i);
    });
    it('habilidades de dentro: numero acima do limite avisa', () => {
        const avisos = [];
        const [h] = normalizarHabilidadesInternas([{ nome: 'A', recargaTurnos: 500 }], avisos);
        expect(h.recargaTurnos).toBe(99);
        expect(avisos.join(' ')).toMatch(/recarga 500/);
    });
    it('dado invalido nao grava recarga', () => {
        expect(normalizarPoder({ nome: 'X', descricao: 'd', recargaTurnos: '1d4-1' }).objeto.recargaTurnos).toBeUndefined();
    });
});
