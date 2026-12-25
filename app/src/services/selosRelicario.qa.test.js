import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ salvar: vi.fn(), campos: vi.fn(), contrato: vi.fn(() => []) }));
vi.mock('./firebase-sync', () => ({ salvarFichaSilencioso: h.salvar, salvarCamposPersonagem: h.campos }));
vi.mock('../core/custoPorTurno', async (orig) => ({ ...(await orig()), cobrarContrato: h.contrato }));

import useStore from '../stores/useStore';
import { MARCA_FANTASMA } from '../core/ilusoes';
import { definirSeloRelicario } from './selosRelicario';

const minha = () => useStore.getState().minhaFicha;
beforeEach(() => {
    vi.clearAllMocks();
    h.campos.mockResolvedValue(true);
    useStore.setState({ isMestre: true, meuNome: 'Mes.tre', minhaFicha: {}, personagens: { Vilao: {}, A_B: {} } });
});

describe('definirSeloRelicario', () => {
    it.each([
        ['não-mestre', { isMestre: false }, 'Vilao', 'arma'],
        ['selo desconhecido', {}, 'Vilao', 'xyz'],
        ['sem nome', {}, '', 'arma'],
        ['nome nulo', {}, null, 'arma'],
        ['ilusão', {}, `Vilao${MARCA_FANTASMA}`, 'arma'],
        ['personagem inexistente', {}, 'Ninguem', 'arma'],
    ])('false: %s', async (_n, estado, nome, id) => {
        useStore.setState(estado);
        expect(await definirSeloRelicario(nome, id, true)).toBe(false);
        expect(h.campos).not.toHaveBeenCalled();
        expect(h.salvar).not.toHaveBeenCalled();
    });
    it('própria ficha (nome sanitizado): store, contrato e save', async () => {
        expect(await definirSeloRelicario('Mes_tre', 'arma', 1)).toBe(true);
        expect(minha().armaEspiritual.acessoArma).toBe(true);
        expect(h.contrato).toHaveBeenCalledTimes(1);
        expect(h.salvar).toHaveBeenCalledTimes(1);
        expect(h.campos).not.toHaveBeenCalled();
    });
    it('própria ficha: Verdadeira/Fantasma não cobram contrato', async () => {
        await definirSeloRelicario('Mes.tre', 'verdadeira', false);
        await definirSeloRelicario('Mes.tre', 'fantasma', true);
        expect(minha().armaEspiritual).toMatchObject({ acessoVerdadeira: false, acessoFantasma: true });
        expect(h.contrato).not.toHaveBeenCalled();
    });
    it.each([['arma', 'acessoArma'], ['verdadeira', 'acessoVerdadeira'], ['fantasma', 'acessoFantasma']])('outra ficha: %s grava só o campo booleano', async (id, campo) => {
        expect(await definirSeloRelicario('Vilao', id, 'sim')).toBe(true);
        expect(h.campos).toHaveBeenCalledWith('Vilao', { [`armaEspiritual/${campo}`]: true });
        expect(h.salvar).not.toHaveBeenCalled();
        expect(minha()).toEqual({});
    });
    it('servidor recusa ou lança: false', async () => {
        h.campos.mockResolvedValueOnce(false);
        expect(await definirSeloRelicario('Vilao', 'arma', true)).toBe(false);
        h.campos.mockRejectedValueOnce(new Error('x'));
        expect(await definirSeloRelicario('Vilao', 'arma', true)).toBe(false);
    });
});
