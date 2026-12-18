import { describe, it, expect } from 'vitest';
import { normalizarExpansao, fichaDentro, resolverDisputa, acertoGarantidoPorExpansao, novosDentro } from './expansaoDominio';

const marca = (chave) => ({ combate: { planoExpansao: { chave, dono: 'Vilao', nome: 'Alma' } } });
const ficha = (x, y, extra = {}) => ({ bio: {}, poderes: [], posicoes: { c1: { x, y, z: 0 } }, ...extra });
const area = (extra = {}) => ({ cenaId: 'c1', x: 5, y: 5, z: 0, raio: 3, em: 1, atingidos: [], ...extra });
const exp = (id, ativaExtra = {}) => ({ id, nome: `Dominio ${id}`, categoria: 'expansao', ativa: true, expansaoAtiva: area(ativaExtra) });
const item = (dono, p, ativaExtra = {}, id = 'e1') => {
    const poder = exp(id, { poder: p, ...ativaExtra });
    return { dono, ficha: ficha(5, 5, { poderes: [poder], __p: p }), poder, ativa: poder.expansaoAtiva };
};
const poderDe = f => f.__p;

describe('normalizarExpansao: levarAliados/levarNeutros', () => {
    it('so existem em especial', () => {
        const e = normalizarExpansao({ tipo: 'especial', levarAliados: true });
        expect(e.levarAliados).toBe(true);
        expect(e.levarNeutros).toBe(false);
        expect('levarAliados' in normalizarExpansao({ tipo: 'fechada', levarAliados: true })).toBe(false);
        expect('levarNeutros' in normalizarExpansao({ tipo: 'aberta', levarNeutros: true })).toBe(false);
    });
    it('somente true estrito liga', () => {
        const e = normalizarExpansao({ tipo: 'especial', levarAliados: 'true', levarNeutros: 1 });
        expect(e.levarAliados).toBe(false);
        expect(e.levarNeutros).toBe(false);
        const d = normalizarExpansao({ tipo: 'especial' });
        expect(d.levarAliados).toBe(false);
        expect(d.levarNeutros).toBe(false);
    });
    it('tipo invalido vira fechada sem os campos', () => {
        expect('levarAliados' in normalizarExpansao({ tipo: 'x', levarAliados: true })).toBe(false);
    });
});

describe('fichaDentro com plano', () => {
    it('com ativa.plano: membro do plano esta dentro mesmo longe / sem posicao / em outra cena', () => {
        const a = area({ plano: 'k1' });
        expect(fichaDentro(a, ficha(99, 99, marca('k1')))).toBe(true);
        expect(fichaDentro(a, { bio: {}, ...marca('k1') })).toBe(true);
        expect(fichaDentro(a, { bio: {}, posicoes: { c2: { x: 5, y: 5, z: 0 } }, ...marca('k1') })).toBe(true);
    });
    it('fora do plano: nao esta dentro, mesmo no centro da area', () => {
        const a = area({ plano: 'k1' });
        expect(fichaDentro(a, ficha(5, 5))).toBe(false);
        expect(fichaDentro(a, ficha(5, 5, marca('outra')))).toBe(false);
    });
    it('plano sem cenaId ainda funciona', () => {
        expect(fichaDentro({ plano: 'k1' }, ficha(0, 0, marca('k1')))).toBe(true);
    });
    it('sem plano: regra de posicao continua', () => {
        expect(fichaDentro(area(), ficha(5, 5))).toBe(true);
        expect(fichaDentro(area(), ficha(50, 5))).toBe(false);
        expect(fichaDentro(area(), ficha(5, 5, marca('k1')))).toBe(true);
        expect(fichaDentro(null, ficha(5, 5))).toBe(false);
        expect(fichaDentro(area(), null)).toBe(false);
    });
    it('acerto garantido da Especial vale para quem esta no plano, onde estiver', () => {
        const dono = ficha(5, 5, { poderes: [exp('e1', { plano: 'k1' })] });
        expect(acertoGarantidoPorExpansao(dono, ficha(90, 90, marca('k1')), {})).toBe(true);
        expect(acertoGarantidoPorExpansao(dono, ficha(5, 5), {})).toBe(false);
    });
    it('novosDentro lista membros do plano onde estiverem', () => {
        const a = area({ plano: 'k1' });
        const fs = { A: ficha(90, 90, marca('k1')), B: ficha(5, 5), C: ficha(5, 5, marca('k2')) };
        expect(novosDentro(a, fs, {})).toEqual(['A']);
    });
});

describe('resolverDisputa ignora Expansoes de plano', () => {
    it('minha de plano: sem disputa mesmo com area cruzando outra bem mais forte', () => {
        const minha = item('Heroi', 100, { plano: 'k1' }, 'e1');
        const forte = item('Chefe', 1000, {}, 'x1');
        const r = resolverDisputa(minha, [minha, forte], poderDe);
        expect(r.sobrepujadaPor).toBeNull();
        expect(r.colisao).toEqual([]);
    });
    it('a outra e de plano: nao sobrepuja nem colide com a minha de area', () => {
        const minha = item('Heroi', 100, {}, 'e1');
        const plano = item('Chefe', 1000, { plano: 'k1' }, 'x1');
        const r = resolverDisputa(minha, [minha, plano], poderDe);
        expect(r.sobrepujadaPor).toBeNull();
        expect(r.colisao).toEqual([]);
    });
    it('plano nao protege a outra: de area sobrepuja minha de area, mesmo havendo uma de plano no meio', () => {
        const minha = item('Heroi', 100, {}, 'e1');
        const forte = item('Chefe', 200, {}, 'x1');
        const plano = item('Vilao', 5000, { plano: 'k1' }, 'y1');
        const r = resolverDisputa(minha, [minha, forte, plano], poderDe);
        expect(r.sobrepujadaPor && r.sobrepujadaPor.dono).toBe('Chefe');
    });
    it('uma de plano nao "sobrepuja" a mais forte que a derrubaria: forte de area ainda vence a minha mesmo se so uma de plano a superaria', () => {
        const minha = item('Heroi', 100, {}, 'e1');
        const forte = item('Chefe', 200, {}, 'x1');
        const plano = item('Vilao', 5000, { plano: 'k1' }, 'y1');
        // forte (200) nao deve ser tida como sobrepujada pela de plano (5000)
        const r = resolverDisputa(minha, [minha, forte, plano], poderDe);
        expect(r.sobrepujadaPor).toBeTruthy();
    });
});
