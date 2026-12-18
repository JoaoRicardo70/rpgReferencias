import { describe, it, expect } from 'vitest';
import {
    QUALIDADE_ALTA, QUALIDADE_MEDIA, QUALIDADE_BAIXA, QUALIDADE_PADRAO, CHAVE_QUALIDADE_3D,
    qualidadeValida, opcoesDaQualidade, proximaQualidade, faiscasNaQualidade, chaveDaCena, lerQualidadeSalva, salvarQualidade,
} from './qualidade3D';

const armazenamentoFalso = (inicial = {}) => {
    const dados = { ...inicial };
    return { getItem: k => (k in dados ? dados[k] : null), setItem: (k, v) => { dados[k] = String(v); }, dados };
};

describe('qualidade3D', () => {
    it('Alta é a padrão e é o desenho de sempre', () => {
        expect(QUALIDADE_PADRAO).toBe(QUALIDADE_ALTA);
        expect(opcoesDaQualidade(QUALIDADE_ALTA)).toMatchObject({ dpr: [1, 2], sombras: true, mapaDeSombra: 2048, antisserrilhado: true, anisotropia: 16, granulado: true, faiscas: 1 });
    });
    it('cada nível pesa menos que o anterior', () => {
        const [a, m, b] = [QUALIDADE_ALTA, QUALIDADE_MEDIA, QUALIDADE_BAIXA].map(opcoesDaQualidade);
        expect(m.dpr[1]).toBeLessThan(a.dpr[1]);
        expect(b.dpr[1]).toBeLessThanOrEqual(m.dpr[1]);
        expect(m.mapaDeSombra).toBeLessThan(a.mapaDeSombra);
        expect(b.sombras).toBe(false);
        expect(b.antisserrilhado).toBe(false);
        expect(b.granulado).toBe(false);
        expect(b.faiscas).toBeLessThan(m.faiscas);
    });
    it('valor estranho vira a padrão; opções são cópia', () => {
        expect(qualidadeValida('ultra')).toBe(QUALIDADE_PADRAO);
        expect(qualidadeValida(null)).toBe(QUALIDADE_PADRAO);
        const o = opcoesDaQualidade(QUALIDADE_ALTA);
        o.dpr[1] = 99; o.sombras = false;
        expect(opcoesDaQualidade(QUALIDADE_ALTA).dpr[1]).toBe(2);
        expect(opcoesDaQualidade(QUALIDADE_ALTA).sombras).toBe(true);
    });
    it('o botão gira Alta → Média → Baixa → Alta', () => {
        expect(proximaQualidade(QUALIDADE_ALTA)).toBe(QUALIDADE_MEDIA);
        expect(proximaQualidade(QUALIDADE_MEDIA)).toBe(QUALIDADE_BAIXA);
        expect(proximaQualidade(QUALIDADE_BAIXA)).toBe(QUALIDADE_ALTA);
        expect(proximaQualidade('x')).toBe(QUALIDADE_MEDIA);
    });
    it('faíscas: fração do nível, pelo menos 1 quando havia', () => {
        expect(faiscasNaQualidade(20, QUALIDADE_ALTA)).toBe(20);
        expect(faiscasNaQualidade(20, QUALIDADE_MEDIA)).toBe(12);
        expect(faiscasNaQualidade(20, QUALIDADE_BAIXA)).toBe(7);
        expect(faiscasNaQualidade(1, QUALIDADE_BAIXA)).toBe(1);
        expect(faiscasNaQualidade(0, QUALIDADE_BAIXA)).toBe(0);
        expect(faiscasNaQualidade('x', QUALIDADE_ALTA)).toBe(0);
    });
    it('a cena só é recriada quando antisserrilhado/sombras mudam', () => {
        expect(chaveDaCena(QUALIDADE_ALTA)).toBe(chaveDaCena(QUALIDADE_MEDIA));
        expect(chaveDaCena(QUALIDADE_BAIXA)).not.toBe(chaveDaCena(QUALIDADE_ALTA));
    });
    it('lê e grava neste computador; sem armazenamento ou com erro, a padrão', () => {
        const a = armazenamentoFalso();
        expect(lerQualidadeSalva(a)).toBe(QUALIDADE_PADRAO);
        salvarQualidade(QUALIDADE_BAIXA, a);
        expect(a.dados[CHAVE_QUALIDADE_3D]).toBe('baixa');
        expect(lerQualidadeSalva(a)).toBe(QUALIDADE_BAIXA);
        expect(lerQualidadeSalva(armazenamentoFalso({ [CHAVE_QUALIDADE_3D]: 'ultra' }))).toBe(QUALIDADE_PADRAO);
        expect(lerQualidadeSalva(null)).toBe(QUALIDADE_PADRAO);
        const quebrado = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
        expect(lerQualidadeSalva(quebrado)).toBe(QUALIDADE_PADRAO);
        expect(() => salvarQualidade(QUALIDADE_MEDIA, quebrado)).not.toThrow();
    });
});
