import { describe, it, expect } from 'vitest';
import { pontoDaRegua, medirRegua, textoDaRegua, teclaDaRegua } from './regua3D';

describe('pontoDaRegua', () => {
    it('normaliza: arredonda casas, mantém z, nome opcional', () => {
        expect(pontoDaRegua({ x: 1.4, y: 2.6, z: 3, nome: 'Ana' })).toEqual({ x: 1, y: 3, z: 3, nome: 'Ana' });
        expect(pontoDaRegua({ x: 0, y: 0 })).toEqual({ x: 0, y: 0, z: 0, nome: null });
    });
    it('z negativo vira 0; z inválido vira 0', () => {
        expect(pontoDaRegua({ x: 0, y: 0, z: -5 }).z).toBe(0);
        expect(pontoDaRegua({ x: 0, y: 0, z: 'abc' }).z).toBe(0);
        expect(pontoDaRegua({ x: 0, y: 0, z: undefined }).z).toBe(0);
    });
    it('pontos inválidos devolvem null', () => {
        expect(pontoDaRegua(null)).toBeNull();
        expect(pontoDaRegua(undefined)).toBeNull();
        expect(pontoDaRegua({})).toBeNull();
        expect(pontoDaRegua({ x: 1 })).toBeNull();
        expect(pontoDaRegua({ x: 'a', y: 1 })).toBeNull();
        expect(pontoDaRegua({ x: NaN, y: 1 })).toBeNull();
        expect(pontoDaRegua({ x: 1, y: Infinity })).toBeNull();
    });
    it('aceita números como string', () => {
        expect(pontoDaRegua({ x: '2', y: '3', z: '1.5' })).toEqual({ x: 2, y: 3, z: 1.5, nome: null });
    });
});

describe('medirRegua', () => {
    it('usa a maior distância entre x e y; metros = casas × escala', () => {
        const m = medirRegua({ x: 0, y: 0 }, { x: 6, y: 2 }, 1.5);
        expect(m).toMatchObject({ casas: 6, metros: 9, subida: 0, alcance: null, dentro: null });
    });
    it('altura conta em casas (floor(dz/escala))', () => {
        const m = medirRegua({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 9 }, 1.5);
        expect(m.casas).toBe(6);
        expect(m.subida).toBe(9);
    });
    it('subida negativa ao descer', () => {
        expect(medirRegua({ x: 0, y: 0, z: 6 }, { x: 0, y: 0, z: 3 }).subida).toBe(-3);
    });
    it('z negativo é limitado a 0 antes de medir', () => {
        expect(medirRegua({ x: 0, y: 0, z: -10 }, { x: 0, y: 0, z: 0 }).subida).toBe(0);
    });
    it('escala padrão 1.5 quando omitida, 0, negativa ou inválida', () => {
        const a = { x: 0, y: 0 }; const b = { x: 4, y: 0 };
        expect(medirRegua(a, b).metros).toBe(6);
        expect(medirRegua(a, b, 0).metros).toBe(6);
        expect(medirRegua(a, b, -2).metros).toBe(6);
        expect(medirRegua(a, b, 'x').metros).toBe(6);
    });
    it('escala customizada e arredondamento a 0,1', () => {
        expect(medirRegua({ x: 0, y: 0 }, { x: 3, y: 0 }, 0.5).metros).toBe(1.5);
        expect(medirRegua({ x: 0, y: 0 }, { x: 3, y: 0 }, 0.333).metros).toBe(1);
    });
    it('dentro/fora do alcance; igual ao alcance é dentro', () => {
        const a = { x: 0, y: 0 };
        expect(medirRegua(a, { x: 8, y: 0 }, 1.5, 8)).toMatchObject({ alcance: 8, dentro: true });
        expect(medirRegua(a, { x: 9, y: 0 }, 1.5, 8)).toMatchObject({ alcance: 8, dentro: false });
    });
    it('alcance ausente/zero/inválido → dentro null', () => {
        const a = { x: 0, y: 0 }; const b = { x: 2, y: 0 };
        for (const al of [null, undefined, 0, -1, 'abc', NaN]) {
            expect(medirRegua(a, b, 1.5, al)).toMatchObject({ alcance: null, dentro: null });
        }
    });
    it('pontos inválidos → null', () => {
        expect(medirRegua(null, { x: 0, y: 0 })).toBeNull();
        expect(medirRegua({ x: 0, y: 0 }, null)).toBeNull();
        expect(medirRegua({}, {})).toBeNull();
    });
    it('mesma casa → 0 casas', () => {
        expect(medirRegua({ x: 2, y: 2 }, { x: 2, y: 2 })).toMatchObject({ casas: 0, metros: 0, subida: 0 });
    });
});

describe('textoDaRegua', () => {
    const base = { casas: 6, metros: 9, subida: 0, alcance: null, dentro: null };
    it('vazio sem medida', () => {
        expect(textoDaRegua(null)).toBe('');
        expect(textoDaRegua(undefined)).toBe('');
    });
    it('plural e singular', () => {
        expect(textoDaRegua(base)).toBe('6 casas · 9 m');
        expect(textoDaRegua({ ...base, casas: 1, metros: 1.5 })).toBe('1 casa · 1,5 m');
        expect(textoDaRegua({ ...base, casas: 0, metros: 0 })).toBe('0 casas · 0 m');
    });
    it('vírgula decimal', () => {
        expect(textoDaRegua({ ...base, metros: 7.5, subida: 2.5 })).toBe('6 casas · 7,5 m · ↑ 2,5 m');
    });
    it('seta para cima e para baixo (valor absoluto)', () => {
        expect(textoDaRegua({ ...base, subida: 3 })).toContain('↑ 3 m');
        const d = textoDaRegua({ ...base, subida: -3 });
        expect(d).toContain('↓ 3 m');
        expect(d).not.toContain('↑');
        expect(d).not.toContain('-3');
    });
    it('✅ no alcance e ❌ fora do alcance', () => {
        expect(textoDaRegua({ ...base, alcance: 8, dentro: true })).toBe('6 casas · 9 m · ✅ no alcance (8)');
        expect(textoDaRegua({ ...base, alcance: 4, dentro: false })).toBe('6 casas · 9 m · ❌ fora do alcance (4)');
    });
    it('texto completo conforme a doc', () => {
        expect(textoDaRegua({ casas: 6, metros: 9, subida: 3, alcance: 8, dentro: true })).toBe('6 casas · 9 m · ↑ 3 m · ✅ no alcance (8)');
    });
    it('prefixo com o nome do alvo', () => {
        expect(textoDaRegua(base, 'Bruno')).toBe('até Bruno: 6 casas · 9 m');
        expect(textoDaRegua(base, null)).toBe('6 casas · 9 m');
        expect(textoDaRegua(base, '')).toBe('6 casas · 9 m');
    });
});

describe('teclaDaRegua', () => {
    const ev = (o = {}) => ({ code: 'KeyR', target: { tagName: 'DIV' }, ...o });
    it('só KeyR', () => {
        expect(teclaDaRegua(ev())).toBe(true);
        expect(teclaDaRegua(ev({ code: 'KeyT' }))).toBe(false);
        expect(teclaDaRegua(ev({ code: 'Escape' }))).toBe(false);
    });
    it('sem modificadores nem repeat', () => {
        expect(teclaDaRegua(ev({ ctrlKey: true }))).toBe(false);
        expect(teclaDaRegua(ev({ altKey: true }))).toBe(false);
        expect(teclaDaRegua(ev({ metaKey: true }))).toBe(false);
        expect(teclaDaRegua(ev({ repeat: true }))).toBe(false);
    });
    it('shift não bloqueia', () => {
        expect(teclaDaRegua(ev({ shiftKey: true }))).toBe(true);
    });
    it('não dispara em campos de texto', () => {
        for (const tagName of ['INPUT', 'textarea', 'Select']) expect(teclaDaRegua(ev({ target: { tagName } }))).toBe(false);
        expect(teclaDaRegua(ev({ target: { tagName: 'DIV', isContentEditable: true } }))).toBe(false);
    });
    it('sem target ou sem evento', () => {
        expect(teclaDaRegua({ code: 'KeyR' })).toBe(true);
        expect(teclaDaRegua(null)).toBe(false);
        expect(teclaDaRegua(undefined)).toBe(false);
    });
});
