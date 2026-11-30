import { describe, it, expect } from 'vitest';
import { desenharRealista, TIPOS_REALISTA, PX_REAL } from './cenarioRealista';
import { desenharCenario, urlDoCenarioGerado } from './cenarioCanvas';
import { BIOMAS, descreverCenario } from '../../core/cenariosGerados';

// jsdom não tem canvas: aqui conferimos o contrato (tipos desenháveis, falha limpa sem canvas); o visual é conferido no navegador.

describe('cenário realista', () => {
    it('todo tipo de objeto gerado nos dois níveis tem desenho realista', () => {
        const faltando = new Set();
        BIOMAS.forEach(({ id }) => ['simples', 'elaborado'].forEach((detalhe) => {
            descreverCenario({ bioma: id, semente: 17, detalhe }).objetos.forEach((o) => { if (!TIPOS_REALISTA.includes(o.tipo)) faltando.add(`${id}:${o.tipo}`); });
        }));
        expect([...faltando]).toEqual([]);
    });

    it('sem canvas (ou sem contexto 2D) devolve false em vez de quebrar', () => {
        const d = descreverCenario({ bioma: 'floresta', semente: 1, detalhe: 'elaborado' });
        expect(desenharRealista({ getContext: () => null }, d)).toBe(false);
        expect(desenharCenario({ getContext: () => null }, { bioma: 'floresta', semente: 1, detalhe: 'elaborado' })).toBe(false);
        expect(desenharCenario(null, { bioma: 'floresta', semente: 1 })).toBe(false);
    });

    it('sem canvas no navegador o fundo gerado vira vazio (a cena não quebra)', () => {
        expect(urlDoCenarioGerado({ bioma: 'neve', semente: 4, detalhe: 'elaborado' })).toBe('');
        expect(urlDoCenarioGerado({ bioma: 'lua' })).toBe('');
    });

    it('a resolução do nível realista é maior que a do simples (48 px por casa)', () => {
        expect(PX_REAL).toBe(48);
    });
});
