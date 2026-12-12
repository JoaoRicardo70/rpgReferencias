import { describe, it, expect } from 'vitest';
import {
    DURACAO_MINIMA_ARREMESSO, DURACAO_MAXIMA_ARREMESSO, PONTOS_DO_VOO, ARCO_MAXIMO, AVANCO_NA_BATIDA, DURACAO_DA_ONDA,
    ESTILHACOS_POR_CASA, GRAVIDADE, ALTURA_DO_CHAO_DOS_ESTILHACOS, DURACAO_DO_EFEITO,
    arremessoDoToken, trajetoDoArremesso, lugarDoImpacto, ondaDeImpacto, acaso, estilhacosDasQuebradas, posicaoDoEstilhaco, opacidadeDoEfeito,
} from './arremesso3D';

describe('arremessoDoToken', () => {
    const ef = { id: 'a', nome: 'Bruno', destino: [8, 2, 0] };
    it('casa por nome e destino', () => { expect(arremessoDoToken(ef, 'Bruno', 8, 2)).toBe(ef); });
    it('outro nome ou outra casa -> null', () => {
        expect(arremessoDoToken(ef, 'Alice', 8, 2)).toBeNull();
        expect(arremessoDoToken(ef, 'Bruno', 7, 2)).toBeNull();
        expect(arremessoDoToken(ef, 'Bruno', 8, 3)).toBeNull();
    });
    it('sem destino no efeito, vale só pelo nome', () => {
        const e = { nome: 'Bruno' };
        expect(arremessoDoToken(e, 'Bruno', 1, 1)).toBe(e);
    });
    it('destino inválido é ignorado', () => {
        const e = { nome: 'Bruno', destino: ['x', 2] };
        expect(arremessoDoToken(e, 'Bruno', 1, 1)).toBe(e);
    });
    it('null/undefined/sem nome -> null', () => {
        expect(arremessoDoToken(null, 'Bruno', 1, 1)).toBeNull();
        expect(arremessoDoToken(undefined, 'Bruno', 1, 1)).toBeNull();
        expect(arremessoDoToken(ef, '', 8, 2)).toBeNull();
        expect(arremessoDoToken(ef, undefined, 8, 2)).toBeNull();
        expect(arremessoDoToken({ rota: [] }, 'Bruno', 1, 1)).toBeNull(); // efeito antigo sem nome
    });
});

describe('trajetoDoArremesso', () => {
    it('voo reto com arco: começa em de, termina no centro da casa de destino', () => {
        const t = trajetoDoArremesso([2.5, 0, 0.5], { x: 8, y: 0, alt: 0 });
        expect(t).toMatchObject({ voando: true, arremesso: true });
        expect(t.pontos).toHaveLength(PONTOS_DO_VOO + 1);
        expect(t.pontos[0]).toEqual([2.5, 0, 0.5]);
        expect(t.pontos.at(-1)).toEqual([8.5, 0, 0.5]);
        const meio = t.pontos[PONTOS_DO_VOO / 2];
        expect(meio[1]).toBeGreaterThan(0.3);
        expect(meio[0]).toBeCloseTo(5.5);
        t.pontos.forEach(p => expect(p[2]).toBeCloseTo(0.5));
    });
    it('comprimento bate com a soma dos segmentos', () => {
        const t = trajetoDoArremesso([0.5, 0, 0.5], { x: 5, y: 5, alt: 2 });
        let s = 0;
        for (let i = 1; i < t.pontos.length; i++) s += Math.hypot(...t.pontos[i].map((v, k) => v - t.pontos[i - 1][k]));
        expect(t.comprimento).toBeCloseTo(s, 6);
    });
    it('arco limitado ao máximo em distâncias enormes', () => {
        const t = trajetoDoArremesso([0.5, 0, 0.5], { x: 500, y: 0, alt: 0 });
        const topo = Math.max(...t.pontos.map(p => p[1]));
        expect(topo).toBeLessThanOrEqual(ARCO_MAXIMO + 1e-9);
        expect(topo).toBeCloseTo(ARCO_MAXIMO, 5);
    });
    it('termina mais baixo: sem arco para cima (nunca passa da altura inicial)', () => {
        const t = trajetoDoArremesso([0.5, 6, 0.5], { x: 9, y: 0, alt: 0 });
        t.pontos.forEach(p => expect(p[1]).toBeLessThanOrEqual(6 + 1e-9));
        expect(t.pontos.at(-1)[1]).toBe(0);
    });
    it('termina mais alto: sobe e arca', () => {
        const t = trajetoDoArremesso([0.5, 0, 0.5], { x: 9, y: 0, alt: 3 });
        expect(Math.max(...t.pontos.map(p => p[1]))).toBeGreaterThan(3);
        expect(t.pontos.at(-1)[1]).toBe(3);
    });
    it('altura negativa é tratada como 0', () => {
        const t = trajetoDoArremesso([0.5, -4, 0.5], { x: 3, y: 0, alt: -2 });
        t.pontos.forEach(p => expect(p[1]).toBeGreaterThanOrEqual(0));
    });
    it('impacto numa casa vizinha: avança na direção dela e volta para a casa final', () => {
        const t = trajetoDoArremesso([0.5, 0, 0.5], { x: 5, y: 0, alt: 0 }, [6, 0]);
        expect(t.pontos).toHaveLength(PONTOS_DO_VOO + 3);
        const avanco = t.pontos.at(-2);
        expect(avanco[0]).toBeCloseTo(5.5 + AVANCO_NA_BATIDA);
        expect(avanco[2]).toBeCloseTo(0.5);
        expect(t.pontos.at(-1)).toEqual([5.5, 0, 0.5]);
    });
    it('impacto na diagonal avança na direção certa', () => {
        const t = trajetoDoArremesso([0.5, 0, 0.5], { x: 5, y: 5, alt: 0 }, [4, 6]);
        const a = t.pontos.at(-2);
        expect(a[0]).toBeLessThan(5.5);
        expect(a[2]).toBeGreaterThan(5.5);
        expect(Math.hypot(a[0] - 5.5, a[2] - 5.5)).toBeCloseTo(AVANCO_NA_BATIDA);
    });
    it('impacto na própria casa final ou longe demais (>=1.6) não acrescenta a batida', () => {
        expect(trajetoDoArremesso([0.5, 0, 0.5], { x: 5, y: 0, alt: 0 }, [5, 0]).pontos).toHaveLength(PONTOS_DO_VOO + 1);
        expect(trajetoDoArremesso([0.5, 0, 0.5], { x: 5, y: 0, alt: 0 }, [9, 0]).pontos).toHaveLength(PONTOS_DO_VOO + 1);
    });
    it('impacto inválido é ignorado', () => {
        expect(trajetoDoArremesso([0.5, 0, 0.5], { x: 5, y: 0, alt: 0 }, ['a', 'b']).pontos).toHaveLength(PONTOS_DO_VOO + 1);
        expect(trajetoDoArremesso([0.5, 0, 0.5], { x: 5, y: 0, alt: 0 }, 'x').pontos).toHaveLength(PONTOS_DO_VOO + 1);
    });
    it('duração: mínima para voos curtos, máxima para longos, proporcional no meio', () => {
        expect(trajetoDoArremesso([0.5, 0, 0.5], { x: 1, y: 0, alt: 0 }).duracao).toBe(DURACAO_MINIMA_ARREMESSO);
        expect(trajetoDoArremesso([0.5, 0, 0.5], { x: 400, y: 0, alt: 0 }).duracao).toBe(DURACAO_MAXIMA_ARREMESSO);
        const meio = trajetoDoArremesso([0.5, 0, 0.5], { x: 10, y: 0, alt: 0 });
        expect(meio.duracao).toBeGreaterThanOrEqual(DURACAO_MINIMA_ARREMESSO);
        expect(meio.duracao).toBeLessThanOrEqual(DURACAO_MAXIMA_ARREMESSO);
    });
    it('null: de/para ausentes, de curto, ou já está no destino sem impacto', () => {
        expect(trajetoDoArremesso(null, { x: 1, y: 1, alt: 0 })).toBeNull();
        expect(trajetoDoArremesso(undefined, { x: 1, y: 1, alt: 0 })).toBeNull();
        expect(trajetoDoArremesso([1, 2], { x: 1, y: 1, alt: 0 })).toBeNull();
        expect(trajetoDoArremesso('abc', { x: 1, y: 1, alt: 0 })).toBeNull();
        expect(trajetoDoArremesso([0.5, 0, 0.5], null)).toBeNull();
        expect(trajetoDoArremesso([3.5, 0, 4.5], { x: 3, y: 4, alt: 0 })).toBeNull();
    });
    it('já no destino mas com impacto vizinho ainda faz o tranco', () => {
        const t = trajetoDoArremesso([3.5, 0, 4.5], { x: 3, y: 4, alt: 0 }, [4, 4]);
        expect(t).not.toBeNull();
        expect(t.comprimento).toBeCloseTo(AVANCO_NA_BATIDA * 2, 6);
    });
    it('NaN em para.x não gera NaN nos pontos', () => {
        const t = trajetoDoArremesso([0.5, 0, 0.5], { x: NaN, y: 3, alt: undefined });
        if (t) t.pontos.forEach(p => p.forEach(v => expect(Number.isFinite(v)).toBe(true)));
    });
});

describe('lugarDoImpacto', () => {
    it('centro da casa e altura final', () => {
        expect(lugarDoImpacto({ impacto: [6, 2] }, 1.5)).toEqual([6.5, 1.5, 2.5]);
    });
    it('altura padrão 0 e negativa vira 0', () => {
        expect(lugarDoImpacto({ impacto: [6, 2] })[1]).toBe(0);
        expect(lugarDoImpacto({ impacto: [6, 2] }, -3)[1]).toBe(0);
    });
    it('null sem impacto, inválido ou efeito ausente', () => {
        expect(lugarDoImpacto({ impacto: null })).toBeNull();
        expect(lugarDoImpacto({})).toBeNull();
        expect(lugarDoImpacto(null)).toBeNull();
        expect(lugarDoImpacto(undefined)).toBeNull();
        expect(lugarDoImpacto({ impacto: ['a', 1] })).toBeNull();
        expect(lugarDoImpacto({ impacto: [1] })).toBeNull();
    });
});

describe('ondaDeImpacto', () => {
    it('começa pequena e opaca, termina grande e invisível', () => {
        const a = ondaDeImpacto(0);
        expect(a).toEqual({ raio: 0.2, opacidade: 1, visivel: true });
        const z = ondaDeImpacto(DURACAO_DA_ONDA);
        expect(z.raio).toBeCloseTo(1.8);
        expect(z.opacidade).toBe(0);
        expect(z.visivel).toBe(false);
    });
    it('raio cresce e opacidade cai de forma monótona', () => {
        let r = -1; let o = 2;
        for (let t = 0; t <= DURACAO_DA_ONDA; t += 0.05) {
            const w = ondaDeImpacto(t);
            expect(w.raio).toBeGreaterThanOrEqual(r);
            expect(w.opacidade).toBeLessThanOrEqual(o);
            r = w.raio; o = w.opacidade;
        }
    });
    it('t negativo, enorme, NaN e string não quebram', () => {
        expect(ondaDeImpacto(-5).raio).toBe(0.2);
        expect(ondaDeImpacto(99).visivel).toBe(false);
        expect(ondaDeImpacto(NaN).raio).toBe(0.2);
        expect(ondaDeImpacto('x').visivel).toBe(true);
    });
});

describe('acaso', () => {
    it('determinístico e em [0,1)', () => {
        for (let i = 0; i < 200; i++) {
            const v = acaso(i, i * 3, i, i % 5);
            expect(v).toBe(acaso(i, i * 3, i, i % 5));
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThan(1);
        }
    });
    it('varia com x, y, índice e canal', () => {
        const base = acaso(3, 4, 1, 0);
        expect(acaso(4, 4, 1, 0)).not.toBe(base);
        expect(acaso(3, 5, 1, 0)).not.toBe(base);
        expect(acaso(3, 4, 2, 0)).not.toBe(base);
        expect(acaso(3, 4, 1, 1)).not.toBe(base);
    });
    it('distribuição razoável (média perto de 0.5)', () => {
        let s = 0; const n = 2000;
        for (let i = 0; i < n; i++) s += acaso(i % 40, Math.floor(i / 40), i, 3);
        expect(s / n).toBeGreaterThan(0.4);
        expect(s / n).toBeLessThan(0.6);
    });
    it('entradas estranhas não geram NaN', () => {
        [[NaN, undefined, undefined], [-5, -9, -1], [1e12, 1e12, 1e6], ['a', 'b', 'c']].forEach(([x, y, i]) => {
            const v = acaso(x, y, i);
            expect(Number.isFinite(v)).toBe(true);
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThan(1);
        });
    });
});

describe('estilhacosDasQuebradas', () => {
    it('ESTILHACOS_POR_CASA por casa válida, dentro da casa e com campos finitos', () => {
        const l = estilhacosDasQuebradas([[3, 4], [10, 0]]);
        expect(l).toHaveLength(2 * ESTILHACOS_POR_CASA);
        l.slice(0, ESTILHACOS_POR_CASA).forEach((e) => {
            expect(e.x).toBeGreaterThanOrEqual(3.2); expect(e.x).toBeLessThanOrEqual(3.8);
            expect(e.z).toBeGreaterThanOrEqual(4.2); expect(e.z).toBeLessThanOrEqual(4.8);
            expect(e.y).toBeGreaterThanOrEqual(0.2);
            expect(e.vy).toBeGreaterThanOrEqual(2);
            expect(e.tamanho).toBeGreaterThanOrEqual(0.08);
            Object.values(e).forEach(v => expect(Number.isFinite(v)).toBe(true));
        });
    });
    it('estável entre chamadas', () => {
        expect(estilhacosDasQuebradas([[1, 1]])).toEqual(estilhacosDasQuebradas([[1, 1]]));
    });
    it('casas diferentes dão estilhaços diferentes', () => {
        expect(estilhacosDasQuebradas([[1, 1]])[0].vx).not.toBe(estilhacosDasQuebradas([[2, 1]])[0].vx);
    });
    it('vazio, null, não-array e entradas inválidas', () => {
        expect(estilhacosDasQuebradas([])).toEqual([]);
        expect(estilhacosDasQuebradas(null)).toEqual([]);
        expect(estilhacosDasQuebradas(undefined)).toEqual([]);
        expect(estilhacosDasQuebradas('x')).toEqual([]);
        expect(estilhacosDasQuebradas({ 0: [1, 1] })).toEqual([]);
        expect(estilhacosDasQuebradas([null, ['a', 1], [1], 'z', [2, 2]])).toHaveLength(ESTILHACOS_POR_CASA);
    });
});

describe('posicaoDoEstilhaco', () => {
    const e = { x: 1, y: 1, z: 2, vx: 1, vy: 3, vz: -1, giro: 4, tamanho: 0.1 };
    it('em t=0 está na origem', () => {
        expect(posicaoDoEstilhaco(e, 0)).toEqual({ x: 1, y: 1, z: 2, angulo: 0 });
    });
    it('sobe antes de cair (gravidade)', () => {
        const t = 3 / GRAVIDADE;
        expect(posicaoDoEstilhaco(e, t).y).toBeGreaterThan(e.y);
    });
    it('t negativo = t 0', () => {
        expect(posicaoDoEstilhaco(e, -3)).toEqual(posicaoDoEstilhaco(e, 0));
    });
    it('nunca fica abaixo do chão e para de deslizar ao pousar', () => {
        for (let t = 0; t <= 10; t += 0.05) expect(posicaoDoEstilhaco(e, t).y).toBeGreaterThanOrEqual(ALTURA_DO_CHAO_DOS_ESTILHACOS - 1e-9);
        const a = posicaoDoEstilhaco(e, 5); const b = posicaoDoEstilhaco(e, 50);
        expect(a).toEqual(b);
        expect(a.y).toBe(ALTURA_DO_CHAO_DOS_ESTILHACOS);
    });
    it('pouso é contínuo: logo antes de pousar a altura está perto do chão', () => {
        const pouso = (e.vy + Math.sqrt(e.vy * e.vy + 2 * GRAVIDADE * (e.y - ALTURA_DO_CHAO_DOS_ESTILHACOS))) / GRAVIDADE;
        expect(posicaoDoEstilhaco(e, pouso - 1e-4).y).toBeCloseTo(ALTURA_DO_CHAO_DOS_ESTILHACOS, 2);
    });
    it('estilhaço já no chão (y baixo, vy 0) fica no chão', () => {
        const p = posicaoDoEstilhaco({ ...e, y: 0, vy: 0 }, 1);
        expect(p.y).toBe(ALTURA_DO_CHAO_DOS_ESTILHACOS);
    });
    it('todos os estilhaços gerados ficam acima do chão ao longo do tempo', () => {
        estilhacosDasQuebradas([[5, 5], [0, 0]]).forEach((s) => {
            for (let t = 0; t <= 3; t += 0.1) {
                const p = posicaoDoEstilhaco(s, t);
                expect(p.y).toBeGreaterThanOrEqual(ALTURA_DO_CHAO_DOS_ESTILHACOS - 1e-9);
                Object.values(p).forEach(v => expect(Number.isFinite(v)).toBe(true));
            }
        });
    });
});

describe('opacidadeDoEfeito', () => {
    it('1 nos dois primeiros terços, cai até 0 no fim', () => {
        expect(opacidadeDoEfeito(0)).toBe(1);
        expect(opacidadeDoEfeito(DURACAO_DO_EFEITO * 2 / 3)).toBeCloseTo(1, 10); // fronteira do terço
        expect(opacidadeDoEfeito(DURACAO_DO_EFEITO * 5 / 6)).toBeCloseTo(0.5);
        expect(opacidadeDoEfeito(DURACAO_DO_EFEITO)).toBe(0);
    });
    it('limitada em [0,1] fora do intervalo e com duração própria', () => {
        expect(opacidadeDoEfeito(99)).toBe(0);
        expect(opacidadeDoEfeito(-3)).toBe(1);
        expect(opacidadeDoEfeito(NaN)).toBe(1);
        expect(opacidadeDoEfeito(3, 6)).toBe(1);
        expect(opacidadeDoEfeito(6, 6)).toBe(0);
    });
});
