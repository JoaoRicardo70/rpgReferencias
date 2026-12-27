import { describe, it, expect } from 'vitest';
import { NIVEIS_LIMITE_DADOS } from './limiteDados';
import { custoPadraoDaTecnica, REGUA_PADRAO_SEM_NIVEL, FAIXAS_CUSTO } from './custoPadrao';

const PISOS = {
    basicos: [5, 50], basicos_verdadeiros: [50, 150], avancados: [150, 300], avancados_verdadeiros: [300, 750],
    primordiais: [300, 750], primordiais_verdadeiros: [750, 1250], absolutos: [1250, 1750], astrais: [1750, 2500],
    kekkei_genkai: [150, 400], kekkei_touta: [400, 800],
};
// dano = qtd x 1 face, para acertar qualquer valor inteiro.
const custo = (elemento, dano, extra = {}) => custoPadraoDaTecnica({ elemento, dadosExtraQtd: dano, dadosExtraFaces: 1, ...extra });

describe('pisos dos níveis', () => {
    it('todos os níveis têm 0 <= piso < limite, na ordem combinada', () => {
        expect(NIVEIS_LIMITE_DADOS.map(n => n.id)).toEqual(Object.keys(PISOS));
        for (const n of NIVEIS_LIMITE_DADOS) {
            expect(n.piso).toBeGreaterThanOrEqual(0);
            expect(n.piso).toBeLessThan(n.limite);
            expect([n.id, n.piso, n.limite]).toEqual([n.id, ...PISOS[n.id]]);
        }
    });
    it('cada piso é o teto do nível anterior', () => {
        const de = Object.fromEntries(NIVEIS_LIMITE_DADOS.map(n => [n.id, n]));
        const cadeia = ['basicos', 'basicos_verdadeiros', 'avancados', 'avancados_verdadeiros'];
        cadeia.slice(1).forEach((id, i) => expect(de[id].piso).toBe(de[cadeia[i]].limite));
        expect(de.primordiais.piso).toBe(de.avancados.limite);
        expect(de.primordiais_verdadeiros.piso).toBe(de.primordiais.limite);
        expect(de.absolutos.piso).toBe(de.primordiais_verdadeiros.limite);
        expect(de.astrais.piso).toBe(de.absolutos.limite);
        expect(de.kekkei_genkai.piso).toBe(de.basicos_verdadeiros.limite);
        expect(de.kekkei_touta.piso).toBe(de.kekkei_genkai.limite);
    });
});

describe.each([
    // elemento, min, max, piso, teto, [[dano perto do meio, custo]]
    ['Fogo', 1, 10, 5, 50, [[27, 5], [28, 6]]],
    ['Madeira', 25, 35, 150, 400, [[275, 30]]],
    ['Vida', 1, 100, 1750, 2500, [[2125, 51]]],
])('custo por faixa de dano: %s', (el, min, max, piso, teto, meios) => {
    it('mínimo no piso e abaixo dele', () => {
        for (const d of [0, 1, piso - 1, piso]) expect([d, custo(el, d).custo]).toEqual([d, min]);
    });
    it('máximo no teto e acima dele', () => {
        for (const d of [teto, teto + 1, teto * 3]) expect([d, custo(el, d).custo]).toEqual([d, max]);
    });
    it('meio da faixa', () => {
        for (const [d, c] of meios) expect([d, custo(el, d).custo]).toEqual([d, c]);
    });
    it('expõe piso, limite e dano', () => {
        expect(custo(el, piso + 1)).toMatchObject({ base: 'dados', piso, limite: teto, dano: piso + 1 });
    });
    it('limiteDados próprio é ignorado em níveis', () => {
        for (const d of [piso, teto - 1, teto]) {
            expect(custo(el, d, { limiteDados: 100000 })).toEqual(custo(el, d));
            expect(custo(el, d, { limiteDados: 10 })).toEqual(custo(el, d));
        }
    });
    it('sem dados ou dados inválidos = mínimo', () => {
        expect(custoPadraoDaTecnica({ elemento: el }).custo).toBe(min);
        expect(custoPadraoDaTecnica({ elemento: el, dadosQtd: 'x', dadosFaces: -5 }).custo).toBe(min);
    });
});

describe('categorias sem nível não têm piso', () => {
    it.each(['Ki', 'Magia de Sangue'])('%s: régua padrão a partir de 0', (el) => {
        const f = custo(el, 0).faixa;
        expect(FAIXAS_CUSTO).toContain(f);
        for (const d of [0, 5, 75, 375, REGUA_PADRAO_SEM_NIVEL]) {
            expect(custo(el, d)).toMatchObject({ piso: 0, limite: REGUA_PADRAO_SEM_NIVEL, custo: Math.round(f.min + (f.max - f.min) * d / REGUA_PADRAO_SEM_NIVEL) });
        }
    });
    it.each(['Ki', 'Magia de Sangue'])('%s: o limiteDados próprio vale, sem piso', (el) => {
        const r = custo(el, 50, { limiteDados: 100 });
        expect(r).toMatchObject({ piso: 0, limite: 100, fracao: 0.5 });
    });
    it('custo fixo e por ciclo expõem piso 0', () => {
        expect(custoPadraoDaTecnica({ elemento: 'Zona' }).piso).toBe(0);
        expect(custoPadraoDaTecnica({ elemento: 'Magias de 3º Ciclo' }).piso).toBe(0);
    });
});
