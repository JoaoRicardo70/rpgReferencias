import { describe, it, expect } from 'vitest';
import { resumoDeMovimento, textoDeMovimento, LIMITE_BONUS_KM } from './movimentoInfo';

const ef = (valor) => ({ atributo: 'movimento_km', propriedade: 'base', valor });
const ficha = (passivos, extra = {}) => ({ poderes: [{ id: 1, nome: 'Fênix Azul', ativa: false, efeitos: [], efeitosPassivos: passivos }], ...extra });

describe('movimento_km', () => {
    it('soma em bonusKm e aparece no texto, sem mexer nos quadrados', () => {
        const r = resumoDeMovimento(ficha([ef(5), ef(2.5)]));
        expect(r.bonusKm).toBe(7.5);
        expect(r.bonusQuadrados).toBe(0);
        expect(textoDeMovimento(r)).toBe('👣 +7,5 km de movimentação');
    });
    it('negativo e limite', () => {
        expect(textoDeMovimento(resumoDeMovimento(ficha([ef(-3)])))).toContain('-3 km de movimentação');
        expect(resumoDeMovimento(ficha([ef(1e9)])).bonusKm).toBe(LIMITE_BONUS_KM);
    });
    it('ficha vazia = 0 e texto vazio', () => {
        expect(resumoDeMovimento(null).bonusKm).toBe(0);
        expect(textoDeMovimento(resumoDeMovimento({}))).toBe('');
    });
    it('amplificador multiplica o km de outro poder', () => {
        const f = ficha([ef(5)]);
        f.poderes.push({ id: 2, nome: 'Forma', ativa: true, efeitos: [{ atributo: 'amplificar', propriedade: 'base', valor: 3, escopo: 'nome:Fênix' }] });
        expect(resumoDeMovimento(f).bonusKm).toBe(15);
    });
});
