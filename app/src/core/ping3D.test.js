import { describe, it, expect } from 'vitest';
import {
    DURACAO_DO_PING, INTERVALO_ENTRE_PINGS, PING_VELHO,
    criarPing, podePingar, registrarChegadas, pingsAtivos, teclaDoPing,
} from './ping3D';

const P = (id, extra = {}) => ({ id, autor: 'Ana', cenaId: 'default', x: 1, y: 2, z: 0, ts: 1000, ...extra });

describe('constantes', () => {
    it('valores esperados', () => {
        expect(DURACAO_DO_PING).toBe(5000);
        expect(INTERVALO_ENTRE_PINGS).toBe(1500);
        expect(PING_VELHO).toBe(300000);
    });
});

describe('criarPing', () => {
    it('monta o ping completo', () => {
        const p = criarPing({ autor: 'Ana', cenaId: 'c1', x: 3, y: 4, z: 2.5, agora: 1234567, sorteio: 0.5 });
        expect(p).toMatchObject({ autor: 'Ana', cenaId: 'c1', x: 3, y: 4, z: 2.5, ts: 1234567 });
        expect(p.id).toMatch(/^ping_/);
    });
    it('null sem autor ou sem casa', () => {
        expect(criarPing({ x: 1, y: 1 })).toBeNull();
        expect(criarPing({ autor: '', x: 1, y: 1 })).toBeNull();
        expect(criarPing({ autor: 'A', y: 1 })).toBeNull();
        expect(criarPing({ autor: 'A', x: 1 })).toBeNull();
        expect(criarPing({ autor: 'A', x: 'abc', y: 1 })).toBeNull();
        expect(criarPing()).toBeNull();
    });
    it('arredonda x/y, z nunca negativo, cena padrão', () => {
        const p = criarPing({ autor: 'A', x: 2.6, y: 3.4, z: -5, agora: 10 });
        expect(p).toMatchObject({ x: 3, y: 3, z: 0, cenaId: 'default' });
        expect(criarPing({ autor: 'A', x: 1, y: 1, z: 'x' }).z).toBe(0);
    });
    it('ids diferem por hora e por sorteio', () => {
        const a = criarPing({ autor: 'A', x: 1, y: 1, agora: 1, sorteio: 0.1 });
        const b = criarPing({ autor: 'A', x: 1, y: 1, agora: 2, sorteio: 0.1 });
        const c = criarPing({ autor: 'A', x: 1, y: 1, agora: 1, sorteio: 0.9 });
        expect(new Set([a.id, b.id, c.id]).size).toBe(3);
    });
});

describe('podePingar', () => {
    it('sem último ping: pode', () => {
        expect(podePingar(undefined, 100)).toBe(true);
        expect(podePingar(-Infinity, 100)).toBe(true);
    });
    it('respeita 1,5 s', () => {
        expect(podePingar(1000, 2499)).toBe(false);
        expect(podePingar(1000, 2500)).toBe(true);
        expect(podePingar(1000, 1000)).toBe(false);
    });
    it('intervalo customizado', () => {
        expect(podePingar(0, 100, 50)).toBe(true);
    });
});

describe('registrarChegadas', () => {
    it('primeira vez (null): tudo que existe vira -Infinity', () => {
        const r = registrarChegadas(null, { a: P('x1'), b: P('x2') }, 5000);
        expect(r).toEqual({ x1: -Infinity, x2: -Infinity });
    });
    it('primeira vez sem pings: objeto vazio (não null)', () => {
        expect(registrarChegadas(null, null, 1)).toEqual({});
        expect(registrarChegadas(null, undefined, 1)).toEqual({});
    });
    it('ignora entradas sem id', () => {
        expect(registrarChegadas(null, { a: null, b: { x: 1 } }, 1)).toEqual({});
    });
    it('depois: id novo conta de agora, ponha o relógio do autor +-2 min', () => {
        const base = registrarChegadas(null, {}, 0);
        const agora = 1_000_000;
        const r1 = registrarChegadas(base, { a: P('n1', { ts: agora - 120000 }) }, agora);
        expect(r1.n1).toBe(agora);
        const r2 = registrarChegadas(base, { a: P('n2', { ts: agora + 120000 }) }, agora);
        expect(r2.n2).toBe(agora);
    });
    it('além de 5 min de diferença (passado ou futuro): -Infinity', () => {
        const agora = 10_000_000;
        expect(registrarChegadas({}, { a: P('v', { ts: agora - PING_VELHO - 1 }) }, agora).v).toBe(-Infinity);
        expect(registrarChegadas({}, { a: P('f', { ts: agora + PING_VELHO + 1 }) }, agora).f).toBe(-Infinity);
        expect(registrarChegadas({}, { a: P('l', { ts: agora - PING_VELHO }) }, agora).l).toBe(agora);
    });
    it('ts ausente conta como 0 (velho)', () => {
        expect(registrarChegadas({}, { a: P('s', { ts: undefined }) }, 10_000_000).s).toBe(-Infinity);
    });
    it('nada mudou: devolve o MESMO objeto', () => {
        const ch = { a: 100, b: -Infinity };
        expect(registrarChegadas(ch, { x: P('a'), y: P('b') }, 999)).toBe(ch);
        const vazio = {};
        expect(registrarChegadas(vazio, {}, 1)).toBe(vazio);
        expect(registrarChegadas(vazio, null, 1)).toBe(vazio);
    });
    it('poda ids que sumiram e mantém os demais; não muta o original', () => {
        const ch = { a: 100, b: 200 };
        const r = registrarChegadas(ch, { x: P('a') }, 999);
        expect(r).toEqual({ a: 100 });
        expect(r).not.toBe(ch);
        expect(ch).toEqual({ a: 100, b: 200 });
    });
    it('poda e adiciona ao mesmo tempo', () => {
        const r = registrarChegadas({ a: 1 }, { x: P('b', { ts: 999 }) }, 1000);
        expect(r).toEqual({ b: 1000 });
    });
    it('id já conhecido mantém a chegada original', () => {
        const r = registrarChegadas({ a: 100 }, { x: P('a'), y: P('b', { ts: 500 }) }, 600);
        expect(r.a).toBe(100);
        expect(r.b).toBe(600);
    });
});

describe('pingsAtivos', () => {
    const agora = 100000;
    it('mostra o que chegou há 0 a 5 s, com idade e fração', () => {
        const r = pingsAtivos({ a: P('a') }, { a: agora - 2500 }, 'default', agora);
        expect(r).toHaveLength(1);
        expect(r[0]).toMatchObject({ id: 'a', chegouEm: agora - 2500, idade: 2500, fracao: 0.5 });
    });
    it('limites: idade 0 entra, 5000 entra, 5001 sai, negativa sai', () => {
        const pings = { a: P('a'), b: P('b'), c: P('c'), d: P('d') };
        const ch = { a: agora, b: agora - 5000, c: agora - 5001, d: agora + 1 };
        expect(pingsAtivos(pings, ch, 'default', agora).map(p => p.id).sort()).toEqual(['a', 'b']);
    });
    it('baseline (-Infinity), desconhecido e chegadas null: nada', () => {
        expect(pingsAtivos({ a: P('a') }, { a: -Infinity }, 'default', agora)).toEqual([]);
        expect(pingsAtivos({ a: P('a') }, {}, 'default', agora)).toEqual([]);
        expect(pingsAtivos({ a: P('a') }, null, 'default', agora)).toEqual([]);
    });
    it('filtra por cena (ausente = default)', () => {
        const pings = { a: P('a', { cenaId: 'c2' }), b: P('b', { cenaId: undefined }), c: P('c') };
        const ch = { a: agora, b: agora, c: agora };
        expect(pingsAtivos(pings, ch, 'c2', agora).map(p => p.id)).toEqual(['a']);
        expect(pingsAtivos(pings, ch, 'default', agora).map(p => p.id).sort()).toEqual(['b', 'c']);
        expect(pingsAtivos(pings, ch, undefined, agora).map(p => p.id).sort()).toEqual(['b', 'c']);
    });
    it('descarta x/y não finitos e entradas inválidas; null/undefined pings', () => {
        const pings = { a: P('a', { x: NaN }), b: P('b', { y: 'abc' }), c: null, d: { x: 1, y: 1 }, e: P('e') };
        const ch = { a: agora, b: agora, e: agora };
        expect(pingsAtivos(pings, ch, 'default', agora).map(p => p.id)).toEqual(['e']);
        expect(pingsAtivos(null, ch, 'default', agora)).toEqual([]);
        expect(pingsAtivos(undefined, null, 'default', agora)).toEqual([]);
    });
    it('converte números (strings) e limita z >= 0', () => {
        const r = pingsAtivos({ a: P('a', { x: '3', y: '4', z: '-2' }), b: P('b', { z: '2' }) }, { a: agora, b: agora }, 'default', agora);
        const a = r.find(p => p.id === 'a'); const b = r.find(p => p.id === 'b');
        expect(a).toMatchObject({ x: 3, y: 4, z: 0 });
        expect(b.z).toBe(2);
    });
    it('ordena por chegada', () => {
        const pings = { a: P('a'), b: P('b'), c: P('c') };
        const ch = { a: agora - 100, b: agora - 3000, c: agora - 1000 };
        expect(pingsAtivos(pings, ch, 'default', agora).map(p => p.id)).toEqual(['b', 'c', 'a']);
    });
});

describe('teclaDoPing', () => {
    const k = (extra = {}) => ({ code: 'KeyG', target: document.body, ...extra });
    it('KeyG simples', () => { expect(teclaDoPing(k())).toBe(true); });
    it('outras teclas não', () => {
        expect(teclaDoPing(k({ code: 'KeyH' }))).toBe(false);
        expect(teclaDoPing(k({ code: 'Escape' }))).toBe(false);
    });
    it('com modificadores ou repetindo: não', () => {
        expect(teclaDoPing(k({ ctrlKey: true }))).toBe(false);
        expect(teclaDoPing(k({ altKey: true }))).toBe(false);
        expect(teclaDoPing(k({ metaKey: true }))).toBe(false);
        expect(teclaDoPing(k({ repeat: true }))).toBe(false);
    });
    it('shift não impede', () => { expect(teclaDoPing(k({ shiftKey: true }))).toBe(true); });
    it('em campos de texto: não', () => {
        expect(teclaDoPing(k({ target: document.createElement('input') }))).toBe(false);
        expect(teclaDoPing(k({ target: document.createElement('textarea') }))).toBe(false);
        expect(teclaDoPing(k({ target: document.createElement('select') }))).toBe(false);
        expect(teclaDoPing(k({ target: { tagName: 'DIV', isContentEditable: true } }))).toBe(false);
    });
    it('botão e sem alvo: sim; evento nulo: não', () => {
        expect(teclaDoPing(k({ target: document.createElement('button') }))).toBe(true);
        expect(teclaDoPing({ code: 'KeyG' })).toBe(true);
        expect(teclaDoPing(null)).toBe(false);
        expect(teclaDoPing(undefined)).toBe(false);
    });
});
