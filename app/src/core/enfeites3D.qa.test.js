import { describe, it, expect } from 'vitest';
import { enfeitesEmVolta, blocosEmVolta, alturaMaximaNaDistancia, distanciaAteOTabuleiro, densidadeNaDistancia, ALCANCE_DOS_ENFEITES, FOLGA_DA_BORDA, DENSIDADE_NO_FIM, ALTURA_NA_BORDA, SUBIDA_POR_CASA } from './enfeites3D';
import { BIOMAS, terrenoEm, planoDoBioma } from './cenariosGerados';
import { casasDoObjeto } from './obstaculos';

const LADO = 30;
const fundo = (bioma, semente = 7, detalhe = 'elaborado') => ({ bioma, semente, detalhe });
const TODOS = BIOMAS.map(b => b.id);

describe('helpers', () => {
    it('distanciaAteOTabuleiro: 0 dentro, euclidiana fora', () => {
        expect(distanciaAteOTabuleiro(10, 10, 30)).toBe(0);
        expect(distanciaAteOTabuleiro(-3, 10, 30)).toBe(3);
        expect(distanciaAteOTabuleiro(33, 34, 30)).toBe(5);
        expect(distanciaAteOTabuleiro(30, 30, 30)).toBe(0);
    });
    it('densidadeNaDistancia: 1 na borda, 0.25 no fim, linear, clamp e alcance inválido', () => {
        expect(densidadeNaDistancia(0, 24)).toBe(1);
        expect(densidadeNaDistancia(24, 24)).toBeCloseTo(DENSIDADE_NO_FIM);
        expect(densidadeNaDistancia(12, 24)).toBeCloseTo(0.625);
        expect(densidadeNaDistancia(99, 24)).toBeCloseTo(DENSIDADE_NO_FIM);
        expect(densidadeNaDistancia(-5, 24)).toBe(1);
        expect(densidadeNaDistancia(5, 0)).toBe(0);
        expect(densidadeNaDistancia(5, NaN)).toBe(0);
    });
    it('alturaMaximaNaDistancia: sobe com a distância, trata entrada ruim', () => {
        expect(alturaMaximaNaDistancia(0)).toBe(ALTURA_NA_BORDA);
        expect(alturaMaximaNaDistancia(10)).toBeCloseTo(ALTURA_NA_BORDA + 10 * SUBIDA_POR_CASA);
        expect(alturaMaximaNaDistancia(-4)).toBe(ALTURA_NA_BORDA);
        expect(alturaMaximaNaDistancia('x')).toBe(ALTURA_NA_BORDA);
        expect(alturaMaximaNaDistancia(undefined)).toBe(ALTURA_NA_BORDA);
    });
});

describe('enfeitesEmVolta', () => {
    it('entradas inválidas -> []', () => {
        expect(enfeitesEmVolta(null, LADO)).toEqual([]);
        expect(enfeitesEmVolta({ bioma: 'lua', semente: 1 }, LADO)).toEqual([]);
        expect(enfeitesEmVolta(fundo('floresta'), 0)).toEqual([]);
        expect(enfeitesEmVolta(fundo('floresta'), -5)).toEqual([]);
        expect(enfeitesEmVolta(fundo('floresta'), NaN)).toEqual([]);
        expect(enfeitesEmVolta(fundo('floresta'), 'abc')).toEqual([]);
        expect(enfeitesEmVolta(undefined, undefined)).toEqual([]);
    });
    it('céu não tem objetos 3D: vazio', () => {
        expect(enfeitesEmVolta(fundo('ceu'), LADO)).toEqual([]);
    });
    it('é determinístico (mesmo fundo e mapa => mesma lista) e a semente muda o resultado', () => {
        const a = enfeitesEmVolta(fundo('cidade', 11), LADO);
        const b = enfeitesEmVolta(fundo('cidade', 11), LADO);
        expect(a).toEqual(b);
        expect(a.length).toBeGreaterThan(0);
        expect(enfeitesEmVolta(fundo('cidade', 12), LADO)).not.toEqual(a);
    });
    it('semente inválida cai na semente 1 (igual entre si)', () => {
        expect(enfeitesEmVolta(fundo('floresta', 'x'), LADO)).toEqual(enfeitesEmVolta(fundo('floresta', 1), LADO));
    });
    it('mapSize menor gera menos enfeites que um maior', () => {
        expect(enfeitesEmVolta(fundo('floresta'), 10).length).toBeLessThan(enfeitesEmVolta(fundo('floresta'), 30).length);
    });
    TODOS.filter(b => b !== 'ceu').forEach((id) => {
        ['simples', 'elaborado'].forEach((detalhe) => {
            describe(`${id} ${detalhe}`, () => {
                const f = fundo(id, 21, detalhe);
                const lista = enfeitesEmVolta(f, LADO);
                const alcance = Math.round(LADO * ALCANCE_DOS_ENFEITES);
                const realista = detalhe === 'elaborado';
                it('tem enfeites; só tipos 3D (o único que pode virar nada é a pedrinha < 0.5, abaixo do mínimo)', () => {
                    expect(lista.length).toBeGreaterThan(0);
                    lista.forEach((o) => {
                        if (casasDoObjeto(o)) return;
                        expect(o.tipo).toBe('pedra');
                        expect(o.tamanho).toBeLessThan(0.5);
                    });
                    expect(lista.some(o => casasDoObjeto(o))).toBe(true);
                });
                it('todos fora do tabuleiro com margem (FOLGA_DA_BORDA) e dentro do alcance', () => {
                    lista.forEach((o) => {
                        expect(distanciaAteOTabuleiro(o.x, o.y, LADO)).toBeGreaterThanOrEqual(FOLGA_DA_BORDA);
                        expect(o.x).toBeGreaterThanOrEqual(-alcance); expect(o.x).toBeLessThanOrEqual(LADO + alcance);
                        expect(o.y).toBeGreaterThanOrEqual(-alcance); expect(o.y).toBeLessThanOrEqual(LADO + alcance);
                    });
                });
                it('sobre terreno sólido (ou rua, quando o plano pede)', () => {
                    const planos = planoDoBioma(id, realista);
                    lista.forEach((o) => {
                        const t = terrenoEm(id, o.x, o.y, f.semente, true, realista);
                        const plano = planos.find(p => p.tipo === o.tipo && p.em === 'rua');
                        if (plano) expect(['rua', true].includes(t.solo === 'rua' ? 'rua' : t.solido)).toBe(true);
                        else expect(t.solido || planos.some(p => p.tipo === o.tipo && p.em === 'rua')).toBe(true);
                    });
                });
                it('respeita a distância mínima do plano entre objetos do mesmo tipo', () => {
                    const planos = planoDoBioma(id, realista);
                    const distMinDe = (tipo) => Math.max(...planos.filter(p => p.tipo === tipo).map(p => p.distMin ?? 1.4));
                    for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
                        const a = lista[i]; const b = lista[j];
                        const dist = Math.hypot(a.x - b.x, a.y - b.y);
                        const minimo = Math.min(...planos.filter(p => p.tipo === a.tipo).map(p => p.distMin ?? 1.4));
                        if (a.tipo === b.tipo && dist < minimo) throw new Error(`${a.tipo} a ${dist} < ${minimo} (max ${distMinDe(a.tipo)})`);
                    }
                });
            });
        });
    });
    it('densidade cai com a distância: faixa perto da borda mais povoada que a faixa final (média de vários biomas)', () => {
        let perto = 0; let longe = 0;
        const alcance = Math.round(LADO * ALCANCE_DOS_ENFEITES);
        ['floresta', 'cidade', 'planicie', 'vila', 'rochoso', 'neve'].forEach((id) => [1, 2, 3, 4].forEach((s) => {
            enfeitesEmVolta(fundo(id, s), LADO).forEach((o) => {
                const d = distanciaAteOTabuleiro(o.x, o.y, LADO);
                // áreas das faixas: [0,8) e [alcance-8, alcance] (as faixas mais externas são maiores, então normalizamos)
                const area = (a, b) => (LADO + 2 * b) ** 2 - (LADO + 2 * a) ** 2;
                if (d < 8) perto += 1 / area(0, 8);
                else if (d >= alcance - 8) longe += 1 / area(alcance - 8, alcance);
            });
        }));
        expect(perto).toBeGreaterThan(longe);
    });
});

describe('blocosEmVolta', () => {
    const f = fundo('cidade', 5);
    it('entradas inválidas -> []', () => {
        expect(blocosEmVolta(null, LADO, 1.5)).toEqual([]);
        expect(blocosEmVolta({ bioma: 'x' }, LADO, 1.5)).toEqual([]);
        expect(blocosEmVolta(f, 0, 1.5)).toEqual([]);
        expect(blocosEmVolta(f, undefined, 1.5)).toEqual([]);
        expect(blocosEmVolta(f, -1, 1.5)).toEqual([]);
    });
    TODOS.forEach((id) => {
        it(`${id}: nenhuma casa dentro do tabuleiro; altura <= teto da distância e > 0; formato do relevo`, () => {
            const blocos = blocosEmVolta(fundo(id, 9), LADO, 1.5);
            if (id === 'ceu') { expect(blocos).toEqual([]); return; }
            expect(blocos.length).toBeGreaterThan(0);
            const vistos = new Set();
            blocos.forEach((b) => {
                expect(b.x >= 0 && b.y >= 0 && b.x < LADO && b.y < LADO).toBe(false);
                const d = Math.hypot(Math.max(-(b.x + 0.5), 0, b.x + 0.5 - LADO), Math.max(-(b.y + 0.5), 0, b.y + 0.5 - LADO));
                expect(b.altura).toBeGreaterThan(0);
                expect(b.altura).toBeLessThanOrEqual(alturaMaximaNaDistancia(d) + 1e-9);
                expect(b.tipo).toBe('enfeite');
                expect(typeof b.forma).toBe('string');
                expect(Number.isInteger(b.variante)).toBe(true);
                expect(b.metros).toBeGreaterThan(0);
                const k = `${b.x}_${b.y}`; expect(vistos.has(k)).toBe(false); vistos.add(k); // uma coluna por casa
            });
        });
    });
    it('a altura respeita a escala (mais metros por casa => mais baixo) e o teto', () => {
        const a = blocosEmVolta(f, LADO, 1.5); const b = blocosEmVolta(f, LADO, 6);
        const mapa = new Map(a.map(x => [`${x.x}_${x.y}`, x]));
        b.forEach((x) => { const y = mapa.get(`${x.x}_${x.y}`); if (y) expect(x.altura).toBeLessThanOrEqual(y.altura + 1e-9); });
    });
    it('cache: mesma chamada devolve a mesma referência; outra escala, outra lista', () => {
        const a = blocosEmVolta(f, LADO, 1.5);
        expect(blocosEmVolta(f, LADO, 1.5)).toBe(a);
        expect(blocosEmVolta({ ...f }, LADO, 1.5)).toBe(a);
        expect(blocosEmVolta(f, LADO, 3)).not.toBe(a);
        expect(blocosEmVolta(f, 20, 1.5)).not.toBe(a);
    });
    it('perto da borda os blocos são baixos (teto ~2.5 casas) e determinísticos', () => {
        const a = blocosEmVolta(fundo('cidade', 77), LADO, 1.5);
        const dist = (b) => Math.hypot(Math.max(-(b.x + 0.5), 0, b.x + 0.5 - LADO), Math.max(-(b.y + 0.5), 0, b.y + 0.5 - LADO));
        const colados = [1, 2, 3].flatMap(sm => blocosEmVolta(fundo('floresta', sm), LADO, 1.5)).filter(b => dist(b) < 4);
        expect(colados.length).toBeGreaterThan(0);
        colados.forEach(b => expect(b.altura).toBeLessThanOrEqual(alturaMaximaNaDistancia(dist(b)) + 1e-9));
        expect(blocosEmVolta(fundo('cidade', 77), LADO, 1.5).map(b => b.altura)).toEqual(a.map(b => b.altura));
    });
});
