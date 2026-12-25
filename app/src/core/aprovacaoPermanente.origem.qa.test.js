import { describe, it, expect } from 'vitest';
import { calcularPendencias, aplicarDecisao, iniciarFim } from './aprovacaoPermanente';

const ficha = (comOrigem, nome = 'Poder A') => ({
    poderes: [{ id: 'p1', nome, categoria: 'infinity', ativa: false }],
    combate: { adaptacaoLigada: true, adaptacaoFator: 1.3, adaptacaoSoma: 30, adaptacaoTurnos: 2, ...(comOrigem ? { adaptacaoOrigem: { tipo: 'poder', id: 'p1', nome, exige: true } } : {}) },
});
const historico = (f) => f.ganhosPermanentes.historico;
const semUndefined = (o) => {
    if (o && typeof o === 'object') Object.entries(o).forEach(([k, v]) => { expect(v, k).not.toBeUndefined(); semUndefined(v); });
};

describe('aprovação de ganhos com origem da Adaptação', () => {
    it('calcularPendencias traz origem só quando há (mesmo com a ativa desligada agora)', () => {
        expect(calcularPendencias(ficha(true)).adaptacao.origem).toBe('Poder A (Infinity)');
        const sem = calcularPendencias(ficha(false)).adaptacao;
        expect('origem' in sem).toBe(false);
        expect(sem).toStrictEqual({ pct: 15, turnos: 2, soma: 30 });
    });
    it('sem turnos: não há pendência nem origem', () => {
        const f = ficha(true); f.combate.adaptacaoTurnos = 0;
        expect(calcularPendencias(f).adaptacao).toBeNull();
    });
    it.each([['liberar', 'liberado'], ['recusar', 'recusado']])('%s: histórico leva a nota; partes não citam a origem', (decisao, gravado) => {
        const f = ficha(true);
        const r = aplicarDecisao(f, decisao, { cena: 'c1', rodada: 2 });
        expect(historico(f)).toHaveLength(1);
        expect(historico(f)[0]).toMatchObject({ fonte: 'adaptacao', decisao: gravado, nota: 'origem: Poder A (Infinity)' });
        semUndefined(f);
        expect(r.partes.length).toBeGreaterThan(0);
        expect([...r.partes, ...r.textos].join(' ')).not.toMatch(/Poder A|Infinity|origem/);
    });
    it.each(['liberar', 'recusar'])('%s sem origem: sem chave nota e sem undefined', (decisao) => {
        const f = ficha(false);
        aplicarDecisao(f, decisao, {});
        expect('nota' in historico(f)[0]).toBe(false);
        semUndefined(f);
    });
    it('modo "converter" (opção desligada) também anota a origem', () => {
        const f = ficha(true);
        const r = iniciarFim(f, 'converter', {});
        expect(historico(f)[0].nota).toBe('origem: Poder A (Infinity)');
        expect(r.partes).toEqual(['✅ Adaptação +15%']);
    });
    it('nome no limite de 60 com a maior categoria: nota inteira no histórico', () => {
        const f = ficha(true, 'n'.repeat(60)); f.poderes[0].categoria = 'expansao';
        aplicarDecisao(f, 'liberar');
        expect(historico(f)[0].nota).toBe(`origem: ${'n'.repeat(60)} (Expansão de Domínio)`);
    });
});
