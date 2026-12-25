import { describe, it, expect } from 'vitest';
import {
    normalizarAura, anotarAlvoDaArea, rolarTurnosDaAura, auraNoChaoAcabou, rodadasRestantes, descreverAura,
    areasDasAuras, zonasDasAuras, aurasSobre, alvosNaAura, TURNOS_AURA_MAX,
} from './auraTurno';

const dano = { dano: { valor: '10' } };
const base = (extra = {}) => ({ raio: 2, alvos: 'inimigos', efeitos: dano, ...extra });
const pos = (x, y, cenaId = 'c1') => ({ x, y, z: 0, cenaId });
const ficha = (x, y, extra = {}) => ({ bio: {}, poderes: [], posicao: pos(x, y), vida: { atual: 100 }, ...extra });
const npc = (x, y, extra = {}) => ficha(x, y, { isNPC: true, ...extra });
const cenario = { ativa: 'c1', lista: { c1: { escala: 1.5 } } };
const item = (aura, extra = {}) => ({ id: 'a1', nome: 'Bolha', ativa: true, auraTurno: aura, ...extra });
const noChao = (x, y, extra = {}) => ({ cenaId: 'c1', x, y, z: 0, em: 1, rodada: 1, ...extra });

describe('normalizarAura: area fixa', () => {
    it('sem `fixa` os campos novos sao descartados e o resultado e o de sempre', () => {
        const a = normalizarAura(base({ onde: 'alvo', turnos: 3, aoAbrir: true, age: 'detonar', acaoDetonar: 'bonus' }));
        expect(Object.keys(a).sort()).toEqual(['alvos', 'efeitos', 'raio']);
    });
    it.each([['true'], [1], [false], [undefined]])('fixa=%j nao liga a area fixa', (fixa) => {
        expect(normalizarAura(base({ fixa }))).not.toHaveProperty('fixa');
    });
    it.each([[undefined], ['eu'], ['xyz']])('onde=%j nao grava onde', (onde) => {
        expect(normalizarAura(base({ fixa: true, onde }))).not.toHaveProperty('onde');
    });
    it('onde alvo', () => { expect(normalizarAura(base({ fixa: true, onde: 'alvo' })).onde).toBe('alvo'); });
    it.each([[3, '3'], ['3', '3'], [3.9, '3'], [150, '99'], ['1.000', '99'], ['1d4+1', '1d4+1'], [' 2D6 ', '2d6'], ['d4', '1d4']])('turnos %j -> %s', (v, esperado) => {
        expect(normalizarAura(base({ fixa: true, turnos: v })).turnos).toBe(esperado);
    });
    it.each([[0], [-2], [''], ['abc'], [null], [undefined], ['1d1'], ['0d6'], [{}], [NaN]])('turnos lixo %j -> sem prazo', (v) => {
        expect(normalizarAura(base({ fixa: true, turnos: v }))).not.toHaveProperty('turnos');
    });
    it('teto', () => { expect(TURNOS_AURA_MAX).toBe(99); });
    it('detonar grava age e acaoDetonar, e ignora aoAbrir', () => {
        const a = normalizarAura(base({ fixa: true, age: 'detonar', acaoDetonar: 'bonus', aoAbrir: true }));
        expect(a).toMatchObject({ age: 'detonar', acaoDetonar: 'bonus' });
        expect(a).not.toHaveProperty('aoAbrir');
    });
    it.each([['padrao', 'padrao'], ['', undefined], ['livre', undefined], [undefined, undefined]])('acaoDetonar %j', (v, e) => {
        expect(normalizarAura(base({ fixa: true, age: 'detonar', acaoDetonar: v })).acaoDetonar).toBe(e);
    });
    it('acaoDetonar sem detonar e descartada', () => {
        expect(normalizarAura(base({ fixa: true, acaoDetonar: 'bonus' }))).not.toHaveProperty('acaoDetonar');
    });
    it('aoAbrir so com true', () => {
        expect(normalizarAura(base({ fixa: true, aoAbrir: true })).aoAbrir).toBe(true);
        expect(normalizarAura(base({ fixa: true, aoAbrir: 'sim' }))).not.toHaveProperty('aoAbrir');
    });
    it('fixa sem efeito marca o lugar; detonar/aoAbrir sao ignorados', () => {
        const a = normalizarAura({ fixa: true, age: 'detonar', acaoDetonar: 'bonus', aoAbrir: true, turnos: 2 });
        expect(a).toEqual({ raio: 3, alvos: 'inimigos', fixa: true, turnos: '2' });
    });
    it('sem efeito e sem fixa = null', () => { expect(normalizarAura({ raio: 3 })).toBeNull(); });
});

describe('anotarAlvoDaArea', () => {
    const p = (aura, extra) => item(aura, extra);
    it('anota o nome do alvo quando fixa no alvo e ligada', () => {
        const x = p(base({ fixa: true, onde: 'alvo' }));
        anotarAlvoDaArea(x, 'pj:Goblin');
        expect(x.auraAlvo).toBe('Goblin');
    });
    it.each([[null], [''], ['pj:'], ['dummy1']])('alvo %j nao anota e apaga o antigo', (alvo) => {
        const x = p(base({ fixa: true, onde: 'alvo' }), { auraAlvo: 'Velho' });
        anotarAlvoDaArea(x, alvo);
        expect(x).not.toHaveProperty('auraAlvo');
    });
    it('desligado, nao fixa ou no proprio dono: apaga', () => {
        for (const x of [p(base({ fixa: true, onde: 'alvo' }), { ativa: false, auraAlvo: 'V' }), p(base(), { auraAlvo: 'V' }), p(base({ fixa: true }), { auraAlvo: 'V' })]) {
            anotarAlvoDaArea(x, 'pj:Goblin');
            expect(x).not.toHaveProperty('auraAlvo');
        }
        expect(() => anotarAlvoDaArea(null, 'pj:Goblin')).not.toThrow();
    });
});

describe('rolarTurnosDaAura', () => {
    it('sem turnos = 0', () => { expect(rolarTurnosDaAura(null)).toBe(0); expect(rolarTurnosDaAura({})).toBe(0); });
    it('numero fixo', () => { expect(rolarTurnosDaAura({ turnos: '3' })).toBe(3); });
    it('dado minimo e maximo', () => {
        expect(rolarTurnosDaAura({ turnos: '1d4+1' }, () => 0)).toBe(2);
        expect(rolarTurnosDaAura({ turnos: '1d4+1' }, () => 0.9999)).toBe(5);
    });
    it('dado gigante respeita o teto', () => { expect(rolarTurnosDaAura({ turnos: '50d100' }, () => 0.9999)).toBe(99); });
});

describe('auraNoChaoAcabou / rodadasRestantes', () => {
    it('sem prazo nunca acaba', () => {
        expect(auraNoChaoAcabou(noChao(0, 0), 500)).toBe(false);
        expect(rodadasRestantes(noChao(0, 0), 5)).toBeNull();
        expect(auraNoChaoAcabou(null, 3)).toBe(false);
        expect(rodadasRestantes(null, 3)).toBeNull();
    });
    it.each([[0, false], [1, false], [2, false], [3, false], [4, true]])('aberta fora de combate (3 rodadas), rodada %i -> %s', (r, e) => {
        expect(auraNoChaoAcabou(noChao(0, 0, { rodada: 0, turnos: 3 }), r)).toBe(e);
    });
    it.each([[3, false], [4, false], [5, true], [9, true], [0, true], [2, true], [1, true]])('aberta na rodada 3 por 2 rodadas; rodada %i -> %s (0 = encerrado, menor = reiniciado)', (r, e) => {
        expect(auraNoChaoAcabou(noChao(0, 0, { rodada: 3, turnos: 2 }), r)).toBe(e);
    });
    it('faltam', () => {
        const n = noChao(0, 0, { rodada: 3, turnos: 2 });
        expect(rodadasRestantes(n, 3)).toBe(2);
        expect(rodadasRestantes(n, 4)).toBe(1);
        expect(rodadasRestantes(n, 7)).toBe(0);
        expect(rodadasRestantes(noChao(0, 0, { rodada: 0, turnos: 3 }), 0)).toBe(3);
        expect(rodadasRestantes(noChao(0, 0, { rodada: 0, turnos: 3 }), 2)).toBe(2);
    });
});

describe('descreverAura', () => {
    const d = (a) => descreverAura(item(a));
    it('comum igual a antes', () => { expect(d(base())).toBe('aura de 2 casa(s), por turno: 10 de dano'); });
    it('fixa', () => {
        expect(d(base({ fixa: true }))).toBe('área fixa de 2 casa(s), por turno: 10 de dano');
        expect(d(base({ fixa: true, onde: 'alvo', turnos: '1d4', aoAbrir: true }))).toBe('área fixa de 2 casa(s) no alvo, 1d4 rodada(s), ao abrir e por turno: 10 de dano');
        expect(d(base({ fixa: true, age: 'detonar' }))).toBe('área fixa de 2 casa(s), ao detonar: 10 de dano');
        expect(d({ raio: 4, fixa: true })).toBe('área fixa de 4 casa(s), só marca o lugar');
    });
});

describe('areas, zonas e quem e afetado', () => {
    const montar = (aura, chao, extra = {}) => ({
        Heroi: ficha(50, 50, { poderes: [item(aura, chao ? { auraNoChao: chao } : {})], ...extra }),
        Goblin: npc(1, 1), Aliado: ficha(1, 0),
    });
    it('usa o lugar gravado com o dono longe', () => {
        const f = montar(base({ fixa: true }), noChao(0, 0));
        expect(areasDasAuras(f.Heroi, 'c1')[0].area).toMatchObject({ x: 0, y: 0, raio: 2 });
        expect(aurasSobre('Goblin', f, cenario, 'c1')).toHaveLength(1);
        expect(zonasDasAuras('Heroi', f.Heroi, 'c1')[0]).toMatchObject({ x: 0, y: 0 });
        expect(alvosNaAura('Heroi', 'a1', f, cenario)).toEqual(['Goblin']);
    });
    it('dono sem posicao nenhuma ainda afeta', () => {
        const f = montar(base({ fixa: true }), noChao(0, 0), { posicao: undefined });
        expect(aurasSobre('Goblin', f, cenario, 'c1')).toHaveLength(1);
        expect(alvosNaAura('Heroi', 'a1', f, cenario)).toEqual(['Goblin']);
    });
    it('sem lugar gravado = ainda nao abriu', () => {
        const f = montar(base({ fixa: true }), null);
        expect(areasDasAuras(f.Heroi, 'c1')).toEqual([]);
        expect(aurasSobre('Goblin', f, cenario, 'c1')).toEqual([]);
        expect(alvosNaAura('Heroi', 'a1', f, cenario)).toEqual([]);
    });
    it('area de outra cena nao aparece nem afeta', () => {
        const f = montar(base({ fixa: true }), noChao(0, 0, { cenaId: 'c2' }));
        expect(areasDasAuras(f.Heroi, 'c1')).toEqual([]);
        expect(aurasSobre('Goblin', f, cenario, 'c1')).toEqual([]);
        expect(zonasDasAuras('Heroi', f.Heroi, 'c1')).toEqual([]);
        // ao abrir/detonar usa a cena da area: o Goblin esta em outra cena
        expect(alvosNaAura('Heroi', 'a1', f, cenario)).toEqual([]);
    });
    it('detonar e marcador nunca agem por turno, mas aparecem no mapa', () => {
        for (const aura of [base({ fixa: true, age: 'detonar' }), { raio: 2, fixa: true }]) {
            const f = montar(aura, noChao(0, 0));
            expect(aurasSobre('Goblin', f, cenario, 'c1')).toEqual([]);
            expect(zonasDasAuras('Heroi', f.Heroi, 'c1')).toHaveLength(1);
        }
    });
    it('lados: aliados, inimigos e todos', () => {
        const q = (alvos) => alvosNaAura('Heroi', 'a1', montar(base({ fixa: true, alvos }), noChao(0, 0)), cenario).sort();
        expect(q('inimigos')).toEqual(['Goblin']);
        expect(q('aliados')).toEqual(['Aliado']);
        expect(q('todos')).toEqual(['Aliado', 'Goblin']);
    });
    it('derrotado, fora do raio, sem posicao e o dono ficam de fora', () => {
        const f = montar(base({ fixa: true, alvos: 'todos' }), noChao(0, 0));
        f.Heroi.posicao = pos(0, 0);
        f.Goblin.vida.atual = 0;
        f.Longe = npc(3, 0); f.Borda = npc(2, 2); f.SemPos = npc(0, 0, { posicao: undefined });
        expect(alvosNaAura('Heroi', 'a1', f, cenario).sort()).toEqual(['Aliado', 'Borda']);
    });
    it('dono/item inexistente e item desligado devolvem []', () => {
        const f = montar(base({ fixa: true }), noChao(0, 0));
        expect(alvosNaAura('Vilao', 'a1', f, cenario)).toEqual([]);
        expect(alvosNaAura('Heroi', 'zz', f, cenario)).toEqual([]);
        f.Heroi.poderes[0].ativa = false;
        expect(alvosNaAura('Heroi', 'a1', f, cenario)).toEqual([]);
    });
    it('aura comum continua acompanhando o token', () => {
        const f = montar(base(), null, { posicao: pos(0, 0) });
        expect(aurasSobre('Goblin', f, cenario, 'c1')).toHaveLength(1);
        f.Heroi.posicao = pos(40, 40);
        expect(aurasSobre('Goblin', f, cenario, 'c1')).toEqual([]);
    });
});
