import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ salvar: vi.fn(), campos: vi.fn() }));
vi.mock('./firebase-sync', () => ({ salvarFichaSilencioso: h.salvar, salvarCamposPersonagem: h.campos }));

import useStore from '../stores/useStore';
import { MARCA_FANTASMA } from '../core/ilusoes';
import { definirSeloRelicario } from './selosRelicario';

const minha = () => useStore.getState().minhaFicha;
function preparar(ficha = {}, extra = {}) {
    useStore.setState({
        isMestre: true, meuNome: 'Heroi', personagens: { Kaito: { armaEspiritual: { nome: 'K' } } },
        minhaFicha: { inventario: [], poderes: [], ...ficha }, ...extra,
    });
}
beforeEach(() => { vi.clearAllMocks(); h.campos.mockResolvedValue(true); preparar(); });
afterEach(() => useStore.setState({ isMestre: false, personagens: {} }));

describe('definirSeloRelicario: recusas', () => {
    it.each([
        ['não Mestre', { isMestre: false }, ['Kaito', 'arma', true]],
        ['selo desconhecido', {}, ['Kaito', 'xyz', true]],
        ['sem nome', {}, ['', 'arma', true]],
        ['ilusão', {}, [`Kaito${MARCA_FANTASMA}`, 'arma', true]],
        ['personagem inexistente', {}, ['Sumido', 'arma', true]],
    ])('%s: false e nada gravado', async (_n, extra, args) => {
        preparar({}, extra);
        const antes = minha();
        expect(await definirSeloRelicario(...args)).toBe(false);
        expect(minha()).toBe(antes);
        expect(h.salvar).not.toHaveBeenCalled();
        expect(h.campos).not.toHaveBeenCalled();
    });
});

describe('definirSeloRelicario: própria ficha', () => {
    it.each([
        ['arma', 'armaEspiritual', 'acessoArma'], ['armaVerdadeira', 'armaEspiritual', 'acessoVerdadeira'],
        ['fantasma', 'fantasmaNobre', 'acesso'], ['fantasmaVerdadeira', 'fantasmaNobre', 'acessoVerdadeira'],
        ['fantasmaApice', 'fantasmaNobre', 'acessoFantasma'],
    ])('%s grava %s.%s como booleano e salva com debounce', async (id, rel, campo) => {
        expect(await definirSeloRelicario('Heroi', id, 1)).toBe(true);
        expect(minha()[rel][campo]).toBe(true);
        expect(await definirSeloRelicario('Heroi', id, 0)).toBe(true);
        expect(minha()[rel][campo]).toBe(false);
        expect(h.salvar).toHaveBeenCalledTimes(2);
        expect(h.campos).not.toHaveBeenCalled();
    });
    const comContrato = {
        armaEspiritual: { acessoArma: false, contrato: true, nome: 'A' }, fantasmaNobre: { contrato: true, equipada: true, nome: 'F' },
        inventario: [{ id: 1, tipo: 'arma', nome: 'Faca', equipado: true }],
    };
    it.each(['arma', 'fantasma'])('liberar %s cobra o contrato', async (id) => {
        preparar(structuredClone(comContrato));
        await definirSeloRelicario('Heroi', id, true);
        expect(minha().inventario[0].equipado).toBe(false);
    });
    it('selo dependente não cobra o contrato', async () => {
        preparar({ ...structuredClone(comContrato), armaEspiritual: { acessoArma: true, contrato: true } });
        await definirSeloRelicario('Heroi', 'armaVerdadeira', true);
        expect(minha().inventario[0].equipado).toBe(true);
    });
});

describe('definirSeloRelicario: outra ficha', () => {
    it('grava só o caminho do selo, sem tocar a própria ficha', async () => {
        const antes = minha();
        expect(await definirSeloRelicario('Kaito', 'fantasmaApice', 'sim')).toBe(true);
        expect(h.campos).toHaveBeenCalledWith('Kaito', { 'fantasmaNobre/acessoFantasma': true });
        expect(minha()).toBe(antes);
        expect(h.salvar).not.toHaveBeenCalled();
    });
    it('servidor recusa ou lança: false', async () => {
        h.campos.mockResolvedValueOnce(false);
        expect(await definirSeloRelicario('Kaito', 'arma', false)).toBe(false);
        h.campos.mockRejectedValueOnce(new Error('rede'));
        expect(await definirSeloRelicario('Kaito', 'arma', false)).toBe(false);
    });
});
