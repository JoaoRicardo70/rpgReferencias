import { describe, it, expect } from 'vitest';
import {
    QUALIDADES, QUALIDADE_ALTA, QUALIDADE_MEDIA, QUALIDADE_BAIXA, QUALIDADE_PADRAO, CHAVE_QUALIDADE_3D,
    qualidadeValida, opcoesDaQualidade, proximaQualidade, faiscasNaQualidade, chaveDaCena, lerQualidadeSalva, salvarQualidade,
} from './qualidade3D';

const falso = (inicial = {}) => {
    const dados = { ...inicial };
    return { getItem: k => (k in dados ? dados[k] : null), setItem: (k, v) => { dados[k] = String(v); }, dados };
};

describe('qualidade3D QA - valores inválidos', () => {
    it.each([[undefined], [null], [''], ['ALTA'], [' alta'], ['Média'], [0], [1], [{}], [[]], [true], [NaN]])('qualidadeValida(%j) -> padrão', (v) => {
        expect(qualidadeValida(v)).toBe(QUALIDADE_PADRAO);
    });
    it('qualidadeValida aceita os três válidos', () => {
        QUALIDADES.forEach(q => expect(qualidadeValida(q)).toBe(q));
    });
    it('proximaQualidade de inválido parte da padrão (Alta -> Média)', () => {
        expect(proximaQualidade('lixo')).toBe(QUALIDADE_MEDIA);
        expect(proximaQualidade(undefined)).toBe(QUALIDADE_MEDIA);
    });
    it('ciclo completo volta ao início', () => {
        expect(proximaQualidade(QUALIDADE_ALTA)).toBe(QUALIDADE_MEDIA);
        expect(proximaQualidade(QUALIDADE_MEDIA)).toBe(QUALIDADE_BAIXA);
        expect(proximaQualidade(QUALIDADE_BAIXA)).toBe(QUALIDADE_ALTA);
    });
    it('opcoesDaQualidade de inválido = Alta; mexer na cópia não estraga a tabela', () => {
        expect(opcoesDaQualidade('x')).toEqual(opcoesDaQualidade(QUALIDADE_ALTA));
        const o = opcoesDaQualidade(QUALIDADE_BAIXA);
        o.dpr[0] = 99; o.sombras = true;
        expect(opcoesDaQualidade(QUALIDADE_BAIXA).dpr).toEqual([0.75, 1]);
        expect(opcoesDaQualidade(QUALIDADE_BAIXA).sombras).toBe(false);
    });
    it('todos os níveis têm rótulo e dpr [min<=max]', () => {
        QUALIDADES.forEach(q => {
            const o = opcoesDaQualidade(q);
            expect(typeof o.rotulo).toBe('string');
            expect(o.dpr[0]).toBeLessThanOrEqual(o.dpr[1]);
            expect(o.anisotropia).toBeGreaterThanOrEqual(1);
        });
    });
    it('anisotropia é decrescente Alta > Média > Baixa', () => {
        const [a, m, b] = QUALIDADES.map(q => opcoesDaQualidade(q).anisotropia);
        expect(a).toBeGreaterThan(m); expect(m).toBeGreaterThan(b);
    });
});

describe('qualidade3D QA - faiscasNaQualidade', () => {
    it.each([[0], [-5], [null], [undefined], ['abc'], [NaN], [0.9], [-0.1]])('quantidade %j -> 0', (n) => {
        QUALIDADES.forEach(q => expect(faiscasNaQualidade(n, q)).toBe(0));
    });
    it('Alta mantém a quantidade', () => {
        expect(faiscasNaQualidade(10, QUALIDADE_ALTA)).toBe(10);
        expect(faiscasNaQualidade(24, QUALIDADE_ALTA)).toBe(24);
    });
    it('Média e Baixa reduzem (10/16/24)', () => {
        expect(faiscasNaQualidade(10, QUALIDADE_MEDIA)).toBe(6);
        expect(faiscasNaQualidade(16, QUALIDADE_MEDIA)).toBe(10);
        expect(faiscasNaQualidade(24, QUALIDADE_MEDIA)).toBe(14);
        expect(faiscasNaQualidade(10, QUALIDADE_BAIXA)).toBe(4);
        expect(faiscasNaQualidade(24, QUALIDADE_BAIXA)).toBe(8);
    });
    it('mínimo de 1 quando havia alguma', () => {
        expect(faiscasNaQualidade(1, QUALIDADE_BAIXA)).toBe(1);
        expect(faiscasNaQualidade(2, QUALIDADE_BAIXA)).toBe(1);
    });
    it('fração e string numérica são tratadas; qualidade inválida = Alta', () => {
        expect(faiscasNaQualidade(10.9, QUALIDADE_ALTA)).toBe(10);
        expect(faiscasNaQualidade('10', QUALIDADE_ALTA)).toBe(10);
        expect(faiscasNaQualidade(10, 'lixo')).toBe(10);
    });
    it('nunca passa da quantidade original', () => {
        for (let n = 0; n <= 40; n++) QUALIDADES.forEach(q => expect(faiscasNaQualidade(n, q)).toBeLessThanOrEqual(n));
    });
    it('monotônica por nível', () => {
        for (let n = 1; n <= 40; n++) {
            const [a, m, b] = QUALIDADES.map(q => faiscasNaQualidade(n, q));
            expect(a).toBeGreaterThanOrEqual(m); expect(m).toBeGreaterThanOrEqual(b);
        }
    });
});

describe('qualidade3D QA - chaveDaCena', () => {
    it('chaves por nível', () => {
        expect(chaveDaCena(QUALIDADE_ALTA)).toBe('aa-sombra');
        expect(chaveDaCena(QUALIDADE_MEDIA)).toBe('aa-sombra');
        expect(chaveDaCena(QUALIDADE_BAIXA)).toBe('sem-aa-sem-sombra');
    });
    it('Alta e Média compartilham a cena (não recria o Canvas); Baixa difere', () => {
        expect(chaveDaCena(QUALIDADE_ALTA)).toBe(chaveDaCena(QUALIDADE_MEDIA));
        expect(chaveDaCena(QUALIDADE_BAIXA)).not.toBe(chaveDaCena(QUALIDADE_ALTA));
    });
    it('inválido = chave da Alta', () => { expect(chaveDaCena('x')).toBe(chaveDaCena(QUALIDADE_ALTA)); });
});

describe('qualidade3D QA - armazenamento', () => {
    it('chave é rpgQualidade3D (prefixo rpg)', () => { expect(CHAVE_QUALIDADE_3D).toBe('rpgQualidade3D'); });
    it('lê valor salvo válido', () => {
        expect(lerQualidadeSalva(falso({ rpgQualidade3D: 'baixa' }))).toBe('baixa');
        expect(lerQualidadeSalva(falso({ rpgQualidade3D: 'media' }))).toBe('media');
    });
    it.each([[''], ['lixo'], ['{"a":1}'], ['BAIXA']])('lixo %j -> padrão', (v) => {
        expect(lerQualidadeSalva(falso({ rpgQualidade3D: v }))).toBe(QUALIDADE_PADRAO);
    });
    it('sem nada salvo / armazenamento null -> padrão', () => {
        expect(lerQualidadeSalva(falso())).toBe(QUALIDADE_PADRAO);
        expect(lerQualidadeSalva(null)).toBe(QUALIDADE_PADRAO);
    });
    it('getItem que lança -> padrão, sem erro', () => {
        expect(lerQualidadeSalva({ getItem: () => { throw new Error('privado'); } })).toBe(QUALIDADE_PADRAO);
    });
    it('salva e normaliza inválido para o padrão', () => {
        const a = falso();
        salvarQualidade('baixa', a);
        expect(a.dados.rpgQualidade3D).toBe('baixa');
        salvarQualidade('lixo', a);
        expect(a.dados.rpgQualidade3D).toBe('alta');
    });
    it('setItem que lança (cota) não propaga; null não quebra', () => {
        expect(() => salvarQualidade('media', { setItem: () => { throw new Error('cota'); } })).not.toThrow();
        expect(() => salvarQualidade('media', null)).not.toThrow();
    });
    it('usa o localStorage real por padrão (ida e volta)', () => {
        localStorage.removeItem('rpgQualidade3D');
        expect(lerQualidadeSalva()).toBe('alta');
        salvarQualidade('media');
        expect(localStorage.getItem('rpgQualidade3D')).toBe('media');
        expect(lerQualidadeSalva()).toBe('media');
        localStorage.removeItem('rpgQualidade3D');
    });
});
