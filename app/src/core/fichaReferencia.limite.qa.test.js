import { describe, it, expect } from 'vitest';
import { prepararFichaReferencia, lerReferencia, MAX_FICHA_REFERENCIA, VALIDADE_CACHE_REFERENCIA_MS } from './fichaReferencia';

describe('limites da ficha de referência', () => {
    it('constantes', () => {
        expect(MAX_FICHA_REFERENCIA).toBe(1_000_000);
        expect(VALIDADE_CACHE_REFERENCIA_MS).toBe(600_000);
    });
    it('corta só acima do limite e informa o tamanho original', () => {
        expect(prepararFichaReferencia('a'.repeat(MAX_FICHA_REFERENCIA))).toMatchObject({ cortado: false, tamanhoOriginal: MAX_FICHA_REFERENCIA });
        const r = prepararFichaReferencia('a'.repeat(MAX_FICHA_REFERENCIA + 1));
        expect(r).toMatchObject({ cortado: true, tamanhoOriginal: MAX_FICHA_REFERENCIA + 1 });
        expect(r.texto).toHaveLength(MAX_FICHA_REFERENCIA);
    });
    it.each([['Fogo:\n', 'fogo'], ['Fogo:\n', 'zzz'], ['Ab:\ncorpo\n', 'corpo']])('1M denso em títulos não estoura (%j, %s)', (u, q) => {
        const texto = u.repeat(Math.floor(MAX_FICHA_REFERENCIA / u.length));
        const t = Date.now();
        expect(() => lerReferencia(texto, q)).not.toThrow();
        expect(Date.now() - t).toBeLessThan(15000);
    }, 30000);
    it('título gigante decorado não trava', () => {
        const t = Date.now();
        lerReferencia(`# ${'='.repeat(100000)}a\nfogo`, 'fogo');
        expect(Date.now() - t).toBeLessThan(3000);
    });
});
