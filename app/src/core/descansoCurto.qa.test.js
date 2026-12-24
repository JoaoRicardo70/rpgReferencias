import { describe, it, expect } from 'vitest';
import { percDescansoCurto, motivoSemDescansoCurto, descansarCurto, VITAIS_DO_DESCANSO_CURTO } from './descansoCurto';
import { getTetoExibidoComFator } from './vitals';

const vital = () => ({ base: 1000000, atual: 0 });
const passiva = (...valores) => [{ nome: 'p', efeitos: valores.map(valor => ({ atributo: 'descanso_curto', propriedade: 'base', valor })) }];
const ficha = (perc = 25, extra = {}) => {
    const f = { passivas: perc === null ? [] : passiva(perc), vida: vital(), mana: vital(), aura: vital(), chakra: vital(), corpo: vital(), ...extra };
    return f;
};
const teto = (f, k) => getTetoExibidoComFator(k, f);
const comMetade = (f) => { VITAIS_DO_DESCANSO_CURTO.forEach(k => { if (f[k]) f[k].atual = teto(f, k) * 0.5; }); return f; };

describe('percDescansoCurto', () => {
    it('soma efeitos e para em 100', () => {
        expect(percDescansoCurto({ passivas: passiva(25, 10) })).toBe(35);
        expect(percDescansoCurto({ passivas: passiva(80, 80) })).toBe(100);
    });
    it('negativo, lixo, ficha vazia e nula: 0', () => {
        expect(percDescansoCurto({ passivas: passiva(-30) })).toBe(0);
        expect(percDescansoCurto({ passivas: passiva('abc') })).toBe(0);
        expect(percDescansoCurto({})).toBe(0);
        expect(percDescansoCurto(null)).toBe(0);
    });
});

describe('motivoSemDescansoCurto e descansarCurto', () => {
    it('recupera a % do maximo nas 5 barras', () => {
        const f = comMetade(ficha(25));
        const ganhos = descansarCurto(f);
        expect(ganhos.map(g => g.key)).toEqual(VITAIS_DO_DESCANSO_CURTO);
        VITAIS_DO_DESCANSO_CURTO.forEach(k => {
            expect(teto(f, k)).toBeGreaterThan(0);
            expect(f[k].atual).toBeCloseTo(teto(f, k) * 0.75, 0);
        });
    });
    it('para no teto', () => {
        const f = ficha(100);
        VITAIS_DO_DESCANSO_CURTO.forEach(k => { f[k].atual = teto(f, k) - 1; });
        descansarCurto(f);
        VITAIS_DO_DESCANSO_CURTO.forEach(k => expect(f[k].atual).toBe(teto(f, k)));
    });
    it('energia acima do teto nao perde nada', () => {
        const f = comMetade(ficha(25));
        const acima = teto(f, 'mana') * 2;
        f.mana.atual = acima;
        const ganhos = descansarCurto(f);
        expect(f.mana.atual).toBe(acima);
        expect(ganhos.map(g => g.key)).not.toContain('mana');
    });
    it('em luta recusa e nao muda nada', () => {
        const f = comMetade(ficha(25, { iniciativa: 12 }));
        const antes = JSON.stringify(f);
        expect(motivoSemDescansoCurto(f)).toContain('meio da luta');
        expect(descansarCurto(f)).toEqual([]);
        expect(JSON.stringify(f)).toBe(antes);
    });
    it('Vida 0 recusa', () => {
        const f = comMetade(ficha(25));
        f.vida.atual = 0;
        expect(motivoSemDescansoCurto(f)).toContain('Vida em 0');
        expect(descansarCurto(f)).toEqual([]);
    });
    it('sem o efeito recusa', () => {
        const f = comMetade(ficha(null));
        expect(motivoSemDescansoCurto(f)).toContain('não tem Descanso curto');
        expect(descansarCurto(f)).toEqual([]);
    });
    it('barra inexistente e ignorada; tudo cheio devolve []', () => {
        const f = comMetade(ficha(25));
        delete f.aura;
        expect(descansarCurto(f).map(g => g.key)).not.toContain('aura');
        VITAIS_DO_DESCANSO_CURTO.forEach(k => { if (f[k]) f[k].atual = teto(f, k); });
        expect(descansarCurto(f)).toEqual([]);
    });
    it('nao zera recargas, usos nem fadiga', () => {
        const f = comMetade(ficha(25, { combate: { fadigaExtra: 5 }, poderes: [{ id: 1, recargaRestante: 2 }] }));
        descansarCurto(f);
        expect(f.combate.fadigaExtra).toBe(5);
        expect(f.poderes[0].recargaRestante).toBe(2);
    });
});
