import { describe, it, expect } from 'vitest';
import { assinaturaDoGolpe, desvantagemPorRepetir, LIMITE_GOLPE_REPETIDO } from './golpeRepetido';

const AGORA = 1_000_000_000;
const atacante = (o = {}) => ({ poderes: [{ id: 'p1', ativa: true, uso: 'ataque' }], ataquesElementais: [{ id: 't1', equipado: true }], inventario: [{ id: 'a1', equipado: true, tipo: 'arma', armaTipo: 'espada' }], ...o });
const defensor = (valor = 1, quando, o = {}) => ({ iniciativa: 10, poderes: [{ id: 'd', ativa: true, efeitos: [{ atributo: 'golpe_repetido', propriedade: 'base', valor, ...(quando ? { quando } : {}) }] }], ...o });
const entrada = (o = {}) => ({ tipo: 'acerto', nome: 'Heroi', ts: AGORA - 1000, assinaturaGolpe: assinaturaDoGolpe(atacante()), alvosArea: [{ nome: 'Vilao' }], ...o });
const rodar = (o = {}) => desvantagemPorRepetir({ fichaAlvo: defensor(), alvo: 'Vilao', atacante: 'Heroi', assinatura: assinaturaDoGolpe(atacante()), feed: [entrada()], agora: AGORA, ...o });

describe('assinaturaDoGolpe', () => {
    it('igual independe da ordem e das Formas ligadas', () => {
        const a = atacante({ poderes: [{ id: 'p1', ativa: true, uso: 'ataque' }, { id: 'p2', ativa: true, uso: 'infusao' }] });
        const b = atacante({ poderes: [{ id: 'p2', ativa: true, uso: 'infusao' }, { id: 'f', ativa: true, uso: 'forma' }, { id: 'p1', ativa: true, uso: 'ataque' }] });
        expect(assinaturaDoGolpe(a)).toBe(assinaturaDoGolpe(b));
    });
    it('muda com tecnica, arma ou habilidade diferente', () => {
        const base = assinaturaDoGolpe(atacante());
        expect(assinaturaDoGolpe(atacante({ ataquesElementais: [{ id: 't2', equipado: true }] }))).not.toBe(base);
        expect(assinaturaDoGolpe(atacante({ inventario: [] }))).not.toBe(base);
        expect(assinaturaDoGolpe(atacante({ poderes: [] }))).not.toBe(base);
    });
    it('desarmado e dados invalidos', () => {
        expect(assinaturaDoGolpe(null)).toBe('');
        expect(assinaturaDoGolpe({})).toBe(assinaturaDoGolpe({ poderes: null, inventario: {}, ataquesElementais: 'x' }));
        expect(assinaturaDoGolpe({})).not.toBe('');
    });
});

describe('desvantagemPorRepetir', () => {
    it('repetiu contra o mesmo alvo', () => expect(rodar()).toBe(1));
    it('nome sem diferenciar caixa/espacos', () => expect(rodar({ alvo: ' vilao ', atacante: 'HEROI' })).toBe(1));
    it('alvosArea como objeto', () => expect(rodar({ feed: [entrada({ alvosArea: { 0: null, 1: { nome: 'Vilao' } } })] })).toBe(1));
    it('outro alvo, outro atacante, outra assinatura, outro tipo', () => {
        expect(rodar({ alvo: 'Goblin' })).toBe(0);
        expect(rodar({ atacante: 'Aliado' })).toBe(0);
        expect(rodar({ assinatura: 'outra' })).toBe(0);
        expect(rodar({ feed: [entrada({ tipo: 'dano' })] })).toBe(0);
    });
    it('cancelado nao conta', () => expect(rodar({ feed: [entrada({ alvosArea: [{ nome: 'Vilao', cancelado: true }] })] })).toBe(0));
    it('fora da luta nao conta', () => {
        expect(rodar({ fichaAlvo: defensor(1, undefined, { iniciativa: 0 }) })).toBe(0);
        expect(rodar({ fichaAlvo: defensor(1, undefined, { iniciativa: undefined }) })).toBe(0);
    });
    it('validade de 3 horas e ts ausente', () => {
        const h3 = 3 * 3600 * 1000;
        expect(rodar({ feed: [entrada({ ts: AGORA - h3 + 1 })] })).toBe(1);
        expect(rodar({ feed: [entrada({ ts: AGORA - h3 })] })).toBe(0);
        expect(rodar({ feed: [entrada({ ts: undefined })] })).toBe(0);
    });
    it('sem o efeito, valor invalido, sem ficha, feed invalido', () => {
        expect(rodar({ fichaAlvo: { iniciativa: 5 } })).toBe(0);
        expect(rodar({ fichaAlvo: defensor('abc') })).toBe(0);
        expect(rodar({ fichaAlvo: defensor(-2) })).toBe(0);
        expect(rodar({ fichaAlvo: null })).toBe(0);
        expect(rodar({ assinatura: '' })).toBe(0);
        expect(rodar({ feed: null })).toBe(0);
        expect(rodar({ feed: [null, { tipo: 'acerto' }] })).toBe(0);
    });
    it('limite', () => expect(rodar({ fichaAlvo: defensor(999) })).toBe(LIMITE_GOLPE_REPETIDO));
    it('condicao golpe_* usa a ficha do atacante', () => {
        const d = defensor(2, 'golpe_corpo_a_corpo');
        expect(rodar({ fichaAlvo: d, fichaAtacante: atacante() })).toBe(2);
        expect(rodar({ fichaAlvo: d })).toBe(0);
    });
});
