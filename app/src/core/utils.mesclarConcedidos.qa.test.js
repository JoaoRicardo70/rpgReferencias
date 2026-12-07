import { describe, it, expect } from 'vitest';
import { mesclarComRemoto, calcularDiffFirebase } from './utils';

const a = { id: 1, nome: 'A' };
const dado = { id: 2, nome: 'Dado', concedidoEm: 100 };
const comum = { id: 3, nome: 'Comum' };

describe('mesclarComRemoto: diferença só de formato não é edição', () => {
    it('ordem das chaves diferente: adota o remoto', () => {
        const r = mesclarComRemoto({ p: [{ id: 1, nome: 'A' }] }, { p: [{ nome: 'A', id: 1 }] }, { p: [a, comum] });
        expect(r.p).toEqual([a, comum]);
    });
    it('null, [] e {} removidos pelo servidor: adota o remoto', () => {
        const local = { p: [{ id: 1, nome: 'A', efeitos: [], extra: {}, x: null, y: undefined }] };
        expect(mesclarComRemoto({ p: [a] }, local, { p: [a, comum] }).p).toEqual([a, comum]);
    });
    it('lista [] local sem lista no servidor recebe a lista nova', () => {
        expect(mesclarComRemoto({}, { p: [] }, { p: [comum] }).p).toEqual([comum]);
    });
    it('0, false e "" continuam sendo edição', () => {
        [0, false, ''].forEach((v) => {
            expect(mesclarComRemoto({}, { x: v }, { x: 'remoto' }).x).toBe(v);
        });
    });
});

describe('mesclarComRemoto: [] local não some se o remoto não mudou', () => {
    it('mantém [] e {} locais ausentes no servidor', () => {
        const r = mesclarComRemoto({ v: 1 }, { v: 1, p: [], o: {}, f: { lista: [] } }, { v: 2 });
        expect(r).toEqual({ v: 2, p: [], o: {}, f: { lista: [] } });
    });
    it('mantém a forma local de itens quando o remoto equivale à base', () => {
        const local = { p: [{ ...a, efeitos: [] }] };
        expect(mesclarComRemoto({ p: [a] }, local, { p: [a] }).p).toEqual(local.p);
    });
    it('remoção remota genuína é propagada', () => {
        expect(mesclarComRemoto({ p: [a] }, { p: [a] }, {})).toEqual({});
    });
});

describe('mesclarComRemoto: itens concedidos', () => {
    it('edição pendente + item concedido: mantém os dois', () => {
        const editado = { ...a, nome: 'A editado' };
        const r = mesclarComRemoto({ p: [a] }, { p: [editado] }, { p: [a, dado] });
        expect(r.p).toEqual([editado, dado]);
        expect(calcularDiffFirebase({ p: [a, dado] }, r).p).toEqual([editado, dado]);
    });
    it('lista nova local + primeira lista remota com concedido', () => {
        expect(mesclarComRemoto({}, { p: [comum] }, { p: [dado] }).p).toEqual([comum, dado]);
    });
    it('dono apagou todos e chega um concedido: só o concedido', () => {
        expect(mesclarComRemoto({ p: [a] }, { p: [] }, { p: [a, dado] }).p).toEqual([dado]);
    });
    it('vale para ataquesElementais', () => {
        expect(mesclarComRemoto({ ataquesElementais: [] }, { ataquesElementais: [comum] }, { ataquesElementais: [dado] }).ataquesElementais).toEqual([comum, dado]);
    });
    it('item concedido que o dono removeu não volta', () => {
        expect(mesclarComRemoto({ p: [a, dado] }, { p: [a] }, { p: [a, dado] }).p).toEqual([a]);
        expect(mesclarComRemoto({ p: [dado] }, { p: [] }, { p: [dado] }).p).toEqual([]);
    });
    it('não duplica quando local já tem (id string x número)', () => {
        const local = { p: [{ ...dado, id: '2', nome: 'editado' }] };
        expect(mesclarComRemoto({ p: [] }, local, { p: [dado] }).p).toEqual(local.p);
    });
    it('item remoto sem concedidoEm não é anexado sobre edição pendente', () => {
        expect(mesclarComRemoto({ p: [a] }, { p: [{ ...a, nome: 'z' }] }, { p: [a, comum] }).p).toHaveLength(1);
    });
    it('não lança com buracos null nas listas', () => {
        expect(mesclarComRemoto({ p: [null, a] }, { p: [null, comum] }, { p: [null, dado] }).p).toEqual([null, comum, dado]);
    });
});
