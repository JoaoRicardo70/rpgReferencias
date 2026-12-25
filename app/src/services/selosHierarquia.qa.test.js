import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ salvar: vi.fn(), campos: vi.fn() }));
vi.mock('./firebase-sync', () => ({ salvarFichaSilencioso: h.salvar, salvarCamposPersonagem: h.campos }));

import useStore from '../stores/useStore';
import { MARCA_FANTASMA } from '../core/ilusoes';
import { definirSeloHierarquia, definirGrauSingularidade, definirAcessoSingularidade } from './selosHierarquia';

const minha = () => useStore.getState().minhaFicha;
function preparar(ficha = {}, extra = {}) {
    useStore.setState({
        isMestre: true, meuNome: 'Natsu', personagens: { Goku: { hierarquia: { singularidade: '0' } }, Vegeta: {} },
        minhaFicha: { poderes: [], ...ficha }, ...extra,
    });
}
beforeEach(() => { vi.clearAllMocks(); h.campos.mockResolvedValue(true); preparar(); });
afterEach(() => useStore.setState({ isMestre: false, personagens: {} }));

describe('selosHierarquia: recusas', () => {
    it.each([
        ['não Mestre', { isMestre: false }, ['Goku', 'poder', true]],
        ['não Mestre na própria ficha', { isMestre: false }, ['Natsu', 'poder', true]],
        ['selo desconhecido', {}, ['Goku', 'xyz', true]],
        ['sem nome', {}, ['', 'poder', true]],
        ['nome fantasma', {}, [`Goku${MARCA_FANTASMA}`, 'poder', true]],
        ['personagem inexistente', {}, ['Sumido', 'poder', true]],
    ])('%s: false e nada gravado', async (_n, extra, args) => {
        preparar({}, extra);
        const antes = minha();
        expect(await definirSeloHierarquia(...args)).toBe(false);
        expect(minha()).toBe(antes);
        expect(h.salvar).not.toHaveBeenCalled();
        expect(h.campos).not.toHaveBeenCalled();
    });
    it('acesso e Grau também recusam sem Mestre / inexistente', async () => {
        preparar({}, { isMestre: false });
        expect(await definirAcessoSingularidade('Goku', 50)).toBe(false);
        expect(await definirGrauSingularidade('Goku', '0')).toBe(false);
        preparar();
        expect(await definirAcessoSingularidade('Sumido', 50)).toBe(false);
        expect(h.campos).not.toHaveBeenCalled();
    });
    it('falha do Firebase vira false', async () => {
        h.campos.mockRejectedValueOnce(new Error('rede'));
        expect(await definirSeloHierarquia('Vegeta', 'poder', true)).toBe(false);
    });
});

describe('selosHierarquia: própria ficha', () => {
    it.each(['poder', 'infinity', 'ocular'])('%s muda no store e salva com debounce', async (id) => {
        expect(await definirSeloHierarquia('Natsu', id, true)).toBe(true);
        expect(minha().hierarquia[id]).toBe(true);
        expect(await definirSeloHierarquia('Natsu', id, false)).toBe(true);
        expect(minha().hierarquia[id]).toBe(false);
        expect(h.salvar).toHaveBeenCalledTimes(2);
        expect(h.campos).not.toHaveBeenCalled();
    });
    it('cria hierarquia quando falta ou não é objeto', async () => {
        preparar({ hierarquia: 'lixo' });
        await definirSeloHierarquia('Natsu', 'poder', true);
        expect(minha().hierarquia).toEqual({ poder: true });
    });
    it('reconhece a própria ficha pelo nome sanitizado', async () => {
        preparar({}, { meuNome: 'Na.tsu' });
        expect(await definirSeloHierarquia('Na_tsu', 'infinity', true)).toBe(true);
        expect(minha().hierarquia.infinity).toBe(true);
        expect(h.campos).not.toHaveBeenCalled();
    });
    it('selar Singularidade guarda o Grau e religar volta no mesmo Grau', async () => {
        preparar({ hierarquia: { singularidade: '0', singularidadeAcesso: 10 } });
        expect(await definirSeloHierarquia('Natsu', 'singularidade', false)).toBe(true);
        expect(minha().hierarquia).toMatchObject({ singularidade: '', singularidadeGrauAnterior: '0', singularidadeAcesso: 10 });
        expect(await definirSeloHierarquia('Natsu', 'singularidade', true)).toBe(true);
        expect(minha().hierarquia.singularidade).toBe('0');
    });
    it('religar sem Grau anterior usa o Grau 3; Grau explícito vence', async () => {
        expect(await definirSeloHierarquia('Natsu', 'singularidade', true)).toBe(true);
        expect(minha().hierarquia.singularidade).toBe('3');
        await definirSeloHierarquia('Natsu', 'singularidade', true, '1');
        expect(minha().hierarquia.singularidade).toBe('1');
    });
    it('selar já selada não grava Grau anterior', async () => {
        preparar({ hierarquia: { singularidade: '' } });
        await definirSeloHierarquia('Natsu', 'singularidade', false);
        expect(minha().hierarquia.singularidadeGrauAnterior).toBeUndefined();
        expect(minha().hierarquia.singularidade).toBe('');
    });
    it('acesso normalizado e Grau', async () => {
        expect(await definirAcessoSingularidade('Natsu', 57)).toBe(true);
        expect(minha().hierarquia.singularidadeAcesso).toBe(55);
        await definirAcessoSingularidade('Natsu', 999);
        expect(minha().hierarquia.singularidadeAcesso).toBe(100);
        await definirAcessoSingularidade('Natsu', 'x');
        expect(minha().hierarquia.singularidadeAcesso).toBe(0);
        await definirGrauSingularidade('Natsu', '0');
        expect(minha().hierarquia.singularidade).toBe('0');
        await definirGrauSingularidade('Natsu', '8');
        expect(minha().hierarquia.singularidade).toBe('3');
    });
});

describe('selosHierarquia: outra ficha', () => {
    it('grava só hierarquia/<campo>', async () => {
        const antes = minha();
        expect(await definirSeloHierarquia('Vegeta', 'infinity', true)).toBe(true);
        expect(h.campos).toHaveBeenCalledWith('Vegeta', { 'hierarquia/infinity': true });
        expect(minha()).toBe(antes);
        expect(h.salvar).not.toHaveBeenCalled();
    });
    it('selar a Singularidade de outro grava o Grau anterior e depois o selo', async () => {
        expect(await definirSeloHierarquia('Goku', 'singularidade', false)).toBe(true);
        expect(h.campos.mock.calls).toEqual([
            ['Goku', { 'hierarquia/singularidadeGrauAnterior': '0' }],
            ['Goku', { 'hierarquia/singularidade': '' }],
        ]);
    });
    it('se gravar o Grau anterior falha, não sela', async () => {
        h.campos.mockResolvedValueOnce(false);
        expect(await definirSeloHierarquia('Goku', 'singularidade', false)).toBe(false);
        expect(h.campos).toHaveBeenCalledTimes(1);
    });
    it('religar outro usa o Grau anterior da ficha dele', async () => {
        preparar({}, { personagens: { Goku: { hierarquia: { singularidade: '', singularidadeGrauAnterior: '0' } } } });
        await definirSeloHierarquia('Goku', 'singularidade', true);
        expect(h.campos).toHaveBeenCalledWith('Goku', { 'hierarquia/singularidade': '0' });
    });
    it('acesso de outro, normalizado', async () => {
        expect(await definirAcessoSingularidade('Goku', '23')).toBe(true);
        expect(h.campos).toHaveBeenCalledWith('Goku', { 'hierarquia/singularidadeAcesso': 20 });
    });
    it('devolve o resultado do Firebase', async () => {
        h.campos.mockResolvedValueOnce(false);
        expect(await definirSeloHierarquia('Vegeta', 'poder', true)).toBe(false);
    });
});
