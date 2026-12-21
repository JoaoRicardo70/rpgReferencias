import { describe, it, expect } from 'vitest';
import { interpretarFormulaDano, atributoDaFormula, fatoresComApelidos, APELIDOS_ATRIBUTO } from './formulaDano';

describe('atributoDaFormula', () => {
    it('reconhece chaves diretas, apelidos, acentos e maiusculas', () => {
        expect(atributoDaFormula('destreza')).toBe('destreza');
        expect(atributoDaFormula('DEX')).toBe('destreza');
        expect(atributoDaFormula('Força')).toBe('forca');
        expect(atributoDaFormula('str')).toBe('forca');
        expect(atributoDaFormula('Poder Mágico')).toBe('inteligencia');
        expect(atributoDaFormula('presença')).toBe('carisma');
        expect(atributoDaFormula('energiaEsp')).toBe('energiaEsp');
        expect(atributoDaFormula('EE')).toBe('energiaEsp');
        expect(atributoDaFormula('  Constituição ')).toBe('constituicao');
    });
    it('devolve null para vazio, nulo e desconhecido', () => {
        expect(atributoDaFormula('')).toBeNull();
        expect(atributoDaFormula(null)).toBeNull();
        expect(atributoDaFormula(undefined)).toBeNull();
        expect(atributoDaFormula('   ')).toBeNull();
        expect(atributoDaFormula('att')).toBeNull();
    });
    it('chaves de prototipo nunca viram atributo', () => {
        expect(atributoDaFormula('constructor')).toBeNull();
        expect(atributoDaFormula('__proto__')).toBeNull();
        expect(atributoDaFormula('toString')).toBeNull();
        expect(atributoDaFormula('hasOwnProperty')).toBeNull();
    });
    it('todos os apelidos apontam para atributos validos', () => {
        Object.values(APELIDOS_ATRIBUTO).forEach(v => expect(typeof v).toBe('string'));
    });
});

describe('interpretarFormulaDano - caminho feliz', () => {
    it('dado + fator + fixo', () => {
        const r = interpretarFormulaDano('100d4+3*dex+3*PM');
        expect(r.dados).toEqual([{ qtd: 100, faces: 4 }]);
        expect(r.fatores).toEqual({ destreza: 3, inteligencia: 3 });
        expect(r.fixo).toBe(0);
        expect(r.ignorados).toEqual([]);
    });
    it('aceita x e multiplicacao unicode, fator na frente ou atras', () => {
        const r = interpretarFormulaDano('25d10+3xstr+presenca×5+dex*2');
        expect(r.dados).toEqual([{ qtd: 25, faces: 10 }]);
        expect(r.fatores).toEqual({ forca: 3, carisma: 5, destreza: 2 });
    });
    it('varios tipos de dado ficam em ordem de insercao', () => {
        const r = interpretarFormulaDano('138d4+29d6+20d8+77d10');
        expect(r.dados).toEqual([{ qtd: 138, faces: 4 }, { qtd: 29, faces: 6 }, { qtd: 20, faces: 8 }, { qtd: 77, faces: 10 }]);
    });
    it('mesmo tipo de dado repetido soma a quantidade', () => {
        expect(interpretarFormulaDano('10d6+5d6+1D6').dados).toEqual([{ qtd: 16, faces: 6 }]);
    });
    it('numero solto soma no fixo (inclui decimal com virgula)', () => {
        const r = interpretarFormulaDano('2d6+10+2,5+1.5');
        expect(r.fixo).toBe(14);
    });
    it('atributo sozinho vale 1x e repetido soma', () => {
        expect(interpretarFormulaDano('forca').fatores).toEqual({ forca: 1 });
        expect(interpretarFormulaDano('forca+força+str').fatores).toEqual({ forca: 3 });
    });
    it('fator fracionado e parenteses/espacos', () => {
        const r = interpretarFormulaDano(' ( 1,5 * dex ) + 2 d 8 ');
        expect(r.fatores).toEqual({ destreza: 1.5 });
        // "2 d 8" com espacos internos e aceito pela regex
        expect(r.dados).toEqual([{ qtd: 2, faces: 8 }]);
    });
    it('nome de atributo com varias palavras', () => {
        const r = interpretarFormulaDano('2*poder magico+3*energia espiritual');
        expect(r.fatores).toEqual({ inteligencia: 2, energiaEsp: 3 });
    });
});

describe('interpretarFormulaDano - bordas', () => {
    it('vazio, nulo, indefinido e so espacos devolvem saida vazia', () => {
        const vazio = { dados: [], fatores: {}, fixo: 0, ignorados: [] };
        expect(interpretarFormulaDano('')).toEqual(vazio);
        expect(interpretarFormulaDano(null)).toEqual(vazio);
        expect(interpretarFormulaDano(undefined)).toEqual(vazio);
        expect(interpretarFormulaDano('   ')).toEqual(vazio);
        expect(interpretarFormulaDano('+++')).toEqual(vazio);
    });
    it('limites de dado: 1000 aceito, 1001 e 0 ignorados', () => {
        expect(interpretarFormulaDano('1000d1000').dados).toEqual([{ qtd: 1000, faces: 1000 }]);
        const a = interpretarFormulaDano('1001d6+5d1001+0d6+5d0');
        expect(a.dados).toEqual([]);
        expect(a.ignorados).toEqual(['1001d6', '5d1001', '0d6', '5d0']);
    });
    it('soma de dados do mesmo tipo e limitada a qtdMax', () => {
        expect(interpretarFormulaDano('800d6+800d6').dados).toEqual([{ qtd: 1000, faces: 6 }]);
    });
    it('fator no limite 1000 ok; acima, 0 ou abaixo de 1 e ignorado', () => {
        expect(interpretarFormulaDano('1000*dex').fatores).toEqual({ destreza: 1000 });
        const r = interpretarFormulaDano('1001*dex+0*dex+0,5*dex');
        expect(r.fatores).toEqual({});
        expect(r.ignorados).toHaveLength(3);
    });
    it('fator repetido soma mas e cortado em fatorMax, com aviso', () => {
        const r = interpretarFormulaDano('600*dex+600*dex');
        expect(r.fatores).toEqual({ destreza: 1000 });
        expect(r.ignorados).toEqual(['fator de destreza limitado a 1000']);
    });
    it('unicode e emoji desconhecidos viram ignorados sem lancar', () => {
        const r = interpretarFormulaDano('🔥+日本語+2d6');
        expect(r.dados).toEqual([{ qtd: 2, faces: 6 }]);
        expect(r.ignorados).toEqual(['🔥', '日本語']);
    });
    it('texto muito longo nao quebra', () => {
        const longa = Array.from({ length: 2000 }, () => '1d6').join('+');
        const r = interpretarFormulaDano(longa);
        expect(r.dados).toEqual([{ qtd: 1000, faces: 6 }]);
    });
    it('chamadas repetidas sao deterministicas e nao compartilham estado', () => {
        const a = interpretarFormulaDano('2d6+dex');
        const b = interpretarFormulaDano('2d6+dex');
        expect(a).toEqual(b);
        a.fatores.destreza = 99;
        expect(interpretarFormulaDano('2d6+dex').fatores.destreza).toBe(1);
    });
});

describe('interpretarFormulaDano - erros e entrada invalida', () => {
    it('subtracao nao e aceita: o termo vira ignorado', () => {
        const r = interpretarFormulaDano('2d6-3');
        expect(r.dados).toEqual([]);
        expect(r.ignorados).toEqual(['2d6-3']);
    });
    it('termo desconhecido ("att") e atributo desconhecido com fator sao ignorados', () => {
        const r = interpretarFormulaDano('3*att+2*foo+bar');
        expect(r.ignorados).toEqual(['3*att', '2*foo', 'bar']);
        expect(r.fatores).toEqual({});
    });
    it('entrada nao-string e coagida com seguranca', () => {
        expect(interpretarFormulaDano(5).fixo).toBe(5);
        expect(interpretarFormulaDano({}).ignorados).toEqual(['[object Object]']);
        expect(interpretarFormulaDano([]).dados).toEqual([]);
    });
    it('chaves de prototipo como atributo nao entram nos fatores', () => {
        const r = interpretarFormulaDano('2*constructor+__proto__');
        expect(r.fatores).toEqual({});
        expect(r.ignorados).toHaveLength(2);
    });
});

describe('fatoresComApelidos', () => {
    it('troca apelidos pelas chaves da ficha e mantem as desconhecidas', () => {
        expect(fatoresComApelidos({ dex: 3, 'poder magico': 2, foo: 1, forca: 4 })).toEqual({ destreza: 3, inteligencia: 2, foo: 1, forca: 4 });
    });
    it('devolve o valor como veio para null, array, string e numero', () => {
        expect(fatoresComApelidos(null)).toBeNull();
        expect(fatoresComApelidos(undefined)).toBeUndefined();
        const arr = [1];
        expect(fatoresComApelidos(arr)).toBe(arr);
        expect(fatoresComApelidos('x')).toBe('x');
        expect(fatoresComApelidos(3)).toBe(3);
    });
    it('objeto vazio vira objeto vazio novo; nao muta a entrada', () => {
        const ent = { str: 2 };
        const s = fatoresComApelidos(ent);
        expect(s).toEqual({ forca: 2 });
        expect(ent).toEqual({ str: 2 });
        expect(fatoresComApelidos({})).toEqual({});
    });
    it('apelidos repetidos: o ultimo prevalece (comportamento atual)', () => {
        expect(fatoresComApelidos({ dex: 1, destreza: 5 })).toEqual({ destreza: 5 });
    });
});
