import { describe, it, expect } from 'vitest';
import { bonusLiteralDaAdaptacao } from './adaptacaoInfinita';
import { calcularCA } from './engine';

describe('bonusLiteralDaAdaptacao — bordas', () => {
    it.each([null, undefined, {}])('ficha %j = 0', (f) => {
        expect(bonusLiteralDaAdaptacao(f, 'acerto')).toBe(0);
        expect(bonusLiteralDaAdaptacao(f, 'resistencia')).toBe(0);
    });
    it('tipo desconhecido = 0 e a evasiva não recebe o bônus', () => {
        const f = { adaptacaoInfinita: { turnos: 3, atingido: 3 } };
        expect(bonusLiteralDaAdaptacao(f, 'evasiva')).toBe(0);
        expect(calcularCA(f, 'evasiva')).toBe(calcularCA({}, 'evasiva'));
    });
});
