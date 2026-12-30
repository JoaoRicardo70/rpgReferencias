import { describe, it, expect } from 'vitest';
import { EA_LV20, CAMPOS_EA, ehAEA, oQueFaltaNaEA, preencherEA } from './relicarioEA';

const idsDe = (r) => [...r.passivas, ...r.runas, ...[...r.formas, ...r.formasVerdadeiras].flatMap(f => [f, ...f.configs])].map(x => x.id);

describe('ehAEA', () => {
    it.each(['EA', 'ea', 'EA-Scathach Tilith', 'Scáthach Tilith', 'A espada (EA)'])('%s é a EA', (nome) => expect(ehAEA({ nome })).toBe(true));
    it.each(['Excalibur', 'Eagle', 'Lança da Area', 'Bea', '', undefined])('%s não é', (nome) => expect(ehAEA({ nome })).toBe(false));
    it('relíquia nula', () => expect(ehAEA(null)).toBe(false));
});

describe('oQueFaltaNaEA / preencherEA', () => {
    it('vazia: falta tudo; preenche com ids únicos e não muta o JSON', () => {
        const original = JSON.stringify(EA_LV20);
        const r = { nome: 'EA' };
        expect(oQueFaltaNaEA(r).map(c => c.campo)).toEqual(CAMPOS_EA.map(c => c.campo));
        expect(preencherEA(r, 1000)).toEqual(['Cântico', 'Passivas', 'Runas', 'Formas Base', 'Formas Verdadeiras']);
        expect([r.passivas.length, r.runas.length, r.formas.length, r.formasVerdadeiras.length]).toEqual([18, 3, 15, 16]);
        expect(r.cantico).toBe(EA_LV20.cantico);
        expect(new Set(idsDe(r)).size).toBe(idsDe(r).length);
        expect(r.nome).toBe('EA');
        expect(r.danoBase).toBeUndefined();
        expect(oQueFaltaNaEA(r)).toEqual([]);
        expect(preencherEA(r)).toEqual([]);
        expect(JSON.stringify(EA_LV20)).toBe(original);
    });
    it('nunca sobrescreve o que já existe', () => {
        const meu = { nome: 'EA', cantico: 'meu', passivas: [{ id: 1, texto: 'p' }], runas: [], formas: [{ id: 2, nome: 'F' }], formasVerdadeiras: [] };
        const r = JSON.parse(JSON.stringify(meu));
        expect(preencherEA(r, 5)).toEqual(['Runas', 'Formas Verdadeiras']);
        expect(r.cantico).toBe('meu');
        expect(r.passivas).toEqual(meu.passivas);
        expect(r.formas).toEqual(meu.formas);
    });
    it('cântico só com espaços conta como vazio', () => expect(oQueFaltaNaEA({ cantico: '  ' }).map(c => c.campo)).toContain('cantico'));
    it('lista guardada como objeto (Firebase) não é trocada', () => {
        const r = { runas: { 3: { id: 1, texto: 'x' } } };
        preencherEA(r);
        expect(r.runas).toEqual({ 3: { id: 1, texto: 'x' } });
    });
    it.each([null, undefined, 'x', 5])('%j não quebra', (v) => expect(preencherEA(v)).toEqual([]));
});
