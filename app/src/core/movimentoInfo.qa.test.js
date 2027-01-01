import { describe, it, expect } from 'vitest';
import { resumoDeMovimento, textoDeMovimento, LIMITE_BONUS_MOVIMENTO } from './movimentoInfo';

const NEUTRO = { bonusQuadrados: 0, bonusKm: 0, velocidadeZero: false, mult: 1, semMovimento: false, quadradosNoTurno: 0, emCombate: false };
const poderCom = (efeitos, extra = {}) => ({ id: 'p1', nome: 'Poder', ativa: true, efeitos, ...extra });
const ef = (atributo, valor, extra = {}) => ({ atributo, propriedade: 'base', valor: String(valor), ...extra });

describe('resumoDeMovimento', () => {
    it('ficha nula, indefinida ou nao-objeto devolve neutro', () => {
        expect(resumoDeMovimento(null)).toEqual(NEUTRO);
        expect(resumoDeMovimento(undefined)).toEqual(NEUTRO);
        expect(resumoDeMovimento('x')).toEqual(NEUTRO);
        expect(resumoDeMovimento(5)).toEqual(NEUTRO);
    });
    it('ficha vazia e neutra', () => {
        expect(resumoDeMovimento({})).toEqual(NEUTRO);
    });
    it('soma bonus de efeitos "movimento" de poderes ativos', () => {
        const f = { poderes: [poderCom([ef('movimento', 3)]), poderCom([ef('movimento', 2)], { id: 'p2' })] };
        expect(resumoDeMovimento(f).bonusQuadrados).toBe(5);
    });
    it('poder inativo nao conta (efeito ativo), mas efeito passivo conta sempre', () => {
        const inativo = { poderes: [poderCom([ef('movimento', 4)], { ativa: false })] };
        expect(resumoDeMovimento(inativo).bonusQuadrados).toBe(0);
        const passivo = { poderes: [poderCom([], { ativa: false, efeitosPassivos: [ef('movimento', 4)] })] };
        expect(resumoDeMovimento(passivo).bonusQuadrados).toBe(4);
    });
    it('bonus negativo e permitido', () => {
        expect(resumoDeMovimento({ poderes: [poderCom([ef('movimento', -2)])] }).bonusQuadrados).toBe(-2);
    });
    it('bonus e limitado a +-1000', () => {
        expect(resumoDeMovimento({ poderes: [poderCom([ef('movimento', 99999)])] }).bonusQuadrados).toBe(LIMITE_BONUS_MOVIMENTO);
        expect(resumoDeMovimento({ poderes: [poderCom([ef('movimento', -99999)])] }).bonusQuadrados).toBe(-LIMITE_BONUS_MOVIMENTO);
    });
    it('valor nao numerico no efeito conta como 0', () => {
        expect(resumoDeMovimento({ poderes: [poderCom([ef('movimento', 'abc')])] }).bonusQuadrados).toBe(0);
    });
    it('velocidade_zero > 0 zera a velocidade; valor 0 nao', () => {
        expect(resumoDeMovimento({ poderes: [poderCom([ef('velocidade_zero', 1)])] }).velocidadeZero).toBe(true);
        expect(resumoDeMovimento({ poderes: [poderCom([ef('velocidade_zero', 0)])] }).velocidadeZero).toBe(false);
    });
    it('Imobilizado: velocidade 0, semMovimento e mult 0', () => {
        const r = resumoDeMovimento({ condicoes: [{ id: 'imobilizado', stacks: 1 }] });
        expect(r).toMatchObject({ velocidadeZero: true, semMovimento: true, mult: 0 });
    });
    it('Lento: mult 0.5 sem zerar a velocidade', () => {
        const r = resumoDeMovimento({ condicoes: [{ id: 'lento', stacks: 1 }] });
        expect(r).toMatchObject({ velocidadeZero: false, semMovimento: false, mult: 0.5 });
    });
    it('condicao desconhecida ou stacks 0 e ignorada', () => {
        expect(resumoDeMovimento({ condicoes: [{ id: 'inventado', stacks: 3 }, { id: 'lento', stacks: 0 }] })).toEqual(NEUTRO);
    });
    it('em combate (iniciativa > 0) informa quadrados percorridos no turno', () => {
        const r = resumoDeMovimento({ iniciativa: 12, combate: { quadradosNoTurno: 7 } });
        expect(r).toMatchObject({ emCombate: true, quadradosNoTurno: 7 });
    });
    it('fora de combate o contador e ignorado', () => {
        const r = resumoDeMovimento({ iniciativa: 0, combate: { quadradosNoTurno: 7 } });
        expect(r).toMatchObject({ emCombate: false, quadradosNoTurno: 0 });
        expect(resumoDeMovimento({ iniciativa: 'x', combate: { quadradosNoTurno: 7 } }).emCombate).toBe(false);
    });
    it('contador no turno e limitado a 1000 e normaliza lixo', () => {
        expect(resumoDeMovimento({ iniciativa: 1, combate: { quadradosNoTurno: 5000 } }).quadradosNoTurno).toBe(1000);
        expect(resumoDeMovimento({ iniciativa: 1, combate: { quadradosNoTurno: -3 } }).quadradosNoTurno).toBe(0);
        expect(resumoDeMovimento({ iniciativa: 1, combate: { quadradosNoTurno: 'abc' } }).quadradosNoTurno).toBe(0);
    });
    it('estrutura de ficha corrompida nao lanca (cai no neutro)', () => {
        expect(() => resumoDeMovimento({ poderes: 'x', condicoes: 5, inventario: { a: null } })).not.toThrow();
        expect(() => resumoDeMovimento({ poderes: [null, undefined, 3] })).not.toThrow();
    });
    it('nome do portador e opcional', () => {
        expect(() => resumoDeMovimento({}, 'Heroi')).not.toThrow();
        expect(resumoDeMovimento({ poderes: [poderCom([ef('movimento', 1)])] }, 'Heroi').bonusQuadrados).toBe(1);
    });
    it('nao muta a ficha', () => {
        const f = { poderes: [poderCom([ef('movimento', 1)])], condicoes: [{ id: 'lento', stacks: 1 }], iniciativa: 3 };
        const antes = JSON.stringify(f);
        resumoDeMovimento(f);
        expect(JSON.stringify(f)).toBe(antes);
    });
});

describe('textoDeMovimento', () => {
    it('null/undefined e resumo neutro devolvem string vazia', () => {
        expect(textoDeMovimento(null)).toBe('');
        expect(textoDeMovimento(undefined)).toBe('');
        expect(textoDeMovimento(NEUTRO)).toBe('');
    });
    it('bonus positivo tem "+", negativo nao duplica o sinal', () => {
        expect(textoDeMovimento({ ...NEUTRO, bonusQuadrados: 3 })).toBe('👣 +3 quadrado(s) de movimento');
        expect(textoDeMovimento({ ...NEUTRO, bonusQuadrados: -2 })).toBe('👣 -2 quadrado(s) de movimento');
    });
    it('multiplicador diferente de 1 aparece', () => {
        expect(textoDeMovimento({ ...NEUTRO, mult: 0.5 })).toBe('👣 deslocamento x0.5');
        expect(textoDeMovimento({ ...NEUTRO, mult: 0 })).toBe('👣 deslocamento x0');
    });
    it('velocidade zero esconde bonus e multiplicador', () => {
        expect(textoDeMovimento({ ...NEUTRO, velocidadeZero: true, bonusQuadrados: 4, mult: 0.5 })).toBe('👣 velocidade 0');
    });
    it('quadrados do turno so aparecem em combate e quando > 0', () => {
        expect(textoDeMovimento({ ...NEUTRO, emCombate: true, quadradosNoTurno: 6 })).toBe('👣 6 quadrado(s) percorridos no turno');
        expect(textoDeMovimento({ ...NEUTRO, emCombate: true, quadradosNoTurno: 0 })).toBe('');
        expect(textoDeMovimento({ ...NEUTRO, emCombate: false, quadradosNoTurno: 6 })).toBe('');
    });
    it('junta partes com separador', () => {
        expect(textoDeMovimento({ ...NEUTRO, bonusQuadrados: 2, mult: 0.5, emCombate: true, quadradosNoTurno: 3 }))
            .toBe('👣 +2 quadrado(s) de movimento · deslocamento x0.5 · 3 quadrado(s) percorridos no turno');
    });
    it('integracao: resumo de ficha Lento com bonus gera o texto esperado', () => {
        const f = { condicoes: [{ id: 'lento', stacks: 1 }], poderes: [poderCom([ef('movimento', 2)])] };
        expect(textoDeMovimento(resumoDeMovimento(f))).toBe('👣 +2 quadrado(s) de movimento · deslocamento x0.5');
    });
});
