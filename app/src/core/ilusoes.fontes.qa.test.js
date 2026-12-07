import { describe, it, expect, vi } from 'vitest';
import {
    normalizarGenjutsu, listarGenjutsus, criarIlusao, ilusaoMantida, avisosDoAlvo, ilusoesQueEnganam, normalizarMapaIlusoes,
    ORIGEM_PODER, ORIGEM_FORMA, ORIGEM_TECNICA
} from './ilusoes';

const G = { rank: 4, sentidos: ['visao'] };
const ficha = () => ({
    poderes: [
        { id: 1, nome: 'Véu', ativa: true, maestria: 30, genjutsu: G },
        { id: 2, nome: 'Máscara', ativa: false, maestria: 70, formaAtivaId: 22, formas: [
            { id: 21, nome: 'Névoa', genjutsu: { rank: 6, sentidos: ['audicao'] } },
            { id: 22, nome: 'Eco', genjutsu: G },
            { id: 23, nome: 'Comum' },
        ] },
        { id: 3, nome: 'Soco' },
    ],
    ataquesElementais: [
        { id: 31, nome: 'Miragem', genjutsu: { rank: 7, sentidos: ['tato'], maestria: 55 } },
        { id: 32, nome: 'Bruma', genjutsu: G },
        { id: 33, nome: 'Chama' },
    ],
});
const alvos = [{ nome: 'Borin', ciente: false }];
const criar = (poder) => criarIlusao({ usuario: 'Aria', poder, alvos, agora: 1 });
const porChave = (f, c) => listarGenjutsus(f).find(g => g.chave === c);

describe('normalizarGenjutsu - maestria', () => {
    it.each([[undefined], [null], [''], ['  ']])('maestria %j não cria o campo', (m) => {
        expect('maestria' in normalizarGenjutsu({ rank: 1, maestria: m })).toBe(false);
    });
    it.each([[0, 0], ['0', 0], ['45', 45], [100, 100], [150, 100], [-5, 0], ['abc', 0]])('maestria %j vira %j', (m, e) => {
        expect(normalizarGenjutsu({ rank: 1, maestria: m }).maestria).toBe(e);
    });
});

describe('listarGenjutsus', () => {
    it.each([[null], [undefined], [{}], [{ poderes: null, ataquesElementais: null }], [{ poderes: [null], ataquesElementais: [null] }]])('ficha %j devolve lista vazia', (f) => {
        expect(listarGenjutsus(f)).toEqual([]);
    });
    it('lista as três fontes com chaves únicas, nome, maestria e estado', () => {
        const l = listarGenjutsus(ficha());
        expect(l.map(g => [g.chave, g.origem, g.nome, g.maestria, g.ligado])).toEqual([
            ['1', ORIGEM_PODER, 'Véu', 30, true],
            ['f:2:21', ORIGEM_FORMA, 'Máscara › Névoa', 70, false],
            ['f:2:22', ORIGEM_FORMA, 'Máscara › Eco', 70, true],
            ['t:31', ORIGEM_TECNICA, 'Miragem', 55, true],
            ['t:32', ORIGEM_TECNICA, 'Bruma', 0, true],
        ]);
    });
    it('Forma sem id é ignorada; Poder e Forma marcados aparecem ambos', () => {
        const l = listarGenjutsus({ poderes: [{ id: 1, nome: 'A', genjutsu: G, formas: [{ nome: 'sem id', genjutsu: G }, { id: 9, genjutsu: G }] }] });
        expect(l.map(g => g.chave)).toEqual(['1', 'f:1:9']);
    });
    it('Forma ligada vale com id texto x número', () => {
        const f = { poderes: [{ id: 1, formaAtivaId: '9', formas: [{ id: 9, genjutsu: G }] }] };
        expect(listarGenjutsus(f)[0].ligado).toBe(true);
    });
    it('não altera a ficha', () => {
        const f = ficha(); const antes = JSON.stringify(f);
        listarGenjutsus(f);
        expect(JSON.stringify(f)).toBe(antes);
    });
});

describe('criarIlusao por fonte', () => {
    it('Poder: formato antigo, sem origem/formaId', () => {
        const il = criar(porChave(ficha(), '1'));
        expect(il).toMatchObject({ poderId: '1', poderNome: 'Véu', maestria: 30, rank: 4 });
        expect('origem' in il).toBe(false);
        expect('formaId' in il).toBe(false);
    });
    it('Forma: guarda origem, id do Poder e formaId', () => {
        const il = criar(porChave(ficha(), 'f:2:21'));
        expect(il).toMatchObject({ origem: 'forma', poderId: '2', formaId: '21', poderNome: 'Máscara › Névoa', rank: 6, maestria: 70, sentidos: ['audicao'] });
    });
    it('Técnica: maestria do genjutsu e sem formaId', () => {
        const il = criar(porChave(ficha(), 't:31'));
        expect(il).toMatchObject({ origem: 'tecnica', poderId: '31', rank: 7, maestria: 55 });
        expect('formaId' in il).toBe(false);
        expect(Object.values(il).includes(undefined)).toBe(false);
    });
    it('maestria 0 no genjutsu não cai para a do item', () => {
        expect(criar({ id: 1, maestria: 90, genjutsu: { rank: 1, maestria: 0 } }).maestria).toBe(0);
    });
    it('sem genjutsu devolve null', () => {
        expect(criar({ id: 1 })).toBe(null);
        expect(criar(null)).toBe(null);
    });
});

describe('ilusaoMantida', () => {
    const poder = (extra) => ({ poderes: [{ id: 2, ...extra }] });
    it('registro antigo (sem origem) depende só de ativa, mesmo com Forma ligada', () => {
        const il = { poderId: '2' };
        expect(ilusaoMantida(il, poder({ ativa: true }))).toBe(true);
        expect(ilusaoMantida(il, poder({ ativa: false, formaAtivaId: 21 }))).toBe(false);
        expect(ilusaoMantida(il, {})).toBe(false);
        expect(ilusaoMantida(il, null)).toBe(false);
    });
    it('Forma: depende da forma ligada, independente de ativa', () => {
        const il = criar(porChave(ficha(), 'f:2:21'));
        expect(ilusaoMantida(il, poder({ ativa: false, formaAtivaId: 21 }))).toBe(true);
        expect(ilusaoMantida(il, poder({ ativa: true, formaAtivaId: 22 }))).toBe(false);
        expect(ilusaoMantida(il, poder({ ativa: true, formaAtivaId: null }))).toBe(false);
        expect(ilusaoMantida(il, poder({ ativa: true }))).toBe(false);
        expect(ilusaoMantida(il, { poderes: [] })).toBe(false);
    });
    it('Forma sem formaId nunca é mantida', () => {
        expect(ilusaoMantida({ origem: 'forma', poderId: '2', formaId: '' }, poder({ formaAtivaId: '' }))).toBe(false);
    });
    it('Técnica: mantida enquanto houver a ficha do usuário', () => {
        const il = criar(porChave(ficha(), 't:31'));
        expect(ilusaoMantida(il, {})).toBe(true);
        expect(ilusaoMantida(il, null)).toBe(false);
    });
    it('quem enxerga a ilusão segue a mesma regra', () => {
        const il = criar(porChave(ficha(), 'f:2:22'));
        const mapa = { [il.id]: il };
        expect(ilusoesQueEnganam(mapa, 'Borin', { Aria: ficha() })).toHaveLength(1);
        expect(ilusoesQueEnganam(mapa, 'Borin', { Aria: poder({ ativa: true }) })).toHaveLength(0);
        const det = { x: { ...il, id: 'x', alvos: [{ nome: 'Borin', estado: 'detectada' }] } };
        expect(avisosDoAlvo(det, 'Borin', { Aria: ficha() })).toEqual([{ id: 'x' }]);
        expect(avisosDoAlvo(det, 'Borin', { Aria: poder({}) })).toEqual([]);
    });
    it('normalizarMapaIlusoes preserva origem e formaId (alvos gravados como mapa)', () => {
        const il = criar(porChave(ficha(), 'f:2:22'));
        const lido = normalizarMapaIlusoes({ [il.id]: { ...il, alvos: { Borin: il.alvos[0] } } })[il.id];
        expect(lido).toMatchObject({ origem: 'forma', formaId: '22' });
    });
});
