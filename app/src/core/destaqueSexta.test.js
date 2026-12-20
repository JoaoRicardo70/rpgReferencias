import { describe, it, expect, vi } from 'vitest';
import { DURACAO_DESTAQUE, destinoDoDestaque, ehDestaque, rolarAteODestaque } from './destaqueSexta';

describe('destinoDoDestaque', () => {
    it('poderes abre o Grimório na página 1', () => {
        expect(destinoDoDestaque('poderes')).toEqual({ aba: 'aba-grimorio', paginaGrimorio: 1 });
    });
    it('ataquesElementais abre o Grimório na página 2', () => {
        expect(destinoDoDestaque('ataquesElementais')).toEqual({ aba: 'aba-grimorio', paginaGrimorio: 2 });
    });
    it('inventario abre a Ficha Definitiva na página 5', () => {
        expect(destinoDoDestaque('inventario')).toEqual({ aba: 'aba-Ficha Def', paginaFicha: 5 });
    });
    it.each([['combos'], ['followUps']])('%s abre a Ficha Definitiva no capítulo Combos da página 8', (c) => {
        expect(destinoDoDestaque(c)).toEqual({ aba: 'aba-Ficha Def', paginaFicha: 8, capituloFicha: 'combos' });
    });
    it.each([['followups'], [''], [undefined], [null], [42]])('campo %s não tem navegação', (c) => {
        expect(destinoDoDestaque(c)).toBeNull();
    });
});

describe('ehDestaque', () => {
    const base = 1_000_000;
    const d = { campo: 'poderes', id: 7, em: base };
    it('duração padrão é 8 s', () => expect(DURACAO_DESTAQUE).toBe(8000));
    it('mesmo campo e id dentro do prazo', () => {
        expect(ehDestaque(d, 'poderes', 7, base)).toBe(true);
        expect(ehDestaque(d, 'poderes', 7, base + 7999)).toBe(true);
        expect(ehDestaque(d, 'poderes', 7, base + 8000)).toBe(true); // exatamente 8 s ainda vale
    });
    it('expira depois de 8 s', () => {
        expect(ehDestaque(d, 'poderes', 7, base + 8001)).toBe(false);
    });
    it('compara ids como string (número x texto)', () => {
        expect(ehDestaque(d, 'poderes', '7', base)).toBe(true);
        expect(ehDestaque({ ...d, id: '7' }, 'poderes', 7, base)).toBe(true);
        expect(ehDestaque({ ...d, id: 'prop_1' }, 'poderes', 'prop_1', base)).toBe(true);
    });
    it('id diferente ou campo diferente não é destaque', () => {
        expect(ehDestaque(d, 'poderes', 8, base)).toBe(false);
        expect(ehDestaque(d, 'inventario', 7, base)).toBe(false);
    });
    it('sem destaque, ou id ausente: false', () => {
        expect(ehDestaque(null, 'poderes', 7, base)).toBe(false);
        expect(ehDestaque(undefined, 'poderes', 7, base)).toBe(false);
        expect(ehDestaque(d, 'poderes', undefined, base)).toBe(false);
        expect(ehDestaque(d, 'poderes', null, base)).toBe(false);
    });
    it('id 0 é um id válido', () => {
        expect(ehDestaque({ campo: 'poderes', id: 0, em: base }, 'poderes', 0, base)).toBe(true);
    });
    it('sem "em" (0/ausente) nunca expira', () => {
        expect(ehDestaque({ campo: 'poderes', id: 7 }, 'poderes', 7, base * 1000)).toBe(true);
        expect(ehDestaque({ campo: 'poderes', id: 7, em: 0 }, 'poderes', 7, base * 1000)).toBe(true);
    });
    it('usa Date.now() por padrão', () => {
        vi.useFakeTimers();
        try {
            vi.setSystemTime(new Date(2026, 0, 1));
            const em = Date.now();
            expect(ehDestaque({ campo: 'poderes', id: 1, em }, 'poderes', 1)).toBe(true);
            vi.advanceTimersByTime(8500);
            expect(ehDestaque({ campo: 'poderes', id: 1, em }, 'poderes', 1)).toBe(false);
        } finally { vi.useRealTimers(); }
    });
});

describe('rolarAteODestaque', () => {
    it('rola para o centro com animação suave', () => {
        const el = { scrollIntoView: vi.fn() };
        rolarAteODestaque(el);
        expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
    });
    it('null, sem scrollIntoView ou não-função: não quebra', () => {
        expect(() => rolarAteODestaque(null)).not.toThrow();
        expect(() => rolarAteODestaque({})).not.toThrow();
        expect(() => rolarAteODestaque({ scrollIntoView: 'x' })).not.toThrow();
    });
    it('se as opções falharem, tenta sem opções', () => {
        const el = { scrollIntoView: vi.fn().mockImplementationOnce(() => { throw new Error('x'); }) };
        rolarAteODestaque(el);
        expect(el.scrollIntoView).toHaveBeenCalledTimes(2);
        expect(el.scrollIntoView).toHaveBeenLastCalledWith();
    });
});
