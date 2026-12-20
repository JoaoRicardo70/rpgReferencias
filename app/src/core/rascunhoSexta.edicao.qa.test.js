import { describe, it, expect } from 'vitest';
import { criarRascunho, linhasDoRascunho } from './rascunhoSexta';

describe('rascunho de edição', () => {
    const edicao = { nome: 'Golpe', antes: { dadosQtd: 4, dadosFaces: 8 }, depois: { dadosQtd: 6, dadosFaces: 8 } };
    it('criarRascunho adiciona edicao {nome, linhas}', () => {
        const r = criarRascunho({ id: 'x', tipo: 'poder', objeto: { nome: 'Golpe' }, edicao });
        expect(r.edicao.nome).toBe('Golpe');
        expect(r.edicao.linhas).toEqual(['Dados: 4d8 → 6d8']);
    });
    it('sem edicao => null; nome cai no objeto', () => {
        expect(criarRascunho({ id: 'x', tipo: 'poder', objeto: { nome: 'G' } }).edicao).toBeNull();
        expect(criarRascunho({ id: 'x', tipo: 'poder', objeto: { nome: 'G' }, edicao: { antes: {}, depois: {} } }).edicao.nome).toBe('G');
    });
    it('tipo sem campo / sem objeto / sem id => null', () => {
        expect(criarRascunho({ id: 'x', tipo: 'tierlist', objeto: {}, edicao })).toBeNull();
        expect(criarRascunho({ id: null, tipo: 'poder', objeto: {} })).toBeNull();
        expect(criarRascunho({ id: 'x', tipo: 'poder' })).toBeNull();
    });
    it('linhasDoRascunho mostra Editando + diff, sem os campos de criação', () => {
        const l = linhasDoRascunho('poder', { nome: 'Golpe', descricao: 'd' }, { nome: 'Golpe', linhas: ['Dados: 4d8 → 6d8'] });
        expect(l[0]).toEqual({ rotulo: 'Editando', texto: 'Golpe' });
        expect(l[1]).toEqual({ rotulo: '', texto: 'Dados: 4d8 → 6d8' });
        expect(l.find(x => x.rotulo === 'Descrição')).toBeUndefined();
    });
    it('sem nome vira "item"; linhas vazias filtradas; limite de linhas', () => {
        expect(linhasDoRascunho('poder', {}, { nome: '', linhas: [] })).toEqual([{ rotulo: 'Editando', texto: 'item' }]);
        const muitas = Array.from({ length: 50 }, (_, i) => `linha ${i}`);
        expect(linhasDoRascunho('poder', {}, { nome: 'a', linhas: muitas }).length).toBeLessThan(50);
        expect(linhasDoRascunho('poder', {}, { nome: 'a', linhas: ['', '  '] })).toHaveLength(1);
    });
    it('sem edicao usa fluxo normal', () => {
        expect(linhasDoRascunho('poder', { nome: 'Golpe' })[0].rotulo).toBe('Nome');
    });
});
