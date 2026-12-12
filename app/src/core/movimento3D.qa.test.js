import { describe, it, expect } from 'vitest';
import {
    ALTURA_QUE_BLOQUEIA, SEGUNDOS_POR_CASA_A_PE, SEGUNDOS_POR_CASA_VOANDO, DURACAO_MINIMA, DURACAO_MAXIMA,
    DISTANCIA_PARA_TELEPORTE, ALTURA_DO_PASSO, ALTURA_FLUTUANDO, RAIO_DO_TOKEN, TEMPO_PARA_FLUTUAR,
    alturasDoRelevo, casasBloqueadas, caminhoTerrestre, simplificarCaminho, duracaoDoTrajeto, relevoNaLinha,
    montarTrajeto, posicaoNoTrajeto, pulinhoNoTrajeto, flutuacao, faseDoNome
} from './movimento3D';

const k = (x, y) => `${x}_${y}`;
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const octile = (a, b) => { const dx = Math.abs(a.x - b.x); const dy = Math.abs(a.y - b.y); return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy); };
const custoCaminho = (c) => c.reduce((t, p, i) => (i ? t + Math.hypot(p.x - c[i - 1].x, p.y - c[i - 1].y) : 0), 0);
const blocosDe = (lista) => lista.map(([x, y, altura, tipo]) => ({ x, y, altura, tipo }));

describe('alturasDoRelevo / casasBloqueadas', () => {
    it('ignora escombros, inválidos e altura <= 0; guarda o máximo por casa', () => {
        const m = alturasDoRelevo([
            { x: 1, y: 1, altura: 2 }, { x: 1, y: 1, altura: 5 }, { x: 1, y: 1, altura: 3 },
            { x: 2, y: 2, altura: 9, tipo: 'escombros' }, { x: 3, y: 3, altura: 0 }, { x: 4, y: 4, altura: -1 },
            { x: 5, y: 5, altura: 'abc' }, null, undefined, { x: 6, y: 6 }
        ]);
        expect([...m.entries()]).toEqual([['1_1', 5]]);
    });
    it('aceita entrada vazia/nula', () => {
        expect(alturasDoRelevo(null).size).toBe(0);
        expect(alturasDoRelevo(undefined).size).toBe(0);
        expect(alturasDoRelevo([]).size).toBe(0);
    });
    it('casasBloqueadas usa limite estrito (> 0.5)', () => {
        const m = new Map([['0_0', ALTURA_QUE_BLOQUEIA], ['1_0', ALTURA_QUE_BLOQUEIA + 0.001], ['2_0', 0.2], ['3_0', 8]]);
        expect([...casasBloqueadas(m)].sort()).toEqual(['1_0', '3_0']);
        expect([...casasBloqueadas(m, 0.1)].sort()).toEqual(['0_0', '1_0', '2_0', '3_0']);
        expect(casasBloqueadas(null).size).toBe(0);
    });
});

describe('caminhoTerrestre', () => {
    it('mesma casa -> 1 ponto', () => {
        expect(caminhoTerrestre({ x: 3, y: 3 }, { x: 3, y: 3 }, new Set(), 10)).toEqual([{ x: 3, y: 3 }]);
    });
    it('casas adjacentes (ortogonal e diagonal) -> 2 pontos', () => {
        expect(caminhoTerrestre({ x: 3, y: 3 }, { x: 4, y: 3 }, new Set(), 10)).toHaveLength(2);
        expect(caminhoTerrestre({ x: 3, y: 3 }, { x: 4, y: 4 }, new Set(), 10)).toHaveLength(2);
    });
    it('contorna uma parede sem entrar em casas bloqueadas, com passos contíguos de 8 vizinhos', () => {
        const bloq = new Set(); for (let y = 0; y <= 7; y++) bloq.add(k(5, y));
        const c = caminhoTerrestre({ x: 2, y: 3 }, { x: 8, y: 3 }, bloq, 10);
        expect(c[0]).toEqual({ x: 2, y: 3 });
        expect(c[c.length - 1]).toEqual({ x: 8, y: 3 });
        c.forEach(p => expect(bloq.has(k(p.x, p.y))).toBe(false));
        for (let i = 1; i < c.length; i++) {
            expect(Math.max(Math.abs(c[i].x - c[i - 1].x), Math.abs(c[i].y - c[i - 1].y))).toBe(1);
        }
        expect(c.length).toBeGreaterThan(7);
    });
    it('não corta quina entre duas casas bloqueadas na diagonal', () => {
        const bloq = new Set([k(3, 2), k(2, 3)]);
        const c = caminhoTerrestre({ x: 2, y: 2 }, { x: 3, y: 3 }, bloq, 10);
        expect(c.length).toBeGreaterThan(2);
        for (let i = 1; i < c.length; i++) {
            const dx = c[i].x - c[i - 1].x; const dy = c[i].y - c[i - 1].y;
            if (dx && dy) {
                expect(bloq.has(k(c[i - 1].x + dx, c[i - 1].y))).toBe(false);
                expect(bloq.has(k(c[i - 1].x, c[i - 1].y + dy))).toBe(false);
            }
        }
    });
    it('partida dentro de casa bloqueada: sai normalmente', () => {
        const bloq = new Set([k(2, 2), k(3, 2)]);
        const c = caminhoTerrestre({ x: 2, y: 2 }, { x: 6, y: 2 }, bloq, 10);
        expect(c[0]).toEqual({ x: 2, y: 2 });
        expect(c[c.length - 1]).toEqual({ x: 6, y: 2 });
        c.slice(1).forEach(p => expect(bloq.has(k(p.x, p.y))).toBe(false));
    });
    it('destino bloqueado: chega nele (e só nele)', () => {
        const bloq = new Set([k(6, 2)]);
        const c = caminhoTerrestre({ x: 2, y: 2 }, { x: 6, y: 2 }, bloq, 10);
        expect(c[c.length - 1]).toEqual({ x: 6, y: 2 });
        c.slice(0, -1).forEach(p => expect(bloq.has(k(p.x, p.y))).toBe(false));
    });
    it('destino cercado -> fallback em linha reta de 2 pontos', () => {
        const bloq = new Set();
        for (let x = 4; x <= 6; x++) for (let y = 4; y <= 6; y++) if (!(x === 5 && y === 5)) bloq.add(k(x, y));
        expect(caminhoTerrestre({ x: 0, y: 0 }, { x: 5, y: 5 }, bloq, 10)).toEqual([{ x: 0, y: 0 }, { x: 5, y: 5 }]);
    });
    it('fora do mapa -> reta; não inteiro/ausente -> []', () => {
        expect(caminhoTerrestre({ x: -1, y: 0 }, { x: 3, y: 3 }, new Set(), 10)).toEqual([{ x: -1, y: 0 }, { x: 3, y: 3 }]);
        expect(caminhoTerrestre({ x: 0, y: 0 }, { x: 12, y: 3 }, new Set(), 10)).toHaveLength(2);
        expect(caminhoTerrestre({ x: 0.5, y: 0 }, { x: 3, y: 3 }, new Set(), 10)).toEqual([]);
        expect(caminhoTerrestre({ x: 0, y: 0 }, { x: 3, y: NaN }, new Set(), 10)).toEqual([]);
        expect(caminhoTerrestre(null, { x: 3, y: 3 }, new Set(), 10)).toEqual([]);
        expect(caminhoTerrestre({ x: 0, y: 0 }, undefined, new Set(), 10)).toEqual([]);
    });
    it('mapa vazio: comprimento ótimo = distância octile', () => {
        const rnd = mulberry32(7);
        for (let i = 0; i < 60; i++) {
            const a = { x: Math.floor(rnd() * 15), y: Math.floor(rnd() * 15) };
            const b = { x: Math.floor(rnd() * 15), y: Math.floor(rnd() * 15) };
            const c = caminhoTerrestre(a, b, new Set(), 15);
            expect(custoCaminho(c)).toBeCloseTo(octile(a, b), 6);
        }
    });
});

describe('simplificarCaminho', () => {
    it('mantém extremos e só os pontos de curva', () => {
        const c = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 1 }, { x: 4, y: 2 }, { x: 4, y: 3 }];
        expect(simplificarCaminho(c)).toEqual([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 4, y: 2 }, { x: 4, y: 3 }]);
    });
    it('caminhos curtos/nulos', () => {
        expect(simplificarCaminho(null)).toEqual([]);
        expect(simplificarCaminho([{ x: 1, y: 1 }])).toEqual([{ x: 1, y: 1 }]);
        expect(simplificarCaminho([{ x: 1, y: 1 }, { x: 5, y: 5 }])).toHaveLength(2);
    });
    it('reta longa vira 2 pontos', () => {
        const c = Array.from({ length: 10 }, (_, i) => ({ x: i, y: 0 }));
        expect(simplificarCaminho(c)).toEqual([{ x: 0, y: 0 }, { x: 9, y: 0 }]);
    });
});

describe('duracaoDoTrajeto', () => {
    it('limita entre mínimo e máximo', () => {
        expect(duracaoDoTrajeto(0, false)).toBe(DURACAO_MINIMA);
        expect(duracaoDoTrajeto(0.1, false)).toBe(DURACAO_MINIMA);
        expect(duracaoDoTrajeto(1000, false)).toBe(DURACAO_MAXIMA);
        expect(duracaoDoTrajeto(1000, true)).toBe(DURACAO_MAXIMA);
        expect(duracaoDoTrajeto(NaN, true)).toBeGreaterThanOrEqual(DURACAO_MINIMA);
        expect(duracaoDoTrajeto(-5, false)).toBe(DURACAO_MINIMA);
    });
    it('a pé vs voando', () => {
        expect(duracaoDoTrajeto(5, false)).toBeCloseTo(5 * SEGUNDOS_POR_CASA_A_PE);
        expect(duracaoDoTrajeto(5, true)).toBeCloseTo(5 * SEGUNDOS_POR_CASA_VOANDO + 0.35);
    });
});

describe('relevoNaLinha', () => {
    it('mapa vazio -> maior 0, primeiro = ultimo = distância', () => {
        for (const alt of [undefined, null, new Map()]) {
            const r = relevoNaLinha([0.5, 0.5], [3.5, 4.5], alt);
            expect(r.maior).toBe(0);
            expect(r.primeiro).toBeCloseTo(5);
            expect(r.ultimo).toBeCloseTo(5);
        }
    });
    it('detecta obstáculo na linha', () => {
        const r = relevoNaLinha([0.5, 0.5], [9.5, 0.5], new Map([[k(5, 0), 3]]));
        expect(r.maior).toBe(3);
        expect(r.primeiro).toBeGreaterThan(3);
        expect(r.primeiro).toBeLessThan(5);
        expect(r.ultimo).toBeGreaterThan(3);
        expect(r.ultimo).toBeLessThan(5);
    });
    it('detecta raspão na quina (linha não passa pela casa, mas chega a 0,3 do canto)', () => {
        // casa (5,5) ocupa [5,6]x[5,6]; a linha x - z = 1 + 0,3*sqrt2 passa a 0,3 do canto (6,5)
        const c = 1 + 0.3 * Math.SQRT2;
        const a = [3.5, 3.5 - c]; const b = [8.5, 8.5 - c];
        const alturas = new Map([[k(5, 5), 3]]);
        expect(relevoNaLinha(a, b, alturas).maior).toBe(3);
        expect(relevoNaLinha(a, b, alturas, 0).maior).toBe(0); // sem corpo, não toca
        const c2 = 1 + 0.5 * Math.SQRT2; // a 0,5 do canto: fora do raio 0,45
        expect(relevoNaLinha([3.5, 3.5 - c2], [8.5, 8.5 - c2], alturas).maior).toBe(0);
        expect(RAIO_DO_TOKEN).toBeGreaterThan(0.3);
    });
    it('exclui casa de partida e de chegada', () => {
        const alturas = new Map([[k(0, 0), 5], [k(5, 0), 5]]);
        const r = relevoNaLinha([0.5, 0.5], [5.5, 0.5], alturas);
        expect(r.maior).toBe(0);
        expect(r.primeiro).toBeCloseTo(5);
        expect(r.ultimo).toBeCloseTo(5);
    });
});

describe('montarTrajeto', () => {
    const vazio = { alturas: new Map(), mapSize: 20 };
    it('null para mesmo lugar, teleporte, não finito e entradas ausentes', () => {
        expect(montarTrajeto({ x: 3, y: 3, alt: 0 }, { x: 3, y: 3, alt: 0 }, vazio)).toBeNull();
        expect(montarTrajeto({ x: 0, y: 0, alt: 0 }, { x: DISTANCIA_PARA_TELEPORTE + 1, y: 0, alt: 0 }, { alturas: new Map(), mapSize: 100 })).toBeNull();
        expect(montarTrajeto({ x: 0, y: 0, alt: 0 }, { x: DISTANCIA_PARA_TELEPORTE, y: 0, alt: 0 }, { alturas: new Map(), mapSize: 100 })).not.toBeNull();
        expect(montarTrajeto({ x: NaN, y: 0, alt: 0 }, { x: 1, y: 0, alt: 0 }, vazio)).toBeNull();
        expect(montarTrajeto({ x: 0, y: 0, alt: 0 }, { x: Infinity, y: 0, alt: 0 }, vazio)).toBeNull();
        expect(montarTrajeto({ x: 0, y: 0, alt: 0 }, { x: 'a', y: 0, alt: 0 }, vazio)).toBeNull();
        expect(montarTrajeto(null, { x: 1, y: 1, alt: 0 }, vazio)).toBeNull();
        expect(montarTrajeto({ x: 1, y: 1, alt: 0 }, undefined, vazio)).toBeNull();
    });
    it('mesmo lugar mas altitude diferente -> voo', () => {
        const t = montarTrajeto({ x: 3, y: 3, alt: 0 }, { x: 3, y: 3, alt: 5 }, vazio);
        expect(t.voando).toBe(true);
        expect(posicaoNoTrajeto(t, 1)).toEqual([3.5, 5, 3.5]);
    });
    it('voando sse alguma altitude > 0.01', () => {
        expect(montarTrajeto({ x: 0, y: 0, alt: 0 }, { x: 5, y: 0, alt: 0.01 }, vazio).voando).toBe(false);
        expect(montarTrajeto({ x: 0, y: 0, alt: 0.01 }, { x: 5, y: 0, alt: 0 }, vazio).voando).toBe(false);
        expect(montarTrajeto({ x: 0, y: 0, alt: 0 }, { x: 5, y: 0, alt: 0.02 }, vazio).voando).toBe(true);
        expect(montarTrajeto({ x: 0, y: 0, alt: 3 }, { x: 5, y: 0, alt: 0 }, vazio).voando).toBe(true);
    });
    it('trajeto a pé começa onde está desenhado e termina exatamente na posição das regras', () => {
        const alturas = alturasDoRelevo(blocosDe([[3, 0, 4], [3, 1, 4], [3, 2, 4], [3, 3, 4]]));
        const t = montarTrajeto({ x: 1.3, y: 0.7, alt: 0 }, { x: 6, y: 1, alt: 0 }, { alturas, mapSize: 10 });
        expect(t.voando).toBe(false);
        expect(t.pontos[0]).toEqual([1.3 + 0.5, 0, 0.7 + 0.5]);
        expect(t.pontos[t.pontos.length - 1]).toEqual([6.5, 0, 1.5]);
        expect(t.pontos.length).toBeGreaterThan(2);
        expect(t.duracao).toBeGreaterThanOrEqual(DURACAO_MINIMA);
        expect(t.duracao).toBeLessThanOrEqual(DURACAO_MAXIMA);
    });
    it('destino cercado por parede alta vira voo e chega exato', () => {
        const bl = []; for (let x = 4; x <= 6; x++) for (let y = 4; y <= 6; y++) if (!(x === 5 && y === 5)) bl.push([x, y, 3]);
        const alturas = alturasDoRelevo(blocosDe(bl));
        const t = montarTrajeto({ x: 0, y: 0, alt: 0 }, { x: 5, y: 5, alt: 0 }, { alturas, mapSize: 10 });
        expect(t.voando).toBe(true);
        expect(Math.max(...t.pontos.map(p => p[1]))).toBeGreaterThanOrEqual(3 + 0.8);
        expect(posicaoNoTrajeto(t, 1)).toEqual([5.5, 0, 5.5]);
    });
    it('destino cercado por obstáculo baixo (<= 0.5) segue em linha reta a pé', () => {
        const bl = []; for (let x = 4; x <= 6; x++) for (let y = 4; y <= 6; y++) if (!(x === 5 && y === 5)) bl.push([x, y, 0.3]);
        const t = montarTrajeto({ x: 0, y: 0, alt: 0 }, { x: 5, y: 5, alt: 0 }, { alturas: alturasDoRelevo(blocosDe(bl)), mapSize: 10 });
        expect(t.voando).toBe(false);
    });
    it('altitude de chegada preservada no fim', () => {
        const t = montarTrajeto({ x: 0, y: 0, alt: 0 }, { x: 4, y: 0, alt: 0 }, vazio);
        expect(t.pontos[t.pontos.length - 1][1]).toBe(0);
    });
});

describe('posicaoNoTrajeto / pulinhoNoTrajeto', () => {
    const vazio = { alturas: new Map(), mapSize: 20 };
    const pe = montarTrajeto({ x: 1, y: 1, alt: 0 }, { x: 9, y: 5, alt: 0 }, vazio);
    const ar = montarTrajeto({ x: 1, y: 1, alt: 0 }, { x: 9, y: 5, alt: 4 }, vazio);
    it('t=0 -> início; t>=1 -> posição exata das regras, nos dois modos', () => {
        expect(posicaoNoTrajeto(pe, 0)).toEqual([1.5, 0, 1.5]);
        expect(posicaoNoTrajeto(ar, 0)).toEqual([1.5, 0, 1.5]);
        for (const t of [1, 1.5, 100, Infinity]) {
            expect(posicaoNoTrajeto(pe, t)).toEqual([9.5, 0, 5.5]);
            expect(posicaoNoTrajeto(ar, t)).toEqual([9.5, 4, 5.5]);
        }
    });
    it('limita t fora do intervalo e trata NaN', () => {
        expect(posicaoNoTrajeto(pe, -3)).toEqual(posicaoNoTrajeto(pe, 0));
        expect(posicaoNoTrajeto(pe, NaN)).toEqual(posicaoNoTrajeto(pe, 0));
        expect(posicaoNoTrajeto(pe, undefined)).toEqual(posicaoNoTrajeto(pe, 0));
    });
    it('null para trajeto inválido', () => {
        expect(posicaoNoTrajeto(null, 0.5)).toBeNull();
        expect(posicaoNoTrajeto(undefined, 0.5)).toBeNull();
        expect(posicaoNoTrajeto({}, 0.5)).toBeNull();
        expect(posicaoNoTrajeto({ pontos: [] }, 0.5)).toBeNull();
    });
    it('a pé não inclui o pulinho: altitude fica 0 ao longo de todo o caminho', () => {
        for (let i = 0; i <= 200; i++) expect(posicaoNoTrajeto(pe, i / 200)[1]).toBe(0);
    });
    it('é contínuo e monotônico em progresso (nunca passa do comprimento)', () => {
        let ant = posicaoNoTrajeto(pe, 0);
        for (let i = 1; i <= 100; i++) {
            const p = posicaoNoTrajeto(pe, i / 100);
            expect(Math.hypot(p[0] - ant[0], p[2] - ant[2])).toBeLessThan(pe.comprimento * 0.1);
            ant = p;
        }
    });
    it('pulinho: 0 voando e em t>=1; entre 0 e ALTURA_DO_PASSO', () => {
        expect(pulinhoNoTrajeto(ar, 0.5)).toBe(0);
        expect(pulinhoNoTrajeto(pe, 1)).toBe(0);
        expect(pulinhoNoTrajeto(pe, 2)).toBe(0);
        expect(pulinhoNoTrajeto(null, 0.5)).toBe(0);
        expect(pulinhoNoTrajeto({ voando: false, pontos: [] }, 0.5)).toBe(0);
        for (let i = 0; i <= 300; i++) {
            const v = pulinhoNoTrajeto(pe, i / 300);
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(ALTURA_DO_PASSO + 1e-12);
        }
        expect(pulinhoNoTrajeto(pe, -1)).toBe(pulinhoNoTrajeto(pe, 0));
    });
});

describe('flutuacao / faseDoNome', () => {
    it('zero no chão', () => {
        expect(flutuacao(0, 5, 1)).toBe(0);
        expect(flutuacao(0.01, 5, 1)).toBe(0);
        expect(flutuacao(-3, 5, 1)).toBe(0);
        expect(flutuacao(NaN, 5, 1)).toBe(0);
    });
    it('começa em 0 quando parado=0, qualquer fase', () => {
        for (const f of [0, 1, 3, 6.2]) expect(Math.abs(flutuacao(5, 0, f))).toBe(0);
        expect(Math.abs(flutuacao(5, -2, 1))).toBe(0);
    });
    it('limitado por ALTURA_FLUTUANDO e entra em rampa', () => {
        for (let i = 0; i <= 400; i++) {
            const p = i * 0.05; const f = (i % 7) * 0.9;
            const v = flutuacao(5, p, f);
            expect(Math.abs(v)).toBeLessThanOrEqual(ALTURA_FLUTUANDO + 1e-12);
            if (p < TEMPO_PARA_FLUTUAR) expect(Math.abs(v)).toBeLessThanOrEqual(ALTURA_FLUTUANDO * (p / TEMPO_PARA_FLUTUAR) + 1e-12);
        }
        const maxApos = Math.max(...Array.from({ length: 400 }, (_, i) => Math.abs(flutuacao(5, 2 + i * 0.01, 0))));
        expect(maxApos).toBeGreaterThan(ALTURA_FLUTUANDO * 0.9);
    });
    it('faseDoNome é determinística e em [0, 6.28)', () => {
        expect(faseDoNome('Alice')).toBe(faseDoNome('Alice'));
        expect(faseDoNome('Alice')).not.toBe(faseDoNome('Bruno'));
        for (const n of ['', null, undefined, 'Alice', 'Zé 😀', 'x'.repeat(500), 12345]) {
            const f = faseDoNome(n);
            expect(f).toBeGreaterThanOrEqual(0);
            expect(f).toBeLessThan(6.28);
        }
        expect(faseDoNome(null)).toBe(0);
    });
});

describe('PROPRIEDADE: animação sempre termina nas regras e nunca atravessa obstáculos', () => {
    const distCasa = (px, pz, cx, cz) => Math.hypot(Math.max(cx - px, 0, px - (cx + 1)), Math.max(cz - pz, 0, pz - (cz + 1)));
    it('1500 mapas aleatórios', () => {
        const rnd = mulberry32(20240607);
        const stats = { voos: 0, pe: 0, nulos: 0, amostrasVoo: 0 };
        const violacoes = [];
        for (let m = 0; m < 1500; m++) {
            const lado = 20 + Math.floor(rnd() * 11);
            const alturas = new Map();
            for (let x = 0; x < lado; x++) for (let y = 0; y < lado; y++) if (rnd() < 0.18) alturas.set(k(x, y), 0.6 + rnd() * 8);
            const de = { x: Math.floor(rnd() * lado), y: Math.floor(rnd() * lado), alt: rnd() < 0.35 ? rnd() * 12 : 0 };
            const para = { x: Math.floor(rnd() * lado), y: Math.floor(rnd() * lado), alt: rnd() < 0.35 ? rnd() * 12 : 0 };
            const t = montarTrajeto(de, para, { alturas, mapSize: lado });
            if (!t) { stats.nulos++; continue; }
            const fim = [para.x + 0.5, para.alt, para.y + 0.5];
            const ctx = `mapa ${m} (${de.x},${de.y},${de.alt.toFixed(2)})->(${para.x},${para.y},${para.alt.toFixed(2)})`;
            // (a) posição final exata
            const pf = posicaoNoTrajeto(t, 1);
            if (pf[0] !== fim[0] || pf[1] !== fim[1] || pf[2] !== fim[2]) violacoes.push(`${ctx}: fim ${pf} != ${fim}`);
            const p0 = posicaoNoTrajeto(t, 0);
            if (p0[0] !== de.x + 0.5 || p0[1] !== de.alt || p0[2] !== de.y + 0.5) violacoes.push(`${ctx}: início ${p0}`);
            const cs = k(de.x, de.y); const ce = k(para.x, para.y);
            if (t.voando) {
                stats.voos++;
                // (b) altitude acima de todo obstáculo ao alcance do corpo
                for (let i = 0; i <= 400; i++) {
                    const [px, py, pz] = posicaoNoTrajeto(t, i / 400);
                    stats.amostrasVoo++;
                    for (let cx = Math.floor(px - 1); cx <= Math.floor(px + 1); cx++) {
                        for (let cz = Math.floor(pz - 1); cz <= Math.floor(pz + 1); cz++) {
                            const kk = k(cx, cz);
                            if (kk === cs || kk === ce) continue;
                            const h = alturas.get(kk);
                            if (h > 0 && distCasa(px, pz, cx, cz) <= RAIO_DO_TOKEN && py < h - 1e-9) {
                                violacoes.push(`${ctx}: voo alt ${py.toFixed(3)} < ${h.toFixed(3)} em casa ${kk} (t=${i / 400})`);
                            }
                        }
                    }
                }
            } else {
                stats.pe++;
                // (c) a pé: centro nunca no interior de casa bloqueada (exceto partida/chegada)
                const bloq = casasBloqueadas(alturas);
                const eps = 1e-6;
                for (let i = 0; i <= 400; i++) {
                    const [px, py, pz] = posicaoNoTrajeto(t, i / 400);
                    if (py !== 0 && de.alt === 0 && para.alt === 0) violacoes.push(`${ctx}: altitude ${py} no chão`);
                    for (const kk of bloq) {
                        if (kk === cs || kk === ce) continue;
                        const [cx, cz] = kk.split('_').map(Number);
                        if (px > cx + eps && px < cx + 1 - eps && pz > cz + eps && pz < cz + 1 - eps) {
                            violacoes.push(`${ctx}: a pé dentro de bloqueada ${kk} (t=${i / 400})`);
                        }
                    }
                }
            }
            if (violacoes.length > 15) break;
        }
        expect(violacoes.slice(0, 15)).toEqual([]);
        expect(stats.voos).toBeGreaterThan(100);
        expect(stats.pe).toBeGreaterThan(100);
    }, 120000);
});
