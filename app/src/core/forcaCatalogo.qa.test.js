import { describe, it, expect } from 'vitest';
import {
    CATALOGO_FORCA, LADOS_FORCA, FAMILIAS_FORCA, CATEGORIAS_FORCA, CUSTO_PADRAO_FAMILIA,
    tecnicaDaForca, familiaDaForca, ladoDaForca, categoriaDaForca,
} from './forcaCatalogo';

const LUZ = ['solar', 'arco', 'vacuo', 'estase', 'filamento'];
const TREVAS = ['macula', 'umbra', 'fratura', 'estigma', 'corrosao'];
const porNome = (nome) => CATALOGO_FORCA.filter(t => t.nome === nome);

describe('QA catálogo da Força', () => {
    it('ids únicos e seguros como chave do Firebase', () => {
        const ids = CATALOGO_FORCA.map(t => t.id);
        expect(ids.length).toBeGreaterThan(100);
        expect(new Set(ids).size).toBe(ids.length);
        ids.forEach(id => expect(id).toMatch(/^[a-z0-9-]+$/));
    });
    it('todo item tem lado, categoria, nome, descrição e custo válidos', () => {
        const lados = LADOS_FORCA.map(l => l.id);
        const cats = CATEGORIAS_FORCA.map(c => c.id);
        CATALOGO_FORCA.forEach(t => {
            expect(lados).toContain(t.lado);
            expect(cats).toContain(t.categoria);
            expect(t.nome.trim()).not.toBe('');
            expect(t.descricao.trim().length).toBeGreaterThan(5);
            if (t.custo) {
                expect(t.custo.min).toBeGreaterThan(0);
                expect(t.custo.max).toBeGreaterThanOrEqual(t.custo.min);
                expect(t.custo.max).toBeLessThanOrEqual(100);
            }
        });
    });
    it('famílias de Luz são "luz" e de Trevas são "sombrio", todas com técnicas', () => {
        expect(FAMILIAS_FORCA.map(f => f.id).sort()).toEqual([...LUZ, ...TREVAS].sort());
        LUZ.concat(TREVAS).forEach(id => {
            const lado = LUZ.includes(id) ? 'luz' : 'sombrio';
            expect(familiaDaForca(id).lado).toBe(lado);
            const itens = CATALOGO_FORCA.filter(t => t.familia === id);
            expect(itens.length).toBeGreaterThan(0);
            itens.forEach(t => expect(t.lado).toBe(lado));
        });
    });
    it('custos padrão das Famílias: 10 / 10 / 15 / 60', () => {
        expect(CUSTO_PADRAO_FAMILIA).toEqual({ granada: 10, corpo: 10, defensiva: 15, ultimate: 60 });
        CATALOGO_FORCA.filter(t => t.familia).forEach(t => {
            const c = CUSTO_PADRAO_FAMILIA[t.categoria];
            expect(t.custo).toEqual({ min: c, max: c });
        });
    });
    it('técnicas dos Lados com faixa e sem número', () => {
        expect(porNome('Limpar a Mente')[0].custo).toEqual({ min: 10, max: 50 });
        expect(porNome('Iluminação da Força')[0].custo).toBeNull();
        const neutras = CATALOGO_FORCA.filter(t => t.lado === 'neutro');
        expect(neutras.length).toBeGreaterThan(0);
        neutras.forEach(t => { expect(t.custo).toBeNull(); expect(t.familia).toBeNull(); });
    });
    it('"Bomba de Pensamento" no Sombrio e no Estigma com ids diferentes', () => {
        const b = porNome('Bomba de Pensamento');
        expect(b.map(t => t.familia).sort()).toEqual(['estigma', null].sort());
        expect(new Set(b.map(t => t.id)).size).toBe(2);
        b.forEach(t => expect(tecnicaDaForca(t.id)).toBe(t));
    });
    it('consultas com ids inválidos devolvem null e o catálogo é imutável', () => {
        ['toString', '__proto__', 'constructor', '', undefined, null, 'xyz'].forEach(id => expect(tecnicaDaForca(id)).toBeNull());
        expect(familiaDaForca('xyz')).toBeNull();
        expect(ladoDaForca('xyz')).toBeNull();
        expect(categoriaDaForca('xyz')).toBeNull();
        expect(Object.isFrozen(CATALOGO_FORCA)).toBe(true);
        expect(Object.isFrozen(CATALOGO_FORCA[0])).toBe(true);
    });
});
