import { describe, it, expect } from 'vitest';
import {
    normalizarExpansao, poderMedioJogadores, raioDaExpansao, posicaoDentro, fichaDentro, expansoesAbertas,
    acertoGarantidoPorExpansao, estaDerrotado, motivoDeFim, novosDentro, ehExpansao, escalaDaCena,
    AREA_BASE_PADRAO, AREA_BASE_MAX, RAIO_MAXIMO,
} from './expansaoDominio';

const pos = (x, y, z = 0, cena = 'c1') => ({ posicoes: { [cena]: { x, y, z } } });
const exp = (extra = {}) => ({ id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, ...extra });
const aberta = (extra = {}) => ({ cenaId: 'c1', x: 5, y: 5, z: 0, raio: 3, em: 1, atingidos: [], ...extra });

describe('normalizarExpansao', () => {
    it('defaults para entrada vazia/invalida', () => {
        [undefined, null, 'x', 5].forEach(v => {
            expect(normalizarExpansao(v)).toEqual({ tipo: 'fechada', areaBase: AREA_BASE_PADRAO, continuaAposDerrota: false, invertida: false, efeitosInimigos: null });
        });
    });
    it('aceita tipos validos e rejeita invalidos', () => {
        expect(normalizarExpansao({ tipo: 'aberta' }).tipo).toBe('aberta');
        expect(normalizarExpansao({ tipo: 'especial' }).tipo).toBe('especial');
        expect(normalizarExpansao({ tipo: 'xyz' }).tipo).toBe('fechada');
    });
    it('areaBase: floor, minimo cai no padrao, teto 100', () => {
        expect(normalizarExpansao({ areaBase: '7.9' }).areaBase).toBe(7);
        expect(normalizarExpansao({ areaBase: 0 }).areaBase).toBe(10);
        expect(normalizarExpansao({ areaBase: -3 }).areaBase).toBe(10);
        expect(normalizarExpansao({ areaBase: 'abc' }).areaBase).toBe(10);
        expect(normalizarExpansao({ areaBase: 100 }).areaBase).toBe(AREA_BASE_MAX);
        expect(normalizarExpansao({ areaBase: 9999 }).areaBase).toBe(100);
    });
    it('continuaAposDerrota so com true estrito; efeitosInimigos so objeto', () => {
        expect(normalizarExpansao({ continuaAposDerrota: true }).continuaAposDerrota).toBe(true);
        expect(normalizarExpansao({ continuaAposDerrota: 'true' }).continuaAposDerrota).toBe(false);
        expect(normalizarExpansao({ efeitosInimigos: { a: 1 } }).efeitosInimigos).toEqual({ a: 1 });
        expect(normalizarExpansao({ efeitosInimigos: 'x' }).efeitosInimigos).toBe(null);
    });
    it('idempotente', () => {
        const a = normalizarExpansao({ tipo: 'aberta', areaBase: 12, continuaAposDerrota: true });
        expect(normalizarExpansao(a)).toEqual(a);
    });
});

describe('ehExpansao', () => {
    it('so categoria expansao', () => {
        expect(ehExpansao(exp())).toBe(true);
        expect(ehExpansao({ categoria: 'poder' })).toBe(false);
        expect(ehExpansao(null)).toBe(false);
    });
});

describe('poderMedioJogadores', () => {
    const poderDe = f => f.p;
    it('media simples ignorando NPCs (isNPC e bio.mesa)', () => {
        const fichas = { Heroi: { p: 100 }, Aliado: { p: 300 }, Vilao: { p: 1e9, isNPC: true }, Chefe: { p: 1e9, bio: { mesa: 'npc' } } };
        expect(poderMedioJogadores(fichas, poderDe)).toBe(200);
    });
    it('ignora zero, negativo, invalido e entradas nulas', () => {
        const fichas = { A: { p: 0 }, B: { p: -5 }, C: { p: 'x' }, D: null, E: 'str', F: { p: 50 } };
        expect(poderMedioJogadores(fichas, poderDe)).toBe(50);
    });
    it('0 sem jogadores ou sem fichas', () => {
        expect(poderMedioJogadores({}, poderDe)).toBe(0);
        expect(poderMedioJogadores(null, poderDe)).toBe(0);
        expect(poderMedioJogadores({ V: { p: 5, isNPC: true } }, poderDe)).toBe(0);
    });
});

describe('raioDaExpansao', () => {
    it('sem media ou sem poder fica na base', () => {
        expect(raioDaExpansao({ areaBase: 10 }, 1000, 0)).toBe(10);
        expect(raioDaExpansao({ areaBase: 10 }, 0, 100)).toBe(10);
        expect(raioDaExpansao(null, null, null)).toBe(10);
    });
    it('10x a media = +25% (12.5 arredonda para 13); 100x = +50%', () => {
        expect(raioDaExpansao({ areaBase: 10 }, 1000, 100)).toBe(13);
        expect(raioDaExpansao({ areaBase: 10 }, 10000, 100)).toBe(15);
        expect(raioDaExpansao({ areaBase: 20 }, 1000, 100)).toBe(25);
    });
    it('nunca abaixo da base quando mais fraco que a media', () => {
        expect(raioDaExpansao({ areaBase: 10 }, 1, 1000)).toBe(10);
        expect(raioDaExpansao({ areaBase: 10 }, 100, 100)).toBe(10);
    });
    it('Aberta dobra a base', () => {
        expect(raioDaExpansao({ tipo: 'aberta', areaBase: 10 }, 1, 1)).toBe(20);
        expect(raioDaExpansao({ tipo: 'aberta', areaBase: 10 }, 1000, 100)).toBe(25);
    });
    it('limitado a 200', () => {
        expect(raioDaExpansao({ tipo: 'aberta', areaBase: 100 }, 1, 1)).toBe(RAIO_MAXIMO);
        expect(raioDaExpansao({ tipo: 'aberta', areaBase: 100 }, 1e30, 1)).toBe(200);
    });
    it('cresce monotonicamente com o poder', () => {
        let ant = 0;
        [1, 10, 100, 1e3, 1e5, 1e8].forEach(p => { const r = raioDaExpansao({ areaBase: 10 }, p, 1); expect(r).toBeGreaterThanOrEqual(ant); ant = r; });
    });
});

describe('escalaDaCena / posicaoDentro', () => {
    it('escala da cena ou padrao 1.5', () => {
        expect(escalaDaCena({ lista: { c1: { escala: 3 } } }, 'c1')).toBe(3);
        expect(escalaDaCena({}, 'c1')).toBe(1.5);
        expect(escalaDaCena(null, 'c1')).toBe(1.5);
    });
    it('Chebyshev em x/y, borda inclusa', () => {
        const a = aberta();
        expect(posicaoDentro(a, { x: 8, y: 8, z: 0 })).toBe(true);
        expect(posicaoDentro(a, { x: 9, y: 5, z: 0 })).toBe(false);
        expect(posicaoDentro(a, { x: 5, y: 2, z: 0 })).toBe(true);
        expect(posicaoDentro(a, { x: 5, y: 1, z: 0 })).toBe(false);
        expect(posicaoDentro(a, { x: 5, y: 5 })).toBe(true);
    });
    it('z dividido pela escala com floor', () => {
        const a = aberta({ raio: 3 });
        expect(posicaoDentro(a, { x: 5, y: 5, z: 4.4 }, 1.5)).toBe(true); // floor(2.93)=2
        expect(posicaoDentro(a, { x: 5, y: 5, z: 6 }, 1.5)).toBe(false); // 4
        expect(posicaoDentro(a, { x: 5, y: 5, z: 4.5 }, 1.5)).toBe(true); // 3
        expect(posicaoDentro(a, { x: 5, y: 5, z: -4.5 }, 1.5)).toBe(true);
        expect(posicaoDentro(a, { x: 5, y: 5, z: 9 }, 3)).toBe(true);
        expect(posicaoDentro(a, { x: 5, y: 5, z: 12 }, 3)).toBe(false);
    });
    it('entradas invalidas devolvem false', () => {
        expect(posicaoDentro(null, { x: 1, y: 1 })).toBe(false);
        expect(posicaoDentro(aberta(), null)).toBe(false);
        expect(posicaoDentro({ raio: 3 }, { x: 1, y: 1 })).toBe(false);
        expect(posicaoDentro(aberta(), { y: 1 })).toBe(false);
    });
    it('escala 0 ou invalida cai no padrao', () => {
        expect(posicaoDentro(aberta({ raio: 3 }), { x: 5, y: 5, z: 4.5 }, 0)).toBe(true);
    });
});

describe('fichaDentro', () => {
    it('usa posicoes[cenaId]', () => {
        expect(fichaDentro(aberta(), pos(6, 6), null)).toBe(true);
        expect(fichaDentro(aberta(), pos(20, 20), null)).toBe(false);
    });
    it('sem posicao na cena da Expansao nao esta dentro', () => {
        expect(fichaDentro(aberta(), pos(5, 5, 0, 'c2'), null)).toBe(false);
        expect(fichaDentro(aberta(), {}, null)).toBe(false);
    });
    it('sem cenaId, sem ficha ou sem ativa = false', () => {
        expect(fichaDentro(aberta({ cenaId: '' }), pos(5, 5), null)).toBe(false);
        expect(fichaDentro(aberta(), null, null)).toBe(false);
        expect(fichaDentro(null, pos(5, 5), null)).toBe(false);
    });
    it('usa a escala da cena do cenario', () => {
        const f = pos(5, 5, 6);
        expect(fichaDentro(aberta({ raio: 3 }), f, { lista: { c1: { escala: 1.5 } } })).toBe(false);
        expect(fichaDentro(aberta({ raio: 3 }), f, { lista: { c1: { escala: 3 } } })).toBe(true);
    });
});

describe('expansoesAbertas', () => {
    const fichas = () => ({
        Heroi: { poderes: [exp({ expansaoAtiva: aberta() }), exp({ id: 'e2', expansaoAtiva: aberta(), ativa: false }), { id: 'p', categoria: 'poder', ativa: true, expansaoAtiva: aberta() }, exp({ id: 'e3' })] },
        Vilao: { poderes: [exp({ id: 'v', expansaoAtiva: aberta({ cenaId: 'c2' }) })] },
        Aliado: { poderes: 'x' }, Chefe: null,
    });
    it('so ativas, com registro, de categoria expansao', () => {
        const r = expansoesAbertas(fichas());
        expect(r.map(x => x.poder.id).sort()).toEqual(['e1', 'v']);
        expect(r[0]).toHaveProperty('dono');
        expect(r[0]).toHaveProperty('ficha');
    });
    it('filtra por cena', () => {
        expect(expansoesAbertas(fichas(), 'c2').map(x => x.dono)).toEqual(['Vilao']);
        expect(expansoesAbertas(fichas(), 'c9')).toEqual([]);
    });
    it('entrada nula devolve []', () => { expect(expansoesAbertas(null)).toEqual([]); });
});

describe('acertoGarantidoPorExpansao', () => {
    const atacante = (extra = {}) => ({ ...pos(5, 5), poderes: [exp({ expansaoAtiva: aberta(), ...extra })] });
    it('alvo dentro com expansao aberta = true', () => {
        expect(acertoGarantidoPorExpansao(atacante(), pos(6, 6), null)).toBe(true);
    });
    it('alvo fora = false', () => { expect(acertoGarantidoPorExpansao(atacante(), pos(30, 30), null)).toBe(false); });
    it('nunca contra si mesmo (mesma referencia)', () => {
        const a = atacante();
        expect(acertoGarantidoPorExpansao(a, a, null)).toBe(false);
    });
    it('item desligado ou sem registro aberto = false', () => {
        expect(acertoGarantidoPorExpansao(atacante({ ativa: false }), pos(5, 5), null)).toBe(false);
        expect(acertoGarantidoPorExpansao({ poderes: [exp()] }, pos(5, 5), null)).toBe(false);
    });
    it('entradas invalidas', () => {
        expect(acertoGarantidoPorExpansao(null, pos(5, 5), null)).toBe(false);
        expect(acertoGarantidoPorExpansao(atacante(), null, null)).toBe(false);
        expect(acertoGarantidoPorExpansao({}, pos(5, 5), null)).toBe(false);
    });
});

describe('estaDerrotado', () => {
    it('vida 0 ou negativa', () => {
        expect(estaDerrotado({ vida: { atual: 0 } })).toBe(true);
        expect(estaDerrotado({ vida: { atual: -4 } })).toBe(true);
        expect(estaDerrotado({ vida: { atual: '0' } })).toBe(true);
    });
    it('vida positiva nao e derrotado', () => { expect(estaDerrotado({ vida: { atual: 1 } })).toBe(false); });
    it('inconsciente derrota mesmo com vida', () => {
        expect(estaDerrotado({ vida: { atual: 50 }, condicoes: [{ id: 'inconsciente', stacks: 1 }] })).toBe(true);
    });
    it('vida ausente NAO e derrotado', () => {
        expect(estaDerrotado({})).toBe(false);
        expect(estaDerrotado({ vida: {} })).toBe(false);
        expect(estaDerrotado({ vida: { atual: null } })).toBe(false);
        expect(estaDerrotado(null)).toBe(false);
    });
    it('outro estado nao derrota', () => {
        expect(estaDerrotado({ vida: { atual: 5 }, condicoes: [{ id: 'cego', stacks: 2 }] })).toBe(false);
    });
});

describe('motivoDeFim', () => {
    const f = { vida: { atual: 10 } };
    const p = (extra = {}) => exp({ expansaoAtiva: aberta(), ...extra });
    it('continua = vazio', () => { expect(motivoDeFim(f, p(), 'c1')).toBe(''); });
    it('cena mudou', () => { expect(motivoDeFim(f, p(), 'c2')).toMatch(/cena/); });
    it('cena ativa vazia vira default', () => {
        expect(motivoDeFim(f, p({ expansaoAtiva: aberta({ cenaId: 'default' }) }), undefined)).toBe('');
        expect(motivoDeFim(f, p(), undefined)).toMatch(/cena/);
    });
    it('derrota termina, salvo continuaAposDerrota', () => {
        const morto = { vida: { atual: 0 } };
        expect(motivoDeFim(morto, p(), 'c1')).toMatch(/derrotado/);
        expect(motivoDeFim(morto, p({ expansao: { continuaAposDerrota: true } }), 'c1')).toBe('');
    });
    it('cena mudou prevalece mesmo com continuaAposDerrota', () => {
        expect(motivoDeFim(f, p({ expansao: { continuaAposDerrota: true } }), 'c2')).toMatch(/cena/);
    });
    it('item desligado, sem registro ou nao-expansao = vazio', () => {
        expect(motivoDeFim(f, p({ ativa: false }), 'c2')).toBe('');
        expect(motivoDeFim(f, exp(), 'c2')).toBe('');
        expect(motivoDeFim(f, { categoria: 'poder', ativa: true, expansaoAtiva: aberta() }, 'c2')).toBe('');
    });
});

describe('novosDentro', () => {
    const fichas = { Heroi: pos(5, 5), Aliado: pos(6, 6), Vilao: pos(7, 7), Chefe: pos(40, 40), Fora: {} };
    it('lista quem esta dentro', () => {
        expect(novosDentro(aberta(), fichas, null).sort()).toEqual(['Aliado', 'Heroi', 'Vilao']);
    });
    it('pula atingidos (comparando sanitizado)', () => {
        expect(novosDentro(aberta({ atingidos: ['Heroi', 'Vilao'] }), fichas, null)).toEqual(['Aliado']);
        expect(novosDentro(aberta({ atingidos: ['A.b'] }), { 'A_b': pos(5, 5) }, null)).toEqual([]);
    });
    it('aplica filtro (nome, ficha)', () => {
        const visto = [];
        const r = novosDentro(aberta(), fichas, null, (n, f) => { visto.push(f); return n === 'Vilao'; });
        expect(r).toEqual(['Vilao']);
        expect(visto.every(Boolean)).toBe(true);
    });
    it('entradas invalidas', () => {
        expect(novosDentro(null, fichas, null)).toEqual([]);
        expect(novosDentro(aberta(), null, null)).toEqual([]);
        expect(novosDentro(aberta({ atingidos: 'x' }), { Heroi: pos(5, 5) }, null)).toEqual(['Heroi']);
    });
});
