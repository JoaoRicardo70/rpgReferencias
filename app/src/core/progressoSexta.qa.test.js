import { describe, it, expect } from 'vitest';
import { rotuloDaFerramenta, progressoInicial, avancarProgresso, percentualProgresso, mostrarBarra, textoProgresso } from './progressoSexta';

const T = 1_000_000;
const ferr = (nome) => ({ tipo: 'ferramenta', nome });

describe('progressoSexta', () => {
    it('rótulos conhecidos e genéricos', () => {
        expect(rotuloDaFerramenta('consultar_ficha')).toMatch(/Lendo a ficha/);
        expect(rotuloDaFerramenta('propor_xyz')).toMatch(/criação/);
        expect(rotuloDaFerramenta('outra')).toMatch(/Consultando/);
        expect(rotuloDaFerramenta(undefined)).toMatch(/Consultando/);
    });
    it('conta consultas e criações sem mutar; rodada nunca volta', () => {
        const p0 = progressoInicial('conversa', T);
        let p = avancarProgresso(p0, { tipo: 'rodada', rodada: 2, max: 8 });
        p = avancarProgresso(p, ferr('consultar_ficha'));
        p = avancarProgresso(p, ferr('propor_item'));
        p = avancarProgresso(p, { tipo: 'rodada', rodada: 1, max: 8 });
        expect(p).toMatchObject({ rodada: 2, maxRodadas: 8, consultas: 1, criacoes: 1 });
        expect(p0.consultas).toBe(0);
    });
    it('eventos inválidos são ignorados; progresso nulo vira inicial', () => {
        const p = progressoInicial('conversa', T);
        [null, undefined, 'x', 5, { tipo: 'z' }].forEach(e => expect(avancarProgresso(p, e)).toBe(p));
        expect(avancarProgresso(null, ferr('consultar_ficha')).consultas).toBe(1);
    });
    it('percentual: 5..95, cresce a cada passo e com o tempo', () => {
        let p = progressoInicial('conversa', T);
        let ant = percentualProgresso(p, T);
        expect(ant).toBe(5);
        for (let i = 0; i < 60; i++) {
            p = avancarProgresso(p, i % 2 ? ferr('propor_item') : { tipo: 'rodada', rodada: i / 2 + 1, max: 40 });
            const v = percentualProgresso(p, T);
            expect(v).toBeGreaterThanOrEqual(ant);
            expect(v).toBeLessThanOrEqual(95);
            ant = v;
        }
        expect(percentualProgresso(p, T + 1e9)).toBe(95);
        expect(percentualProgresso(progressoInicial('conversa', T), T + 20000)).toBeGreaterThan(5);
        expect(percentualProgresso(progressoInicial('conversa', T), T - 5000)).toBe(5);
        expect(percentualProgresso(null)).toBe(0);
    });
    it('barra: só depois de 3 s ou de algum passo', () => {
        const p = progressoInicial('conversa', T);
        expect(mostrarBarra(p, T + 2999)).toBe(false);
        expect(mostrarBarra(p, T + 3000)).toBe(true);
        expect(mostrarBarra(avancarProgresso(p, ferr('consultar_ficha')), T)).toBe(true);
        expect(mostrarBarra(null)).toBe(false);
    });
    it('texto: fases, plural e minutos', () => {
        const p = progressoInicial('conversa', T);
        expect(textoProgresso(p, T)).toBe('💭 Pensando · 0 s');
        expect(textoProgresso(progressoInicial('resumo', T), T)).toMatch(/resumo da sessão/);
        let q = avancarProgresso(p, { tipo: 'rodada', rodada: 1, max: 8 });
        q = avancarProgresso(q, ferr('consultar_ficha'));
        q = avancarProgresso(q, ferr('propor_item'));
        q = avancarProgresso(q, ferr('propor_item'));
        expect(textoProgresso(q, T + 65000)).toBe('🛠️ Montando um item · etapa 2 · 1 consulta · 2 criações · 1 min 05 s');
        expect(textoProgresso(null)).toBe('');
    });
});
