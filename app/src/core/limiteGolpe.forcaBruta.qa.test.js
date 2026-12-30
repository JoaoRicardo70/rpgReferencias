import { describe, it, expect, vi, afterEach } from 'vitest';
import { poderMuitoSuperior } from './forcaBruta.js';
import { registrarResolvedorNivelClasse } from './classesMecanicas.js';

vi.mock('./disputaPoder.js', async (importOriginal) => {
    const real = await importOriginal();
    const { getFatorPoderDoGolpe } = await import('./classesMecanicas.js');
    return { ...real, getPoderParaDisputa: (f, d, golpe) => f.__poder * (golpe ? getFatorPoderDoGolpe(f, golpe).fator : 1) };
});

const ass = (poder, ocultacao = 50) => ({ __poder: poder, bio: { classe: 'assassin' }, ocultacaoPoder: ocultacao });
const alvo = { poderCalculado: 1000 };
afterEach(() => registrarResolvedorNivelClasse(null));

describe('poderMuitoSuperior com o bonus limitado', () => {
    it('Assassin contra um igual: false', () => expect(poderMuitoSuperior(ass(1000), alvo)).toBe(false));
    it('2x o Poder de verdade: true (com ou sem ocultacao)', () => {
        expect(poderMuitoSuperior(ass(2000), alvo)).toBe(true);
        expect(poderMuitoSuperior(ass(2000, 0), alvo)).toBe(true);
    });
    it('sem o dobro de verdade: false, mesmo com o +50% do golpe', () => {
        expect(poderMuitoSuperior(ass(1300), alvo)).toBe(false);
        expect(poderMuitoSuperior(ass(1400), alvo)).toBe(false);
    });
    it('alvo mais forte ou sem Poder: false', () => {
        expect(poderMuitoSuperior(ass(1000), { poderCalculado: 9000 })).toBe(false);
        expect(poderMuitoSuperior(ass(1000), {})).toBe(false);
    });
    it('Grand contra um igual: o bonus da Classe so empata, nao vira o dobro', () => {
        registrarResolvedorNivelClasse(() => 'grand');
        expect(poderMuitoSuperior(ass(1000), alvo)).toBe(false);
    });
});
