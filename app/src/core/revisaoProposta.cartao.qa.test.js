import { describe, it, expect } from 'vitest';
import { acharCartaoParaEditar } from './revisaoProposta.js';

const cart = (id, nome, over = {}) => ({ id, tipo: 'poder', alvo: 'Ana', estado: 'nova', versao: 1, objeto: { nome }, ...over });
const busca = (cartoes, referencia, over = {}) => acharCartaoParaEditar(cartoes, { tipo: 'poder', alvo: 'Ana', referencia, ...over });

describe('acharCartaoParaEditar', () => {
    it('acha por nome exato (sem acento/caixa) e devolve { cartao }', () => {
        const r = busca([cart('a', 'Golpe Rápido')], 'golpe rapido');
        expect(r).toEqual({ cartao: expect.objectContaining({ id: 'a' }) });
    });
    it('acha por id', () => {
        expect(busca([cart('a', 'X'), cart('b', 'Y')], 'a').cartao.id).toBe('a');
    });
    it('referencia vazia, nula ou so espacos: null', () => {
        for (const ref of ['', '   ', null, undefined]) expect(busca([cart('a', 'X')], ref)).toBeNull();
    });
    it('sem tipo, sem cartoes ou cartoes invalidos: null (sem lancar)', () => {
        expect(acharCartaoParaEditar([cart('a', 'X')], { alvo: 'Ana', referencia: 'X' })).toBeNull();
        expect(busca([], 'X')).toBeNull();
        expect(busca(undefined, 'X')).toBeNull();
        expect(busca([null, undefined, { nome: 'sem id' }], 'X')).toBeNull();
        expect(acharCartaoParaEditar([cart('a', 'X')])).toBeNull();
    });
    it('tipo diferente nao casa', () => {
        expect(busca([cart('a', 'Chama', { tipo: 'magia' })], 'Chama')).toBeNull();
        expect(busca([cart('a', 'Chama', { tipo: 'magia' })], 'a')).toBeNull();
    });
    it('alvo diferente nao casa (nem por id)', () => {
        expect(busca([cart('a', 'Golpe', { alvo: 'Bruno' })], 'Golpe')).toBeNull();
        expect(busca([cart('a', 'Golpe', { alvo: 'Bruno' })], 'a')).toBeNull();
    });
    it('alvo vazio casa com cartao sem alvo', () => {
        expect(acharCartaoParaEditar([cart('a', 'Golpe', { alvo: undefined })], { tipo: 'poder', referencia: 'Golpe' }).cartao.id).toBe('a');
    });
    it("estado 'enviada' devolve { enviado }", () => {
        const r = busca([cart('a', 'Golpe', { estado: 'enviada' })], 'Golpe');
        expect(r).toEqual({ enviado: expect.objectContaining({ id: 'a' }) });
        expect(r.cartao).toBeUndefined();
    });
    it("'substituida' e 'aplicada' sao ignorados", () => {
        expect(busca([cart('a', 'Golpe', { estado: 'substituida' })], 'Golpe')).toBeNull();
        expect(busca([cart('a', 'Golpe', { estado: 'aplicada' })], 'Golpe')).toBeNull();
        expect(busca([cart('a', 'Golpe', { estado: 'aplicada' })], 'a')).toBeNull();
    });
    it('estado ausente conta como nova', () => {
        expect(busca([cart('a', 'Golpe', { estado: undefined })], 'Golpe').cartao.id).toBe('a');
    });
    it('parcial unico casa; parcial ambiguo nao', () => {
        const cs = [cart('a', 'Golpe de Fogo'), cart('b', 'Escudo de Gelo')];
        expect(busca(cs, 'fogo').cartao.id).toBe('a');
        expect(busca([...cs, cart('c', 'Golpe de Vento')], 'golpe')).toBeNull();
    });
    it('nome exato vence parciais (mesmo havendo outros que contem o termo)', () => {
        const cs = [cart('a', 'Golpe'), cart('b', 'Golpe Duplo')];
        expect(busca(cs, 'Golpe').cartao.id).toBe('a');
    });
    it('mesmo nome em dois cartoes: o mais novo (ultimo da lista) vence', () => {
        const cs = [cart('a', 'Golpe'), cart('b', 'Golpe')];
        expect(busca(cs, 'golpe').cartao.id).toBe('b');
    });
    it('v1 + v2 (substitui): so a v2 conta, por nome, por id da v2 e por id da v1', () => {
        const v1 = cart('v1', 'Golpe');
        const v2 = cart('v2', 'Golpe', { versao: 2, substitui: 'v1', raiz: 'v1' });
        expect(busca([v1, v2], 'Golpe').cartao.id).toBe('v2');
        expect(busca([v1, v2], 'v2').cartao.id).toBe('v2');
        expect(busca([v1, v2], 'v1').cartao.id).toBe('v2'); // v1 excluida; raiz/substitui da v2 aponta para v1
    });
    it('v1 na base + v3 no turno (raiz): v1 e v2 excluidas, so v3', () => {
        const v1 = cart('v1', 'Golpe');
        const v2 = cart('v2', 'Golpe', { versao: 2, substitui: 'v1', raiz: 'v1' });
        const v3 = cart('v3', 'Golpe', { versao: 3, substitui: 'v2', raiz: 'v1' });
        expect(busca([v1, v3], 'Golpe').cartao.id).toBe('v3'); // v2 nem esta na lista (trocada no turno)
        expect(busca([v1, v3], 'Golpe').cartao.versao).toBe(3);
        expect(busca([v1, v2, v3], 'Golpe').cartao.id).toBe('v3');
    });
    it('nome mudado na versao nova: o nome antigo nao acha mais a versao superada', () => {
        const v1 = cart('v1', 'Golpe');
        const v2 = cart('v2', 'Golpe Duplo', { versao: 2, substitui: 'v1', raiz: 'v1' });
        expect(busca([v1, v2], 'Golpe Duplo').cartao.id).toBe('v2');
        expect(busca([v1, v2], 'Golpe').cartao.id).toBe('v2'); // parcial unico
    });
    it('raiz igual ao proprio id nao supera o cartao', () => {
        expect(busca([cart('a', 'Golpe', { raiz: 'a' })], 'Golpe').cartao.id).toBe('a');
    });
    it('cartao enviado superado por versao nova aberta: vale a nova', () => {
        const v1 = cart('v1', 'Golpe', { estado: 'enviada' });
        const v2 = cart('v2', 'Golpe', { versao: 2, substitui: 'v1', raiz: 'v1' });
        expect(busca([v1, v2], 'Golpe').cartao.id).toBe('v2');
    });
    it('objeto sem nome nao quebra e nao casa por nome', () => {
        expect(busca([{ id: 'a', tipo: 'poder', alvo: 'Ana', estado: 'nova' }], 'x')).toBeNull();
    });
});
