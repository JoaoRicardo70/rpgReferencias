import { describe, it, expect } from 'vitest';
import { prepararItemImportado, montarPoderFinal, montarPromptImportacao } from './importadorIA';

const base = (extra = {}) => ({ nome: 'Golpe', categoria: 'habilidade', descricao: 'x', ...extra });

describe('prepararItemImportado: origem, requisitos e uso', () => {
    it('mantem uso infusao, nasceDe e requisitos sem ids; tipoAcao bonus', () => {
        const { objeto } = prepararItemImportado(base({
            uso: 'infusao',
            nasceDe: { tipo: 'poder', nome: 'Olho' },
            requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', nome: 'Olho' } }, { tipo: 'armaTipo', valores: ['espada'] }],
        }));
        expect(objeto.uso).toBe('infusao');
        expect(objeto.tipoAcao).toBe('bonus');
        expect(objeto.nasceDe).toEqual({ tipo: 'poder', nome: 'Olho' });
        expect(objeto.requisitos).toHaveLength(2);
        expect(objeto.requisitos[0]).toEqual({ tipo: 'ligado', ref: { tipo: 'poder', nome: 'Olho' } });
        expect(objeto.requisitos[1].tipo).toBe('armaTipo');
        expect(objeto.requisitos[1].valores).toEqual(['espada']);
        expect(JSON.stringify(objeto.nasceDe)).not.toContain('"id"');
        expect(JSON.stringify(objeto.requisitos)).not.toContain('"id"');
    });
    it('ids vindos da IA sao descartados', () => {
        const { objeto } = prepararItemImportado(base({ nasceDe: { tipo: 'poder', id: '7', nome: 'Olho' }, requisitos: [{ tipo: 'ligado', ref: { tipo: 'tecnica', id: 3, nome: 'T' } }] }));
        expect(objeto.nasceDe).toEqual({ tipo: 'poder', nome: 'Olho' });
        expect(objeto.requisitos[0].ref).toEqual({ tipo: 'tecnica', nome: 'T' });
    });
    it('categoria forma descarta uso', () => {
        const { objeto } = prepararItemImportado(base({ categoria: 'forma', uso: 'infusao' }));
        expect(objeto.uso).toBeUndefined();
        expect(objeto.tipoAcao).not.toBe('bonus');
    });
    it('uso ataque e mantido; uso invalido ou ausente nao grava uso', () => {
        expect(prepararItemImportado(base({ uso: 'ataque' })).objeto.uso).toBe('ataque');
        expect(prepararItemImportado(base({ uso: 'lixo' })).objeto.uso).toBeUndefined();
        expect(prepararItemImportado(base()).objeto.uso).toBeUndefined();
    });
    it('referencias invalidas sao descartadas', () => {
        const { objeto } = prepararItemImportado(base({
            nasceDe: { tipo: 'poder' },
            requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder' } }, { tipo: 'inexistente' }, null, 'x', { tipo: 'ligado' }],
        }));
        expect(objeto.nasceDe).toBeUndefined();
        expect(objeto.requisitos).toBeUndefined();
    });
    it('nasceDe tipo invalido e requisitos nao-lista sao ignorados sem quebrar', () => {
        const { objeto } = prepararItemImportado(base({ nasceDe: 'texto', requisitos: 'x' }));
        expect(objeto.nasceDe).toBeUndefined();
        expect(objeto.requisitos).toBeUndefined();
        expect(objeto.requisitosLiberados).toBeUndefined();
    });
    it('requisitosLiberados vindo da IA nao passa', () => {
        const { objeto } = prepararItemImportado(base({ requisitosLiberados: true }));
        expect(objeto.requisitosLiberados).toBeUndefined();
    });
    it('montarPoderFinal mantem os campos e coloca id', () => {
        const { objeto } = prepararItemImportado(base({ uso: 'infusao', nasceDe: { tipo: 'poder', nome: 'Olho' }, requisitos: [{ tipo: 'desarmado' }] }));
        const f = montarPoderFinal(objeto, 55);
        expect(f.id).toBe(55);
        expect(f.uso).toBe('infusao');
        expect(f.tipoAcao).toBe('bonus');
        expect(f.nasceDe).toEqual({ tipo: 'poder', nome: 'Olho' });
        expect(f.requisitos).toEqual([{ tipo: 'desarmado' }]);
        expect(f.nasceDe).not.toBe(objeto.nasceDe);
    });
});

describe('montarPromptImportacao', () => {
    it('menciona nasceDe, requisitos e uso', () => {
        const p = montarPromptImportacao('texto qualquer');
        expect(p).toContain('nasceDe');
        expect(p).toContain('requisitos');
        expect(p).toContain('infusao');
        expect(p).toContain('texto qualquer');
    });
});
