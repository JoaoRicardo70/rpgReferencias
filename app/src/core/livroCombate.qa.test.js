import { describe, it, expect } from 'vitest';
import { ENERGIAS_DO_LIVRO, numeroRomano, energiasDoLivro, estadoDoAcerto, capituloVizinho } from './livroCombate.js';
import { calcularFatorMultiplicadorForca } from './poder.js';
import { getVitalMax, getVitalMaxEstavel, calcVitalScale, calcularBarrasVida, FATOR_EXIBICAO_VITAIS } from './vitals.js';

// QA - core/livroCombate.js (página da esquerda do Livro de Combate do Mapa).
// O % esperado é calculado com as MESMAS funções de core/vitals.js e core/poder.js usadas pelas molduras do Mapa.
const limitar = (n) => Math.max(0, Math.min(100, n));
function pctReferencia(ficha, key) {
    const fator = calcularFatorMultiplicadorForca(ficha, key) || 1;
    if (key === 'vida') {
        const info = calcularBarrasVida(getVitalMax('vida', ficha) * fator, 'vida', ficha.vida.atual, getVitalMaxEstavel('vida', ficha) * fator);
        return Math.round(limitar((info.atual / info.totalMax) * 100));
    }
    const maximo = calcVitalScale(getVitalMax(key, ficha) * fator, key, getVitalMaxEstavel(key, ficha) * fator).mxDisplay / FATOR_EXIBICAO_VITAIS;
    return Math.round(limitar(((parseFloat(ficha[key].atual) || 0) / FATOR_EXIBICAO_VITAIS / maximo) * 100));
}
const chaves = (lista) => lista.map(e => e.key);

describe('ENERGIAS_DO_LIVRO', () => {
    it('lista as 5 energias na ordem Vida, Mana, Aura, Chakra, Corpo com rótulo e sigla', () => {
        expect(ENERGIAS_DO_LIVRO.map(e => e.key)).toEqual(['vida', 'mana', 'aura', 'chakra', 'corpo']);
        expect(ENERGIAS_DO_LIVRO.map(e => e.rotulo)).toEqual(['Vida', 'Mana', 'Aura', 'Chakra', 'Corpo']);
        expect(ENERGIAS_DO_LIVRO.map(e => e.sigla)).toEqual(['PV', 'MP', 'AU', 'CK', 'CO']);
    });
});

describe('numeroRomano', () => {
    it.each([[0, 'I'], [1, 'II'], [2, 'III'], [3, 'IV'], [4, 'V'], [5, 'VI'], [6, 'VII'], [7, 'VIII'], [8, 'IX'], [9, 'X'], [10, 'XI'], [11, 'XII']])('%i -> %s', (i, r) => {
        expect(numeroRomano(i)).toBe(r);
    });
    it('a partir do 13º capítulo cai para o número arábico (i + 1) como texto', () => {
        expect(numeroRomano(12)).toBe('13');
        expect(numeroRomano(19)).toBe('20');
        expect(typeof numeroRomano(50)).toBe('string');
    });
});

describe('energiasDoLivro - caminho feliz', () => {
    it('calcula o % de cada energia igual às funções de vitals/poder', () => {
        const ficha = {
            vida: { base: 1000000, atual: 400000 },
            mana: { base: 1000000, atual: 250000 },
            aura: { base: 2000000, atual: 2000000 },
            chakra: { base: 5000000000, atual: 100000000 },
            corpo: { base: 1000000, atual: 0 },
        };
        const r = energiasDoLivro(ficha);
        expect(chaves(r)).toEqual(['vida', 'mana', 'aura', 'chakra', 'corpo']);
        r.forEach(e => {
            expect(e.pct).toBe(pctReferencia(ficha, e.key));
            expect(Number.isInteger(e.pct)).toBe(true);
            const def = ENERGIAS_DO_LIVRO.find(d => d.key === e.key);
            expect(e.rotulo).toBe(def.rotulo);
            expect(e.sigla).toBe(def.sigla);
        });
        // sanidade com números simples (sem Formas/ascensão, fator 1)
        expect(r.find(e => e.key === 'vida').pct).toBe(40);
        expect(r.find(e => e.key === 'mana').pct).toBe(25);
        expect(r.find(e => e.key === 'aura').pct).toBe(100);
        expect(r.find(e => e.key === 'corpo').pct).toBe(0);
    });

    it('só devolve as energias que existem como objeto na ficha (ordem preservada)', () => {
        const ficha = { mana: { base: 1000000, atual: 500000 }, corpo: { base: 1000000, atual: 1000000 } };
        expect(chaves(energiasDoLivro(ficha))).toEqual(['mana', 'corpo']);
    });

    it('ignora energias que não são objeto (número, string, null, true)', () => {
        const ficha = { vida: 100, mana: 'x', aura: null, chakra: true, corpo: { base: 1000000, atual: 500000 } };
        expect(chaves(energiasDoLivro(ficha))).toEqual(['corpo']);
    });

    it('arredonda o % (inteiro)', () => {
        const ficha = { mana: { base: 3000000, atual: 1000000 } };
        const [m] = energiasDoLivro(ficha);
        expect(m.pct).toBe(pctReferencia(ficha, 'mana'));
        expect(Number.isInteger(m.pct)).toBe(true);
    });

    it('limita o % entre 0 e 100 (atual acima do máximo e negativo)', () => {
        const ficha = { mana: { base: 1000000, atual: 9e12 }, aura: { base: 1000000, atual: -5000 } };
        const r = energiasDoLivro(ficha);
        expect(r.find(e => e.key === 'mana').pct).toBe(100);
        expect(r.find(e => e.key === 'aura').pct).toBe(0);
    });

    it('Vida acima do máximo fica em 100 e Vida 0 fica em 0', () => {
        expect(energiasDoLivro({ vida: { base: 1000000, atual: 9e15 } })[0].pct).toBe(100);
        expect(energiasDoLivro({ vida: { base: 1000000, atual: 0 } })[0].pct).toBe(0);
    });

    it('números grandes (escala comprimida) batem com calcVitalScale', () => {
        const ficha = { mana: { base: 5000000000, atual: 250000000 }, aura: { base: 123456789012345, atual: 1e10 } };
        energiasDoLivro(ficha).forEach(e => expect(e.pct).toBe(pctReferencia(ficha, e.key)));
    });
});

describe('energiasDoLivro - pctVidaFalsa (ilusão)', () => {
    const ficha = { vida: { base: 1000000, atual: 1000000 }, mana: { base: 1000000, atual: 500000 } };

    it('substitui só o % da Vida', () => {
        const r = energiasDoLivro(ficha, { pctVidaFalsa: 37 });
        expect(r.find(e => e.key === 'vida').pct).toBe(37);
        expect(r.find(e => e.key === 'mana').pct).toBe(pctReferencia(ficha, 'mana'));
    });

    it('aceita 0 como Vida falsa', () => {
        expect(energiasDoLivro(ficha, { pctVidaFalsa: 0 }).find(e => e.key === 'vida').pct).toBe(0);
    });

    it('limita a Vida falsa entre 0 e 100 e arredonda', () => {
        expect(energiasDoLivro(ficha, { pctVidaFalsa: 150 })[0].pct).toBe(100);
        expect(energiasDoLivro(ficha, { pctVidaFalsa: -20 })[0].pct).toBe(0);
        expect(energiasDoLivro(ficha, { pctVidaFalsa: 33.6 })[0].pct).toBe(34);
        expect(energiasDoLivro(ficha, { pctVidaFalsa: '45' })[0].pct).toBe(45);
    });

    it.each([[null], [undefined], [NaN], ['abc'], [Infinity]])('valor inválido %s é ignorado (Vida real)', (v) => {
        expect(energiasDoLivro(ficha, { pctVidaFalsa: v })[0].pct).toBe(pctReferencia(ficha, 'vida'));
    });

    it('não cria a Vida se a ficha não tem Vida', () => {
        expect(chaves(energiasDoLivro({ mana: { base: 1000000, atual: 1 } }, { pctVidaFalsa: 50 }))).toEqual(['mana']);
    });
});

describe('energiasDoLivro - entradas vazias e erros', () => {
    it.each([[null], [undefined], [false], [0]])('ficha %s -> []', (f) => {
        expect(energiasDoLivro(f)).toEqual([]);
    });
    it('ficha vazia -> []', () => expect(energiasDoLivro({})).toEqual([]));
    it('sem o segundo argumento funciona', () => {
        expect(() => energiasDoLivro({ mana: { base: 1000000, atual: 1 } })).not.toThrow();
    });

    it('energia com máximo 0 é omitida (Corpo sem máximo)', () => {
        const r = energiasDoLivro({ corpo: { base: 0, atual: 0 }, mana: { base: 1000000, atual: 1000000 } });
        expect(chaves(r)).toEqual(['mana']);
    });

    it('erro no cálculo de uma energia omite só ela', () => {
        const mana = {};
        Object.defineProperty(mana, 'base', { enumerable: true, get() { throw new Error('quebrou'); } });
        Object.defineProperty(mana, 'atual', { enumerable: true, get() { throw new Error('quebrou'); } });
        const ficha = { mana, aura: { base: 1000000, atual: 500000 } };
        let r;
        expect(() => { r = energiasDoLivro(ficha); }).not.toThrow();
        expect(chaves(r)).toEqual(['aura']);
    });

    it('erro no cálculo da Vida omite a Vida mas mantém as outras', () => {
        const vida = {};
        Object.defineProperty(vida, 'base', { enumerable: true, get() { throw new Error('quebrou'); } });
        Object.defineProperty(vida, 'atual', { enumerable: true, get() { throw new Error('quebrou'); } });
        const r = energiasDoLivro({ vida, mana: { base: 1000000, atual: 500000 } });
        expect(chaves(r)).toEqual(['mana']);
    });

    it('atual inválido em Mana conta como 0%', () => {
        expect(energiasDoLivro({ mana: { base: 1000000, atual: 'abc' } })[0].pct).toBe(0);
    });

    it('não muta a ficha', () => {
        const ficha = { vida: { base: 1000000, atual: 400000 }, mana: { base: 1000000, atual: 250000 } };
        const copia = JSON.parse(JSON.stringify(ficha));
        energiasDoLivro(ficha, { pctVidaFalsa: 10 });
        expect(ficha).toEqual(copia);
    });
});

describe('estadoDoAcerto', () => {
    it('podeRolarDano -> liberado (mesmo com trava ignorada)', () => {
        const a = estadoDoAcerto({ podeRolarDano: true, ignorarTravaAcerto: false });
        expect(a.id).toBe('liberado');
        expect(a.texto).toMatch(/Acerto confirmado/);
        expect(estadoDoAcerto({ podeRolarDano: true, ignorarTravaAcerto: true }).id).toBe('liberado');
    });
    it('trava ignorada sem acerto -> ignorado', () => {
        const a = estadoDoAcerto({ podeRolarDano: false, ignorarTravaAcerto: true });
        expect(a.id).toBe('ignorado');
        expect(a.texto).toMatch(/ignorada/);
    });
    it('nenhum dos dois -> aguardando', () => {
        const a = estadoDoAcerto({ podeRolarDano: false, ignorarTravaAcerto: false });
        expect(a.id).toBe('aguardando');
        expect(a.texto).toMatch(/Role o Acerto/);
    });
    it('sem argumento ou objeto vazio -> aguardando', () => {
        expect(estadoDoAcerto().id).toBe('aguardando');
        expect(estadoDoAcerto({}).id).toBe('aguardando');
    });
    it('valores truthy/falsy não booleanos', () => {
        expect(estadoDoAcerto({ podeRolarDano: 1 }).id).toBe('liberado');
        expect(estadoDoAcerto({ podeRolarDano: 0, ignorarTravaAcerto: 'sim' }).id).toBe('ignorado');
    });
    it('todos têm texto não vazio', () => {
        [estadoDoAcerto({ podeRolarDano: true }), estadoDoAcerto({ ignorarTravaAcerto: true }), estadoDoAcerto({})]
            .forEach(a => expect(a.texto.length).toBeGreaterThan(0));
    });
});

describe('capituloVizinho', () => {
    const ids = ['arma', 'ataques', 'tecnicas', 'elementais'];
    it('avança e volta', () => {
        expect(capituloVizinho(ids, 'ataques', 1)).toBe('tecnicas');
        expect(capituloVizinho(ids, 'ataques', -1)).toBe('arma');
    });
    it('dá a volta nos dois sentidos', () => {
        expect(capituloVizinho(ids, 'elementais', 1)).toBe('arma');
        expect(capituloVizinho(ids, 'arma', -1)).toBe('elementais');
    });
    it('passo maior que a lista continua dando a volta', () => {
        expect(capituloVizinho(ids, 'arma', 5)).toBe('ataques');
        expect(capituloVizinho(ids, 'arma', 4)).toBe('arma');
    });
    it('passo 0 mantém o atual', () => expect(capituloVizinho(ids, 'tecnicas', 0)).toBe('tecnicas'));
    it('atual desconhecido parte do índice 0', () => {
        expect(capituloVizinho(ids, 'xyz', 1)).toBe('ataques');
        expect(capituloVizinho(ids, undefined, -1)).toBe('elementais');
    });
    it('lista de um só capítulo sempre devolve ele', () => {
        expect(capituloVizinho(['a'], 'a', 1)).toBe('a');
        expect(capituloVizinho(['a'], 'a', -1)).toBe('a');
    });
    it('lista vazia ou inválida devolve o atual', () => {
        expect(capituloVizinho([], 'ataques', 1)).toBe('ataques');
        expect(capituloVizinho(null, 'ataques', 1)).toBe('ataques');
        expect(capituloVizinho(undefined, 'x', -1)).toBe('x');
        expect(capituloVizinho('abc', 'x', 1)).toBe('x');
    });
});
