import { describe, it, expect } from 'vitest';
import {
    chaveDaExpansao, areasSeCruzam, resolverDisputa, colideComExpansaoDe, acertoGarantidoPorExpansao,
    expansoesAbertas, PODER_SOBREPUJA,
} from './expansaoDominio';

const area = (extra = {}) => ({ cenaId: 'c1', x: 5, y: 5, z: 0, raio: 3, em: 1, atingidos: [], ...extra });
const exp = (id, ativaExtra = {}, extra = {}) => ({ id, nome: `Dominio ${id}`, categoria: 'expansao', ativa: true, expansaoAtiva: area(ativaExtra), ...extra });
const ficha = (x, y, poderes = [], extra = {}) => ({ bio: {}, posicoes: { c1: { x, y, z: 0 } }, poderes, ...extra });
const poderDe = f => f.__p;
const item = (dono, p, ativaExtra = {}, id = 'e1', fichaExtra = {}) => {
    const poder = exp(id, { poder: p, ...ativaExtra });
    const f = ficha(5, 5, [poder], { __p: p, ...fichaExtra });
    return { dono, ficha: f, poder, ativa: poder.expansaoAtiva };
};

describe('chaveDaExpansao', () => {
    it('combina id do poder e instante de abertura', () => {
        expect(chaveDaExpansao({ id: 'e1' }, { em: 7 })).toBe('e1|7');
    });
    it('tolera nulos', () => {
        expect(chaveDaExpansao(null, null)).toBe('null|null');
    });
    it('aberturas diferentes geram chaves diferentes', () => {
        expect(chaveDaExpansao({ id: 'e1' }, { em: 1 })).not.toBe(chaveDaExpansao({ id: 'e1' }, { em: 2 }));
    });
});

describe('areasSeCruzam', () => {
    it('mesma cena, distancia menor que a soma dos raios', () => {
        expect(areasSeCruzam(area(), area({ x: 8 }))).toBe(true);
    });
    it('fronteira inclusiva: distancia == r1 + r2', () => {
        expect(areasSeCruzam(area({ raio: 3 }), area({ x: 11, raio: 3 }))).toBe(true);
        expect(areasSeCruzam(area({ raio: 3 }), area({ x: 12, raio: 3 }))).toBe(false);
    });
    it('usa distancia de Chebyshev (diagonal conta como o maior eixo)', () => {
        expect(areasSeCruzam(area({ raio: 3 }), area({ x: 11, y: 11, raio: 3 }))).toBe(true);
        expect(areasSeCruzam(area({ raio: 3 }), area({ x: 5, y: 12, raio: 3 }))).toBe(false);
        expect(areasSeCruzam(area({ raio: 3 }), area({ x: 11, y: 12, raio: 3 }))).toBe(false);
    });
    it('cenas diferentes nunca se cruzam', () => {
        expect(areasSeCruzam(area(), area({ cenaId: 'c2' }))).toBe(false);
    });
    it('sem cenaId vale default', () => {
        expect(areasSeCruzam(area({ cenaId: undefined }), area({ cenaId: undefined }))).toBe(true);
        expect(areasSeCruzam(area({ cenaId: undefined }), area({ cenaId: 'default' }))).toBe(true);
    });
    it('entradas nulas devolvem false', () => {
        expect(areasSeCruzam(null, area())).toBe(false);
        expect(areasSeCruzam(area(), undefined)).toBe(false);
    });
    it('mesmo centro cruza', () => {
        expect(areasSeCruzam(area(), area())).toBe(true);
    });
    it('raios zero so cruzam no mesmo ponto', () => {
        expect(areasSeCruzam(area({ raio: 0 }), area({ raio: 0 }))).toBe(true);
        expect(areasSeCruzam(area({ raio: 0 }), area({ raio: 0, x: 6 }))).toBe(false);
    });
});

describe('resolverDisputa', () => {
    it('PODER_SOBREPUJA e 1.5', () => { expect(PODER_SOBREPUJA).toBe(1.5); });
    it('exatamente 1.5x: a mais fraca e sobrepujada', () => {
        const fraca = item('Heroi', 100); const forte = item('Vilao', 150);
        const r = resolverDisputa(fraca, [fraca, forte], poderDe);
        expect(r.sobrepujadaPor).toEqual({ dono: 'Vilao', poder: forte.poder });
        expect(r.colisao).toEqual([]);
    });
    it('exatamente 1.5x: a mais forte nao e sobrepujada e nao colide', () => {
        const fraca = item('Heroi', 100); const forte = item('Vilao', 150);
        const r = resolverDisputa(forte, [fraca, forte], poderDe);
        expect(r.sobrepujadaPor).toBe(null);
        expect(r.colisao).toEqual([]);
    });
    it('abaixo de 1.5x colide dos dois lados', () => {
        const a = item('Heroi', 100); const b = item('Vilao', 149);
        const ra = resolverDisputa(a, [a, b], poderDe); const rb = resolverDisputa(b, [a, b], poderDe);
        expect(ra.sobrepujadaPor).toBe(null); expect(rb.sobrepujadaPor).toBe(null);
        expect(ra.colisao).toEqual([chaveDaExpansao(b.poder, b.ativa)]);
        expect(rb.colisao).toEqual([chaveDaExpansao(a.poder, a.ativa)]);
    });
    it('Poder igual colide', () => {
        const a = item('Heroi', 100); const b = item('Vilao', 100);
        expect(resolverDisputa(a, [a, b], poderDe).colisao).toHaveLength(1);
    });
    it('Poder 0 ou null de qualquer lado colide', () => {
        [0, null, undefined].forEach((p0) => {
            const a = item('Heroi', 100); const b = item('Vilao', 100000);
            b.ativa.poder = p0; b.ficha.__p = p0;
            const ra = resolverDisputa(a, [a, b], poderDe); const rb = resolverDisputa(b, [a, b], poderDe);
            expect(ra.sobrepujadaPor).toBe(null); expect(rb.sobrepujadaPor).toBe(null);
            expect(ra.colisao).toHaveLength(1); expect(rb.colisao).toHaveLength(1);
        });
    });
    it('os dois sem Poder colidem', () => {
        const a = item('Heroi', 0); const b = item('Vilao', 0);
        expect(resolverDisputa(a, [a, b], poderDe).colisao).toHaveLength(1);
    });
    it('usa ativa.poder gravado em vez do Poder atual', () => {
        const a = item('Heroi', 100); const b = item('Vilao', 100);
        b.ficha.__p = 1000000; // Poder atual muito maior, mas o gravado vale
        expect(resolverDisputa(a, [a, b], poderDe).sobrepujadaPor).toBe(null);
        expect(resolverDisputa(a, [a, b], poderDe).colisao).toHaveLength(1);
    });
    it('sem ativa.poder usa o Poder atual como fallback', () => {
        const a = item('Heroi', 100); const b = item('Vilao', 200);
        delete a.ativa.poder; delete b.ativa.poder;
        expect(resolverDisputa(a, [a, b], poderDe).sobrepujadaPor).toMatchObject({ dono: 'Vilao' });
    });
    it('mesmo dono e ignorado (inclusive com nome equivalente apos sanitizar)', () => {
        const a = item('Heroi', 100); const b = item('Heroi', 1000, {}, 'e2');
        const r = resolverDisputa(a, [a, b], poderDe);
        expect(r).toEqual({ sobrepujadaPor: null, colisao: [] });
    });
    it('cena diferente e ignorada', () => {
        const a = item('Heroi', 100); const b = item('Vilao', 1000, { cenaId: 'c2' });
        expect(resolverDisputa(a, [a, b], poderDe)).toEqual({ sobrepujadaPor: null, colisao: [] });
    });
    it('areas que nao se cruzam sao ignoradas', () => {
        const a = item('Heroi', 100); const b = item('Vilao', 1000, { x: 50 });
        expect(resolverDisputa(a, [a, b], poderDe)).toEqual({ sobrepujadaPor: null, colisao: [] });
    });
    it('minha ausente / sem ativa devolve vazio', () => {
        expect(resolverDisputa(null, [], poderDe)).toEqual({ sobrepujadaPor: null, colisao: [] });
        expect(resolverDisputa({ dono: 'x' }, [], poderDe)).toEqual({ sobrepujadaPor: null, colisao: [] });
    });
    it('lista de abertas ausente nao quebra', () => {
        const a = item('Heroi', 100);
        expect(resolverDisputa(a, undefined, poderDe)).toEqual({ sobrepujadaPor: null, colisao: [] });
    });
    it('escolhe a mais forte entre varias que sobrepujam', () => {
        const a = item('Heroi', 100); const b = item('Vilao', 200, {}, 'e2'); const c = item('Chefe', 400, {}, 'e3');
        const r = resolverDisputa(a, [a, b, c], poderDe);
        expect(r.sobrepujadaPor.dono).toBe('Chefe');
    });
    it('transitividade: D >= 1.5*A >= 1.5*B => B nao e sobrepujada por A (A e sobrepujada por D)', () => {
        const B = item('Aliado', 100, {}, 'eb'); const A = item('Heroi', 150, {}, 'ea'); const D = item('Chefe', 225, {}, 'ed');
        const todas = [A, B, D];
        // A (150) sobrepuja B (100), mas A e sobrepujada por D (225): so D conta.
        const rb = resolverDisputa(B, todas, poderDe);
        
        expect(rb.sobrepujadaPor && rb.sobrepujadaPor.dono).not.toBe('Heroi');
        const ra = resolverDisputa(A, todas, poderDe);
        expect(ra.sobrepujadaPor.dono).toBe('Chefe');
    });
    it('transitividade: B (100) com A (150) e D (225) cruzando: D tambem sobrepuja B (2.25x)', () => {
        const B = item('Aliado', 100, {}, 'eb'); const A = item('Heroi', 150, {}, 'ea'); const D = item('Chefe', 225, {}, 'ed');
        expect(resolverDisputa(B, [A, B, D], poderDe).sobrepujadaPor.dono).toBe('Chefe');
    });
    it('transitividade estrita: B so cruza A; A e sobrepujada por D que nao cruza B: B nao e sobrepujada por A', () => {
        const B = item('Aliado', 100, { x: 0, raio: 3 }, 'eb');
        const A = item('Heroi', 150, { x: 5, raio: 3 }, 'ea');
        const D = item('Chefe', 225, { x: 10, raio: 3 }, 'ed');
        // B(0) cruza A(5): 5<=6. B cruza D(10): 10>6 nao. A cruza D: 5<=6 sim.
        const rb = resolverDisputa(B, [A, B, D], poderDe);
        expect(rb.sobrepujadaPor).toBe(null);
        // A ainda esta aberta ate D desfaze-la, entao a colisao transitoria com A e aceita (nao sobrepujada).
        expect(rb.colisao).toEqual([chaveDaExpansao(A.poder, A.ativa)]);
        expect(resolverDisputa(A, [A, B, D], poderDe).sobrepujadaPor.dono).toBe('Chefe');
    });
    it('colisao vem ordenada', () => {
        const a = item('Heroi', 100, {}, 'ea');
        const z = item('Vilao', 100, { em: 9 }, 'ez'); const m = item('Chefe', 100, { em: 3 }, 'em');
        const r = resolverDisputa(a, [a, z, m], poderDe);
        expect(r.colisao).toEqual([...r.colisao].sort());
        expect(r.colisao).toHaveLength(2);
    });
    it('mistura: sobrepuja uma fraca (ignora) e colide com uma parecida', () => {
        const a = item('Heroi', 300, {}, 'ea'); const fraca = item('Aliado', 100, {}, 'ef'); const par = item('Vilao', 310, {}, 'ep');
        const r = resolverDisputa(a, [a, fraca, par], poderDe);
        expect(r.sobrepujadaPor).toBe(null);
        expect(r.colisao).toEqual([chaveDaExpansao(par.poder, par.ativa)]);
    });
    it('Poder invalido (string/negativo) tratado como desconhecido', () => {
        const a = item('Heroi', 'abc'); const b = item('Vilao', 1000);
        a.ficha.__p = -5;
        expect(resolverDisputa(a, [a, b], poderDe).sobrepujadaPor).toBe(null);
    });
});

describe('colideComExpansaoDe', () => {
    const mk = (id, em, colisao) => ({ id, nome: id, categoria: 'expansao', ativa: true, expansaoAtiva: area({ em, ...(colisao ? { colisao } : {}) }) });
    it('false sem colisao registrada', () => {
        const pA = mk('a', 1); const d = ficha(5, 5, [mk('d', 2)]);
        expect(colideComExpansaoDe(pA, d)).toBe(false);
    });
    it('true quando a do defensor lista a de A', () => {
        const pA = mk('a', 1); const d = ficha(5, 5, [mk('d', 2, ['a|1'])]);
        expect(colideComExpansaoDe(pA, d)).toBe(true);
    });
    it('true quando a de A lista a do defensor (lado oposto)', () => {
        const pA = mk('a', 1, ['d|2']); const d = ficha(5, 5, [mk('d', 2)]);
        expect(colideComExpansaoDe(pA, d)).toBe(true);
    });
    it('chave de outra abertura (em diferente) nao vale', () => {
        const pA = mk('a', 1); const d = ficha(5, 5, [mk('d', 2, ['a|99'])]);
        expect(colideComExpansaoDe(pA, d)).toBe(false);
    });
    it('Expansao do defensor desligada ou sem registro nao conta', () => {
        const pA = mk('a', 1);
        const off = mk('d', 2, ['a|1']); off.ativa = false;
        const semReg = mk('d', 2, ['a|1']); delete semReg.expansaoAtiva;
        expect(colideComExpansaoDe(pA, ficha(5, 5, [off]))).toBe(false);
        expect(colideComExpansaoDe(pA, ficha(5, 5, [semReg]))).toBe(false);
    });
    it('entradas invalidas devolvem false', () => {
        expect(colideComExpansaoDe(null, ficha(5, 5))).toBe(false);
        expect(colideComExpansaoDe({ id: 'a' }, ficha(5, 5))).toBe(false);
        expect(colideComExpansaoDe(mk('a', 1), null)).toBe(false);
        expect(colideComExpansaoDe(mk('a', 1), { poderes: 'x' })).toBe(false);
    });
});

describe('acertoGarantidoPorExpansao com colisao', () => {
    const cen = { ativa: 'c1' };
    it('sem colisao: garante o acerto para quem esta dentro', () => {
        const atacante = ficha(5, 5, [exp('a')]);
        expect(acertoGarantidoPorExpansao(atacante, ficha(6, 6), cen)).toBe(true);
    });
    it('dono colidindo dentro: nao ha acerto garantido', () => {
        const atacante = ficha(5, 5, [exp('a', { em: 1 })]);
        const dono2 = ficha(6, 6, [exp('d', { em: 2, colisao: ['a|1'] })]);
        expect(acertoGarantidoPorExpansao(atacante, dono2, cen)).toBe(false);
    });
    it('colisao registrada so no lado do atacante tambem anula', () => {
        const atacante = ficha(5, 5, [exp('a', { em: 1, colisao: ['d|2'] })]);
        const dono2 = ficha(6, 6, [exp('d', { em: 2 })]);
        expect(acertoGarantidoPorExpansao(atacante, dono2, cen)).toBe(false);
    });
    it('aliado do dono colidente dentro continua sofrendo o acerto garantido', () => {
        const atacante = ficha(5, 5, [exp('a', { em: 1 })]);
        const aliado = ficha(6, 6);
        expect(acertoGarantidoPorExpansao(atacante, aliado, cen)).toBe(true);
    });
    it('colisao com outra Expansao que nao e a do atacante nao anula', () => {
        const atacante = ficha(5, 5, [exp('a', { em: 1 })]);
        const alvo = ficha(6, 6, [exp('d', { em: 2, colisao: ['outra|9'] })]);
        expect(acertoGarantidoPorExpansao(atacante, alvo, cen)).toBe(true);
    });
});

describe('integracao com expansoesAbertas', () => {
    it('resolve a disputa a partir de fichas reais', () => {
        const f1 = ficha(5, 5, [exp('a', { poder: 100 })], { __p: 100 });
        const f2 = ficha(7, 5, [exp('b', { poder: 200 })], { __p: 200 });
        const abertas = expansoesAbertas({ Heroi: f1, Vilao: f2 }, 'c1');
        const minha = abertas.find(e => e.dono === 'Heroi');
        expect(resolverDisputa(minha, abertas, poderDe).sobrepujadaPor).toMatchObject({ dono: 'Vilao' });
    });
});
