import { describe, it, expect } from 'vitest';
import { somarPontosPrestigio, lerQuantidadePrestigio, MAX_PRESTIGIO_LOTE } from './prestigioDistribuicao';

describe('somarPontosPrestigio', () => {
    it('soma positivo', () => expect(somarPontosPrestigio(5, 3)).toBe(8));
    it('subtrai', () => expect(somarPontosPrestigio(5, -2)).toBe(3));
    it('nunca fica abaixo de 0', () => expect(somarPontosPrestigio(2, -10)).toBe(0));
    it('atual indefinido/nulo/NaN vira 0', () => {
        expect(somarPontosPrestigio(undefined, 4)).toBe(4);
        expect(somarPontosPrestigio(null, 4)).toBe(4);
        expect(somarPontosPrestigio('abc', 4)).toBe(4);
    });
    it('atual negativo conta como 0', () => expect(somarPontosPrestigio(-5, 3)).toBe(3));
    it('arredonda para inteiro', () => {
        expect(somarPontosPrestigio(2.9, 1.9)).toBe(3);
        expect(Number.isInteger(somarPontosPrestigio(1.5, 0.5))).toBe(true);
    });
    it('delta inválido não altera', () => {
        expect(somarPontosPrestigio(7, undefined)).toBe(7);
        expect(somarPontosPrestigio(7, 'x')).toBe(7);
    });
    it('aceita strings numéricas', () => expect(somarPontosPrestigio('5', '2')).toBe(7));
});

describe('lerQuantidadePrestigio', () => {
    it('inteiro positivo', () => expect(lerQuantidadePrestigio('5')).toBe(5));
    it('aceita número', () => expect(lerQuantidadePrestigio(12)).toBe(12));
    it('vírgula decimal é aceita', () => expect(lerQuantidadePrestigio('3,7')).toBe(3));
    it('ponto decimal', () => expect(lerQuantidadePrestigio('3.7')).toBe(3));
    it('zero, negativo, vazio, nulo, lixo => 0', () => {
        for (const v of ['0', '-4', '', null, undefined, 'abc', '0,5', NaN]) expect(lerQuantidadePrestigio(v)).toBe(0);
    });
    it('limita ao máximo', () => {
        expect(MAX_PRESTIGIO_LOTE).toBe(100000);
        expect(lerQuantidadePrestigio('100000')).toBe(100000);
        expect(lerQuantidadePrestigio('999999999')).toBe(100000);
    });
    it('Infinity => limitado ou 0, nunca acima do teto', () => {
        expect(lerQuantidadePrestigio('Infinity')).toBeLessThanOrEqual(100000);
    });
});
