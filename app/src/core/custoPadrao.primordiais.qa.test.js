import { describe, it, expect } from 'vitest';
import { custoPadraoDaTecnica, maxComMargem, aplicarCustoPadraoNaLista } from './custoPadrao';

const custo = (elemento, d) => custoPadraoDaTecnica({ elemento, dadosExtraQtd: d, dadosExtraFaces: 1 }).custo;

// round(min + (max - min) * (dano - piso) / (teto - piso)), entre 0 e 1; piso = teto do nível anterior (core/limiteDados.js).
describe('primordiais: faixas 30-100, 40-100 e 60-100', () => {
    it.each([
        ['Luz', 0, 30], ['Luz', 300, 30], ['Luz', 525, 65], ['Luz', 749, 100],
        ['Luz', 750, 100], ['Luz', 5000, 100], ['Trevas', 75, 30], ['Ether', 600, 77],
        ['Celestial', 0, 40], ['Celestial', 1000, 70], ['Celestial', 1250, 100], ['Celestial', 9999, 100],
        ['Infernal', 125, 40], ['Caos', 1125, 85], ['Criacao', 0, 60], ['Criacao', 1500, 80],
        ['Criacao', 1750, 100], ['Criacao', 9999, 100], ['Destruicao', 175, 60], ['Cosmos', 1650, 92],
    ])('%s com %i de dano custa %i%%', (elemento, d, esperado) => {
        expect(custo(elemento, d)).toBe(esperado);
    });
});

describe('custo no teto de 100%', () => {
    it('a margem é cortada em 100', () => {
        expect(maxComMargem(100, 60, 70)).toBe(100);
        expect(maxComMargem(95, 60, 70)).toBe(100);
    });
    it('máximo igual ao custo novo vira 0 e a segunda aplicação não muda nada', () => {
        const l = [{ elemento: 'Luz', dadosExtraQtd: 75, dadosExtraFaces: 10, custoValor: 60, custoValorMax: 70 }];
        expect(aplicarCustoPadraoNaLista(l)).toBe(1);
        expect(l[0]).toMatchObject({ custoValor: 100, custoValorMax: 0 });
        expect(aplicarCustoPadraoNaLista(l)).toBe(0);
    });
});
