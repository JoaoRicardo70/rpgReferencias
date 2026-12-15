import { describe, it, expect } from 'vitest';
import { listarGenjutsus, ORIGEM_PODER, ORIGEM_LIVRE } from './ilusoes';
import { itemDaHabilidade } from './migrarHabilidadesDoPoder';

const mae = (extra = {}) => ({ id: 7, nome: 'Olho Rubro', maestria: 40, ativa: true, ...extra });
const direto = (extra = {}) => ({ id: 'd1', nome: 'Limbo', uso: 'direto', ativa: false, genjutsu: { rank: 3, sentidos: ['visao'] }, ...extra });
const reqMae = (ref = { tipo: 'poder', id: 7, nome: 'Olho Rubro' }) => [{ tipo: 'ligado', ref }];

describe('listarGenjutsus: itens de uso direto', () => {
    it('com requisito de Poder ligado: entra como filha do Poder, ligada junto com ele', () => {
        const r = listarGenjutsus({ poderes: [mae(), direto({ requisitos: reqMae() })] });
        expect(r).toHaveLength(1);
        expect(r[0]).toMatchObject({ chave: 'd:d1', origem: ORIGEM_PODER, id: 7, nome: 'Olho Rubro › Limbo', maestria: 40, ligado: true });
        expect(r[0].genjutsu).toEqual({ rank: 3, sentidos: ['visao'] });
    });
    it('Poder desligado: o genjutsu aparece como nao ligado (mesmo o item tendo ativa=false o tempo todo)', () => {
        const r = listarGenjutsus({ poderes: [mae({ ativa: false }), direto({ requisitos: reqMae() })] });
        expect(r[0].ligado).toBe(false);
    });
    it('acha o Poder por nome sem diferenciar caixa/espacos quando o id mudou', () => {
        const r = listarGenjutsus({ poderes: [mae({ id: 99 }), direto({ requisitos: reqMae({ tipo: 'poder', id: 7, nome: '  olho RUBRO ' }) })] });
        expect(r[0]).toMatchObject({ id: 99, nome: 'Olho Rubro › Limbo' });
    });
    it('Poder exigido que nao existe mais: cai em livre', () => {
        const r = listarGenjutsus({ poderes: [direto({ requisitos: reqMae() })] });
        expect(r).toHaveLength(1);
        expect(r[0]).toMatchObject({ chave: 'd:d1', origem: ORIGEM_LIVRE, id: 'd1', nome: 'Limbo', ligado: true });
    });
    it('sem requisito (semPoderLigado): livre, sempre ligado, maestria do proprio item', () => {
        const r = listarGenjutsus({ poderes: [mae(), direto({ maestria: 12 })] });
        expect(r).toHaveLength(1);
        expect(r[0]).toMatchObject({ origem: ORIGEM_LIVRE, id: 'd1', ligado: true, maestria: 12 });
    });
    it('requisitos que nao sao do tipo "ligado" de Poder sao ignorados', () => {
        const r = listarGenjutsus({ poderes: [mae(), direto({ requisitos: [{ tipo: 'desarmado' }, { tipo: 'ligado', ref: { tipo: 'tecnica', id: 1 } }] })] });
        expect(r[0].origem).toBe(ORIGEM_LIVRE);
    });
    it('requisitos no formato de objeto (Firebase) tambem valem', () => {
        const r = listarGenjutsus({ poderes: [mae(), direto({ requisitos: { 0: reqMae()[0] } })] });
        expect(r[0]).toMatchObject({ origem: ORIGEM_PODER, id: 7 });
    });
    it('requisitos com entradas nulas nao quebram', () => {
        const r = listarGenjutsus({ poderes: [mae(), direto({ requisitos: [null, undefined, reqMae()[0]] })] });
        expect(r[0].origem).toBe(ORIGEM_PODER);
    });
    it('item de uso direto sem genjutsu nao entra', () => {
        expect(listarGenjutsus({ poderes: [mae(), direto({ genjutsu: undefined, requisitos: reqMae() })] })).toEqual([]);
    });
    it('item comum (nao direto) com genjutsu continua usando o proprio estado ligado', () => {
        const r = listarGenjutsus({ poderes: [{ id: 'x', nome: 'Veu', ativa: true, genjutsu: { rank: 1 } }, { id: 'y', nome: 'Veu2', ativa: false, genjutsu: { rank: 1 } }] });
        expect(r.map(e => [e.chave, e.ligado])).toEqual([['x', true], ['y', false]]);
        expect(r.every(e => e.origem === ORIGEM_PODER)).toBe(true);
    });
    it('o proprio Poder mae com genjutsu e seu item direto entram os dois, sem colidir', () => {
        const m = mae({ genjutsu: { rank: 2 } });
        const r = listarGenjutsus({ poderes: [m, direto({ requisitos: reqMae() })] });
        expect(r.map(e => e.chave).sort()).toEqual(['7', 'd:d1']);
    });
    it('habilidade antiga dentro do Poder ainda e listada (migracao ainda nao rodou)', () => {
        const r = listarGenjutsus({ poderes: [mae({ habilidades: [{ id: 'h1', nome: 'Antiga', genjutsu: { rank: 2 } }] })] });
        expect(r.map(e => e.chave)).toEqual(['h:7:h1']);
    });
    it('item vindo da migracao (itemDaHabilidade) com genjutsu e listado igual ao legado', () => {
        const m = mae();
        const hab = { id: 'h1', nome: 'Antiga', tipo: 'acao', genjutsu: { rank: 2, sentidos: ['visao'] } };
        const legado = listarGenjutsus({ poderes: [{ ...m, habilidades: [hab] }] })[0];
        const novo = listarGenjutsus({ poderes: [m, itemDaHabilidade(hab, m)] })[0];
        expect(novo).toMatchObject({ nome: legado.nome, ligado: legado.ligado, origem: legado.origem, id: legado.id, maestria: legado.maestria });
        const livre = listarGenjutsus({ poderes: [m, itemDaHabilidade({ ...hab, semPoderLigado: true }, m)] })[0];
        expect(livre).toMatchObject({ origem: ORIGEM_LIVRE, ligado: true });
    });
    it('ficha vazia ou nula', () => {
        expect(listarGenjutsus(null)).toEqual([]);
        expect(listarGenjutsus({})).toEqual([]);
        expect(listarGenjutsus({ poderes: [null] })).toEqual([]);
    });
});
