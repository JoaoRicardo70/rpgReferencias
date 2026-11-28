import { describe, it, expect } from 'vitest';
import {
    ajusteEmAndamento, iniciarAjustePoder, confirmarAjustePoder, cancelarAjustePoder, motivoEsperaAjuste,
    OPCAO_AJUSTAR_PODER, ID_OPCAO_AJUSTAR_PODER,
} from './ajustePoderReacao';

describe('ajustePoderReacao', () => {
    it('a opção padrão é uma Reação universal para quando o ataque acerta', () => {
        expect(OPCAO_AJUSTAR_PODER).toMatchObject({ id: ID_OPCAO_AJUSTAR_PODER, origem: 'universal', gatilho: 'acertou' });
    });

    it('iniciar cria o estado "ajustando" e segura o Dano', () => {
        const f = {};
        expect(iniciarAjustePoder(f, { atacante: 'Toga', golpeTs: 5, poderInicial: 100, agora: 10 })).toBe(true);
        expect(f.combate.ajustePoderReacao).toMatchObject({ estado: 'ajustando', atacante: 'Toga', golpeTs: 5, poderInicial: 100, iniciadoEm: 10 });
        expect(ajusteEmAndamento(f)).not.toBeNull();
        expect(motivoEsperaAjuste(f, 'Defensor')).toMatch(/Defensor está ajustando/);
    });

    it('não inicia outro ajuste enquanto há um em andamento', () => {
        const f = {};
        iniciarAjustePoder(f, { atacante: 'A' });
        expect(iniciarAjustePoder(f, { atacante: 'B' })).toBe(false);
        expect(f.combate.ajustePoderReacao.atacante).toBe('A');
    });

    it('confirmar guarda o Poder e libera o Dano', () => {
        const f = {};
        iniciarAjustePoder(f, { atacante: 'A' });
        expect(confirmarAjustePoder(f, 5000, { agora: 99 })).toBe(true);
        expect(f.combate.ajustePoderReacao).toMatchObject({ estado: 'confirmado', poderConfirmado: 5000, confirmadoEm: 99 });
        expect(ajusteEmAndamento(f)).toBeNull();
        expect(motivoEsperaAjuste(f, 'x')).toBe('');
    });

    it('confirmar sem ajuste em andamento não faz nada', () => {
        const f = { combate: {} };
        expect(confirmarAjustePoder(f, 1)).toBe(false);
        expect(f.combate.ajustePoderReacao).toBeUndefined();
    });

    it('cancelar apaga o estado e libera o Dano', () => {
        const f = {};
        iniciarAjustePoder(f, { atacante: 'A' });
        expect(cancelarAjustePoder(f)).toBe(true);
        expect(f.combate.ajustePoderReacao).toBeUndefined();
        expect(motivoEsperaAjuste(f)).toBe('');
        expect(cancelarAjustePoder(f)).toBe(false);
    });

    it('ficha ausente ou sem combate não quebra', () => {
        expect(ajusteEmAndamento(null)).toBeNull();
        expect(iniciarAjustePoder(null)).toBe(false);
        expect(motivoEsperaAjuste({})).toBe('');
    });
});
