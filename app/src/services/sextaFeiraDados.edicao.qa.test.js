import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn(), push: vi.fn(), remove: vi.fn(), runTransaction: vi.fn() }));
vi.mock('firebase/database', () => ({
    ref: vi.fn((db, caminho) => ({ caminho })),
    get: mocks.get, set: mocks.set, push: mocks.push, remove: mocks.remove, runTransaction: mocks.runTransaction,
    query: vi.fn(), orderByKey: vi.fn(), startAt: vi.fn(), limitToLast: vi.fn(),
}));
vi.mock('./firebase-config', () => ({ db: { fake: true } }));

import * as dados from './sextaFeiraDados';

beforeEach(() => { Object.values(mocks).forEach(m => m.mockReset()); mocks.push.mockResolvedValue({}); });

describe('editarNaFichaRemota', () => {
    const lista = () => [{ id: 'a', nome: 'A', dadosQtd: 4, dadosFaces: 8, equipado: true, usosRestantes: 2 }, { id: 'b', nome: 'B' }];
    it('aplica só as chaves, mantém estado, marca editadoEm e usa caminho sanitizado', async () => {
        let resultadoFn;
        mocks.runTransaction.mockImplementation(async (r, fn) => { resultadoFn = fn(lista()); return { committed: true }; });
        const achou = await dados.editarNaFichaRemota('M1', 'Jo.ao#1', 'inventario', 'a', { dadosQtd: 6, equipado: false, id: 'HACK' }, ['dadosQtd', 'equipado', 'id']);
        expect(achou).toBe(true);
        expect(mocks.runTransaction.mock.calls[0][0].caminho).toBe('mesas/M1/personagens/Jo_ao_1/inventario');
        expect(resultadoFn[0]).toMatchObject({ id: 'a', dadosQtd: 6, dadosFaces: 8, equipado: true, usosRestantes: 2, editadoEm: expect.any(Number) });
        expect(resultadoFn[1]).toEqual({ id: 'B'.toLowerCase(), nome: 'B' });
    });
    it('valor ausente apaga a chave', async () => {
        let out; mocks.runTransaction.mockImplementation(async (r, fn) => { out = fn(lista()); return { committed: true }; });
        await dados.editarNaFichaRemota('M1', 'Ana', 'poderes', 'a', {}, ['dadosFaces']);
        expect(out[0].dadosFaces).toBeUndefined();
    });
    it('id comparado como string; lista como objeto RTDB', async () => {
        let out; mocks.runTransaction.mockImplementation(async (r, fn) => { out = fn({ 0: { id: 5, nome: 'X' }, 1: null }); return { committed: true }; });
        expect(await dados.editarNaFichaRemota('M1', 'Ana', 'poderes', '5', { nome: 'Y' }, ['nome'])).toBe(true);
        expect(out).toEqual([{ id: 5, nome: 'Y', editadoEm: expect.any(Number) }]);
    });
    it('item ausente -> false, devolve lista inalterada', async () => {
        let out; mocks.runTransaction.mockImplementation(async (r, fn) => { out = fn(lista()); return { committed: true }; });
        expect(await dados.editarNaFichaRemota('M1', 'Ana', 'poderes', 'zzz', { nome: 'Y' }, ['nome'])).toBe(false);
        expect(out).toEqual(lista());
    });
    it('lista nula -> false', async () => {
        mocks.runTransaction.mockImplementation(async (r, fn) => { fn(null); return { committed: true }; });
        expect(await dados.editarNaFichaRemota('M1', 'Ana', 'poderes', 'a', {}, ['nome'])).toBe(false);
    });
    it('achou mas não committed -> lança', async () => {
        mocks.runTransaction.mockImplementation(async (r, fn) => { fn(lista()); return { committed: false }; });
        await expect(dados.editarNaFichaRemota('M1', 'Ana', 'poderes', 'a', { nome: 'Z' }, ['nome'])).rejects.toThrow(/não confirmou/);
    });
    it('rodada 2 sem item reseta achou', async () => {
        mocks.runTransaction.mockImplementation(async (r, fn) => { fn(lista()); fn([]); return { committed: true }; });
        expect(await dados.editarNaFichaRemota('M1', 'Ana', 'poderes', 'a', { nome: 'Z' }, ['nome'])).toBe(false);
    });
    it.each([
        ['sem mesa', ['', 'Ana', 'poderes', 'a', {}, ['x']]],
        ['sem nome', ['M1', '', 'poderes', 'a', {}, ['x']]],
        ['sem campo', ['M1', 'Ana', '', 'a', {}, ['x']]],
        ['id nulo', ['M1', 'Ana', 'poderes', null, {}, ['x']]],
        ['chaves não array', ['M1', 'Ana', 'poderes', 'a', {}, 'x']],
    ])('dados insuficientes: %s', async (_n, args) => {
        await expect(dados.editarNaFichaRemota(...args)).rejects.toThrow(/insuficientes/);
        expect(mocks.runTransaction).not.toHaveBeenCalled();
    });
    it('propaga erro do Firebase', async () => {
        mocks.runTransaction.mockRejectedValue(new Error('PERMISSION_DENIED'));
        await expect(dados.editarNaFichaRemota('M1', 'Ana', 'poderes', 'a', {}, ['nome'])).rejects.toThrow('PERMISSION_DENIED');
    });
});

describe('enviarPendente com edicao', () => {
    it('carrega edicao no payload e omite sem edicao', async () => {
        const edicao = { id: 'a', campo: 'poderes', nome: 'A', chaves: ['nome'], antes: { nome: 'A' }, depois: { nome: 'B' } };
        await dados.enviarPendente('M1', { tipo: 'poder', alvo: 'Ana', objeto: { nome: 'B' }, avisos: [], solicitante: 'Ana', edicao });
        expect(mocks.push.mock.calls[0][1]).toMatchObject({ edicao, tipo: 'poder' });
        await dados.enviarPendente('M1', { tipo: 'poder', alvo: 'Ana', objeto: { nome: 'B' }, solicitante: 'Ana' });
        expect('edicao' in mocks.push.mock.calls[1][1]).toBe(false);
    });
    it('rejeita sem objeto', async () => {
        await expect(dados.enviarPendente('M1', { tipo: 'poder' })).rejects.toThrow();
    });
});
