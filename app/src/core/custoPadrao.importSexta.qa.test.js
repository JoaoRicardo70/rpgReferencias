import { describe, it, expect } from 'vitest';
import { prepararTecnicaImportada, prepararImportacaoTecnicas, trocarElementoDaPrevia, montarTecnicaFinal } from './importadorTecnicas';
import { normalizarMagia } from './sextaFeiraCriacao';

const ELEMENTOS = ['Neutro', 'Fogo', 'Gelo Verdadeiro', 'Zona'];
const opc = { elementos: ELEMENTOS };
const AJUSTE = /^Custo ajustado ao padrão/;
const item = (o) => prepararImportacaoTecnicas([{ nome: 'X', ...o }], opc)[0];

describe('importador', () => {
    it('substitui o custo, avisa e mantém a margem e o dado por energia', () => {
        const r = prepararTecnicaImportada({ nome: 'X', elemento: 'Fogo', danoQtd: 5, danoFaces: 10, custoPercentual: 1, custoPercentualMax: 5, dadoPorCusto: { dado: '1d10', cada: 1 } }, opc);
        expect(r.objeto).toMatchObject({ custoValor: 10, custoValorMax: 14, dadoPorCusto: { qtd: 1, faces: 10, cada: 1 } });
        expect(r.avisos.some(a => AJUSTE.test(a))).toBe(true);
    });
    it('energia livre e sem faixa: custo mandado fica', () => {
        expect(prepararTecnicaImportada({ nome: 'X', elemento: 'Fogo', custoPercentual: 33, energiaCombustao: 'livre' }, opc).avisos.some(a => AJUSTE.test(a))).toBe(false);
        expect(prepararTecnicaImportada({ nome: 'X', elemento: 'Neutro', custoPercentual: 33 }, opc).objeto.custoValor).toBe(33);
    });
    it('custoManual mandado pela IA não passa', () => {
        const r = prepararTecnicaImportada({ nome: 'X', elemento: 'Fogo', custoPercentual: 90, custoManual: true }, opc);
        expect(r.objeto.custoValor).toBe(1);
        expect(montarTecnicaFinal(r.objeto, 1).custoManual).toBeUndefined();
    });
    it('troca de elemento recalcula e volta ao mandado quando sai da faixa, sem acumular avisos', () => {
        let p = item({ elemento: 'Fogo', danoQtd: 75, danoFaces: 10, custoPercentual: 7, custoPercentualMax: 17 });
        expect(p.objeto).toMatchObject({ custoValor: 10, custoValorMax: 20 });
        p = trocarElementoDaPrevia(p, 'Gelo Verdadeiro');
        expect(p.objeto).toMatchObject({ dadosExtraQtd: 75, custoValor: 60, custoValorMax: 70 });
        expect(p.avisos.filter(a => AJUSTE.test(a))).toHaveLength(1);
        p = trocarElementoDaPrevia(p, 'Neutro');
        expect(p.objeto).toMatchObject({ custoValor: 7, custoValorMax: 17 });
        expect(p.avisos.some(a => AJUSTE.test(a))).toBe(false);
        p = trocarElementoDaPrevia(p, 'Zona');
        expect(p.objeto).toMatchObject({ custoValor: 15, custoValorMax: 25 });
    });
});

describe('Sexta-Feira normalizarMagia', () => {
    const base = { nome: 'X', elemento: 'Fogo', dadosExtraQtd: 5, dadosExtraFaces: 10 };
    it('custo >100 com faixa: ajusta sem o aviso de "passa de 100%"', () => {
        const r = normalizarMagia({ ...base, custoValor: 58320 });
        expect(r.objeto.custoValor).toBe(10);
        expect(r.avisos.some(a => /passa de 100%/.test(a))).toBe(false);
        expect(r.avisos.some(a => AJUSTE.test(a))).toBe(true);
    });
    it('custo >100 sem faixa ou com energia livre continua avisando', () => {
        for (const o of [{ ...base, elemento: 'Neutro' }, { ...base, energiaCombustao: 'livre' }]) {
            expect(normalizarMagia({ ...o, custoValor: 500 }).avisos.some(a => /passa de 100%/.test(a))).toBe(true);
        }
    });
    it('mantém a margem e o dado por energia; sem custo mandado não avisa ajuste', () => {
        const r = normalizarMagia({ ...base, custoValor: 1, custoValorMax: 5, dadoPorCusto: { dado: '1d10', cada: 1 } });
        expect(r.objeto).toMatchObject({ custoValor: 10, custoValorMax: 14, dadoPorCusto: { qtd: 1, faces: 10, cada: 1 } });
        expect(normalizarMagia(base).avisos.some(a => AJUSTE.test(a))).toBe(false);
    });
    it('custo calculado sobre os dados já cortados no teto', () => {
        expect(normalizarMagia({ ...base, dadosExtraQtd: 100 }).objeto).toMatchObject({ custoValor: 10, dadosExtraQtd: 5 });
    });
    it('custoManual é respeitado, marcado e avisado', () => {
        const r = normalizarMagia({ ...base, custoValor: 3, custoManual: true });
        expect(r.objeto).toMatchObject({ custoValor: 3, custoManual: true });
        expect(r.avisos.some(a => /Custo manual/.test(a))).toBe(true);
    });
});
