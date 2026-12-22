import { describe, it, expect } from 'vitest';
import { ehDecorado, separarBlocos } from './blocosTexto';

const ANTIGO = /^(?:[=\-~*_]{2,}|[【\[«]).*\S.*(?:[=\-~*_]{2,}|[】\]»]|[=\-~*_]{2,}:|:[=\-~*_]{2,})$/;

// Todas as combinações de até `n` caracteres do alfabeto.
function* combinacoes(alfabeto, n, prefixo = '') {
    if (prefixo) yield prefixo;
    if (prefixo.length < n) for (const c of alfabeto) yield* combinacoes(alfabeto, n, prefixo + c);
}
const diferencas = (filtro) => {
    const d = [];
    for (const s of combinacoes(['=', '-', ':', ' ', 'a', '[', ']'], 7)) {
        if (s.trim() === s && filtro(s) && ehDecorado(s) !== ANTIGO.test(s)) d.push(s);
    }
    return d;
};

describe('ehDecorado', () => {
    it.each(['=== PODERES ===', '【Fogo】', '--- Técnicas ---:', '=== X ===:', '== X :==', '[a]', '«a»'])('%s é decorado', (s) => {
        expect(ehDecorado(s)).toBe(true);
    });
    it.each(['', '=', '==', 'texto comum', '[a]:', '== aberto', 'fechado =='])('"%s" não é', (s) => {
        expect(ehDecorado(s)).toBe(false);
    });
    it('igual ao regex antigo em toda linha com letra (até 7 caracteres)', () => {
        expect(diferencas(s => /a/.test(s))).toEqual([]);
    });
    it('igual ao regex antigo também em linhas sem letra', () => {
        expect(diferencas(s => !/a/.test(s)).slice(0, 5)).toEqual([]);
    });
});

describe('desempenho de separarBlocos', () => {
    it.each([
        ['14 mil linhas de = com letra no fim', `${'='.repeat(69)}A\n`.repeat(14000)],
        ["uma linha de 40 mil", `a${'='.repeat(39998)}b`],
        ['linha decorada enorme', `== ${'='.repeat(40000)} a`],
        ['muitos dois-pontos', 'a:=='.repeat(10000) + 'b'],
    ])('%s em menos de 3 s', (_n, texto) => {
        const t = Date.now();
        separarBlocos(texto, { semLimite: true });
        ehDecorado(texto.split('\n')[0]);
        expect(Date.now() - t).toBeLessThan(3000);
    });
});
