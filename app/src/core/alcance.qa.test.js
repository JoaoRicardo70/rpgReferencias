import { describe, it, expect } from 'vitest';
import { getPosicaoEntidade, getAlcanceMaximo, distanciaQuadrados, verificarAlvoNoAlcance } from './alcance';

describe('getPosicaoEntidade', () => {
    it('usa posicoes[cena] quando existe, marcando a cena', () => {
        const e = { posicoes: { c1: { x: 2, y: 3, z: 1 } }, posicao: { x: 9, y: 9 } };
        expect(getPosicaoEntidade(e, 'c1')).toEqual({ x: 2, y: 3, z: 1, cenaId: 'c1' });
    });
    it('cai na ultima posicao quando a cena pedida nao tem registro', () => {
        const e = { posicoes: { c1: { x: 2, y: 3 } }, posicao: { x: 9, y: 8, z: 2, cenaId: 'c2' } };
        expect(getPosicaoEntidade(e, 'c3')).toEqual({ x: 9, y: 8, z: 2, cenaId: 'c2' });
    });
    it('sem cena pedida usa posicao; cenaId vem da posicao, da entidade ou "default"', () => {
        expect(getPosicaoEntidade({ posicao: { x: 1, y: 1, cenaId: 'a' }, cenaId: 'b' })).toMatchObject({ cenaId: 'a' });
        expect(getPosicaoEntidade({ posicao: { x: 1, y: 1 }, cenaId: 'b' })).toMatchObject({ cenaId: 'b' });
        expect(getPosicaoEntidade({ posicao: { x: 1, y: 1 } })).toEqual({ x: 1, y: 1, z: 0, cenaId: 'default' });
    });
    it('coage numeros invalidos para 0', () => {
        expect(getPosicaoEntidade({ posicao: { x: 'abc', y: null, z: undefined } })).toEqual({ x: 0, y: 0, z: 0, cenaId: 'default' });
        expect(getPosicaoEntidade({ posicao: { x: '4', y: '5' } })).toMatchObject({ x: 4, y: 5 });
    });
    it('null para entidade ausente ou sem posicao completa', () => {
        expect(getPosicaoEntidade(null, 'c1')).toBeNull();
        expect(getPosicaoEntidade(undefined)).toBeNull();
        expect(getPosicaoEntidade({})).toBeNull();
        expect(getPosicaoEntidade({ posicao: { x: 1 } })).toBeNull();
        expect(getPosicaoEntidade({ posicao: { y: 1 } })).toBeNull();
        expect(getPosicaoEntidade({ posicoes: { c1: { y: 2 } } }, 'c1')).toBeNull();
    });
    it('posicoes[cena] sem x definido e ignorada em favor de posicao', () => {
        const e = { posicoes: { c1: { y: 2 } }, posicao: { x: 5, y: 5 } };
        expect(getPosicaoEntidade(e, 'c1')).toMatchObject({ x: 5, y: 5 });
    });
    it('x = 0 em posicoes[cena] e valido', () => {
        expect(getPosicaoEntidade({ posicoes: { c1: { x: 0, y: 0 } } }, 'c1')).toEqual({ x: 0, y: 0, cenaId: 'c1' });
    });
});

describe('getAlcanceMaximo', () => {
    it('maior alcance entre arma equipada, poder ativo e magia equipada', () => {
        const f = {
            inventario: [{ equipado: true, tipo: 'arma', alcance: 3 }, { equipado: true, tipo: 'arma', alcance: 2 }],
            poderes: [{ ativa: true, alcance: 7 }],
            ataquesElementais: [{ equipado: true, alcanceQuad: 5 }],
        };
        expect(getAlcanceMaximo(f)).toBe(7);
    });
    it('ignora nao equipados, inativos e itens que nao sao arma', () => {
        const f = {
            inventario: [{ equipado: false, tipo: 'arma', alcance: 50 }, { equipado: true, tipo: 'consumivel', alcance: 40 }],
            poderes: [{ ativa: false, alcance: 30 }],
            ataquesElementais: [{ equipado: false, alcanceQuad: 20 }],
        };
        expect(getAlcanceMaximo(f)).toBe(1);
    });
    it('valores invalidos, zero e negativos sao descartados', () => {
        const f = { inventario: [{ equipado: true, tipo: 'arma', alcance: 'x' }, { equipado: true, tipo: 'arma', alcance: 0 }, { equipado: true, tipo: 'arma', alcance: -4 }, { equipado: true, tipo: 'arma' }] };
        expect(getAlcanceMaximo(f)).toBe(1);
        expect(getAlcanceMaximo(f, { padrao: null })).toBeNull();
    });
    it('aceita alcance numerico em string', () => {
        expect(getAlcanceMaximo({ poderes: [{ ativa: true, alcance: '4' }] })).toBe(4);
    });
    it('ficha nula devolve o padrao informado', () => {
        expect(getAlcanceMaximo(null)).toBe(1);
        expect(getAlcanceMaximo(undefined, { padrao: null })).toBeNull();
        expect(getAlcanceMaximo(null, { padrao: 9 })).toBe(9);
    });
    it('ficha vazia e listas com nulos nao quebram', () => {
        expect(getAlcanceMaximo({})).toBe(1);
        expect(getAlcanceMaximo({ inventario: [null, undefined], poderes: [null], ataquesElementais: [null] })).toBe(1);
    });
});

describe('distanciaQuadrados', () => {
    it('e a maior distancia entre os eixos (Chebyshev)', () => {
        expect(distanciaQuadrados({ x: 0, y: 0 }, { x: 3, y: 5 })).toBe(5);
        expect(distanciaQuadrados({ x: 4, y: 1 }, { x: 0, y: 0 })).toBe(4);
    });
    it('altura converte pela escala (arredondando para baixo)', () => {
        expect(distanciaQuadrados({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 9 })).toBe(6);
        expect(distanciaQuadrados({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1.4 })).toBe(0);
        expect(distanciaQuadrados({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 10 }, 5)).toBe(2);
    });
    it('escala 0 ou invalida cai em 1.5; campos ausentes valem 0', () => {
        expect(distanciaQuadrados({}, { z: 3 }, 0)).toBe(2);
        expect(distanciaQuadrados({}, {})).toBe(0);
        expect(distanciaQuadrados({ x: 2 }, { x: 2 })).toBe(0);
    });
    it('e simetrica e positiva com coordenadas negativas', () => {
        const a = { x: -3, y: 2, z: -3 }; const b = { x: 1, y: -1, z: 3 };
        expect(distanciaQuadrados(a, b)).toBe(distanciaQuadrados(b, a));
        expect(distanciaQuadrados(a, b)).toBe(4);
    });
    it('lanca se um dos pontos for nulo (contrato exige objeto)', () => {
        expect(() => distanciaQuadrados(null, { x: 1 })).toThrow();
    });
});

describe('verificarAlvoNoAlcance', () => {
    const base = { posAtor: { x: 0, y: 0, cenaId: 'c1' }, posAlvo: { x: 3, y: 0, cenaId: 'c1' } };
    it('dentro do alcance: ok e verificado, com distancia', () => {
        expect(verificarAlvoNoAlcance({ ...base, alcance: 3 })).toEqual({ ok: true, verificado: true, distancia: 3 });
    });
    it('fora do alcance: bloqueia com motivo e distancia', () => {
        const r = verificarAlvoNoAlcance({ ...base, alcance: 2 });
        expect(r).toMatchObject({ ok: false, verificado: true, distancia: 3 });
        expect(r.motivo).toContain('fora de alcance');
        expect(r.motivo).toContain('3 quadrado');
        expect(r.motivo).toContain('alcance é 2');
    });
    it('cenas diferentes bloqueiam, tratando ausencia como default', () => {
        const r = verificarAlvoNoAlcance({ posAtor: { x: 0, y: 0, cenaId: 'c1' }, posAlvo: { x: 0, y: 0, cenaId: 'c2' }, alcance: 99 });
        expect(r).toEqual({ ok: false, verificado: true, motivo: 'O alvo está em outra cena.' });
        expect(verificarAlvoNoAlcance({ posAtor: { x: 0, y: 0 }, posAlvo: { x: 1, y: 0, cenaId: 'default' }, alcance: 1 }).ok).toBe(true);
        expect(verificarAlvoNoAlcance({ posAtor: { x: 0, y: 0 }, posAlvo: { x: 1, y: 0, cenaId: 'c2' } }).ok).toBe(false);
    });
    it('posicao desconhecida libera sem verificar', () => {
        expect(verificarAlvoNoAlcance({ posAtor: null, posAlvo: base.posAlvo, alcance: 1 })).toEqual({ ok: true, verificado: false });
        expect(verificarAlvoNoAlcance({ posAtor: base.posAtor, posAlvo: undefined, alcance: 1 })).toEqual({ ok: true, verificado: false });
    });
    it('alcance ausente, nulo, zero, negativo ou invalido nao bloqueia', () => {
        [undefined, null, 0, -1, 'abc', NaN].forEach(alcance => {
            const r = verificarAlvoNoAlcance({ ...base, alcance });
            expect(r.ok).toBe(true);
            expect(r.verificado).toBe(true);
        });
    });
    it('alcance em string numerica funciona; mesma casa e distancia 0', () => {
        expect(verificarAlvoNoAlcance({ ...base, alcance: '2' }).ok).toBe(false);
        expect(verificarAlvoNoAlcance({ posAtor: base.posAtor, posAlvo: base.posAtor, alcance: 1 })).toEqual({ ok: true, verificado: true, distancia: 0 });
    });
    it('usa a escala da cena para a altura', () => {
        const a = { x: 0, y: 0, z: 0, cenaId: 'c1' }; const b = { x: 0, y: 0, z: 6, cenaId: 'c1' };
        expect(verificarAlvoNoAlcance({ posAtor: a, posAlvo: b, alcance: 3, escala: 3 }).ok).toBe(true);
        expect(verificarAlvoNoAlcance({ posAtor: a, posAlvo: b, alcance: 3, escala: 1.5 }).ok).toBe(false);
    });
});
