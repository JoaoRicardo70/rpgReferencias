import { describe, it, expect } from 'vitest';
import { chaveDaEAEmUso, absorverAlma, armasAbsorviveis, absorverArmas, devolverArmaAbsorvida, danoDaArmaAbsorvida, raridadeDaReliquia, ID_CONTADOR_ALMAS, LIMITE_ARMAS_ABSORVIDAS } from './absorcaoEA';

const ea = (extra = {}) => ({ nome: 'EA-Scathach Tilith', acessoArma: true, ...extra });
const ficha = (extra = {}) => ({ armaEspiritual: ea(), inventario: [], ...extra });
const arma = (id, raridade, extra = {}) => ({ id, nome: `A${id}`, tipo: 'arma', raridade, equipado: false, dadosQtd: 2, dadosFaces: 8, efeitos: [{ atributo: 'forca', valor: 1 }], ...extra });

describe('chaveDaEAEmUso', () => {
    it('Arma Espiritual com acesso e sem campo equipada conta como equipada', () => {
        expect(chaveDaEAEmUso(ficha())).toBe('armaEspiritual');
    });
    it('Fantasma Nobre só com equipada true', () => {
        const fn = { nome: 'EA', acesso: true, equipada: true };
        expect(chaveDaEAEmUso({ fantasmaNobre: fn })).toBe('fantasmaNobre');
        expect(chaveDaEAEmUso({ fantasmaNobre: { ...fn, equipada: false } })).toBeNull();
    });
    it('null se desequipada, sem acesso, não é a EA pelo nome ou ficha inválida', () => {
        expect(chaveDaEAEmUso(ficha({ armaEspiritual: ea({ equipada: false }) }))).toBeNull();
        expect(chaveDaEAEmUso(ficha({ armaEspiritual: ea({ acessoArma: false }) }))).toBeNull();
        expect(chaveDaEAEmUso(ficha({ armaEspiritual: ea({ nome: 'Excalibur' }) }))).toBeNull();
        expect(chaveDaEAEmUso(ficha({ armaEspiritual: ea({ nome: 'Espada Real' }) }))).toBeNull();
        [null, undefined, 'x', {}].forEach(f => expect(chaveDaEAEmUso(f)).toBeNull());
    });
});

describe('absorverAlma', () => {
    it('cria o contador e incrementa', () => {
        const f = ficha();
        expect(absorverAlma(f)).toBe(1);
        expect(absorverAlma(f)).toBe(2);
        expect(f.contadores).toHaveLength(1);
        expect(f.contadores[0]).toMatchObject({ id: ID_CONTADOR_ALMAS, valor: 2, min: 0, max: 9999 });
        expect(f.contadores[0].reset).toBeUndefined();
    });
    it('sem EA em uso não cria nada', () => {
        const f = ficha({ armaEspiritual: ea({ nome: 'Outra' }) });
        expect(absorverAlma(f)).toBeNull();
        expect(f.contadores).toBeUndefined();
    });
    it('no teto ou sem vaga de contador devolve null', () => {
        expect(absorverAlma(ficha({ contadores: [{ id: ID_CONTADOR_ALMAS, nome: 'x', valor: 9999, min: 0, max: 9999 }] }))).toBeNull();
        const cheia = ficha({ contadores: Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, valor: 0, min: 0, max: 5 })) });
        expect(absorverAlma(cheia)).toBeNull();
        expect(cheia.contadores).toHaveLength(12);
    });
});

describe('armasAbsorviveis', () => {
    const f = ficha({ inventario: [
        arma(1, 'comum'), arma(2, 'Lendária'), arma(3, 'AVANCADA'), arma(4, undefined), arma(5, 'espiritual'), arma(6, 'fantasma nobre'),
        arma(7, 'epico'), arma(8, 'comum', { equipado: true }), arma(9, 'comum', { tipo: 'armadura' }), arma(10, 'comum', { geradaPorPoder: true }), null,
    ] });
    it('só raridade menor, desequipada, tipo arma, não gerada; desconhecida fica', () => {
        expect(armasAbsorviveis(f, 'armaEspiritual').map(i => i.id)).toEqual([1, 2, 3, 4]);
    });
    it('a raridade escrita na relíquia manda; desconhecida cai no padrão', () => {
        const r = ficha({ armaEspiritual: ea({ raridade: 'Rara' }), inventario: [arma(1, 'comum'), arma(2, 'rara')] });
        expect(armasAbsorviveis(r, 'armaEspiritual').map(i => i.id)).toEqual([1]);
        expect(raridadeDaReliquia(ficha({ armaEspiritual: ea({ raridade: 'mitico' }) }), 'armaEspiritual')).toBe('espiritual');
        expect(raridadeDaReliquia({}, 'fantasmaNobre')).toBe('fantasma nobre');
    });
    it('não é EA ou sem relíquia = []', () => {
        expect(armasAbsorviveis(ficha({ armaEspiritual: ea({ nome: 'X' }), inventario: [arma(1, 'comum')] }), 'armaEspiritual')).toEqual([]);
        expect(armasAbsorviveis(null, 'armaEspiritual')).toEqual([]);
        expect(armasAbsorviveis({}, 'armaEspiritual')).toEqual([]);
    });
});

describe('absorverArmas e devolver', () => {
    it('por ids: copia inteira (profunda) e tira do inventário', () => {
        const original = arma(1, 'comum');
        const f = ficha({ inventario: [original, arma(2, 'rara'), arma(3, 'espiritual')] });
        expect(absorverArmas(f, 'armaEspiritual', ['1', 3], 123)).toEqual(['A1']);
        expect(f.inventario.map(i => i.id)).toEqual([2, 3]);
        const g = f.armaEspiritual.armasAbsorvidas[0];
        expect(g).toEqual({ ...original, absorvidaEm: 123 });
        original.efeitos[0].valor = 99;
        expect(g.efeitos[0].valor).toBe(1);
    });
    it('sem ids absorve todas; lista vazia de ids não absorve', () => {
        const f = ficha({ inventario: [arma(1, 'comum'), arma(2, 'rara')] });
        expect(absorverArmas(f, 'armaEspiritual', [])).toEqual([]);
        expect(absorverArmas(f, 'armaEspiritual')).toEqual(['A1', 'A2']);
        expect(f.inventario).toEqual([]);
    });
    it('respeita o teto de 200', () => {
        const f = ficha({ armaEspiritual: ea({ armasAbsorvidas: Array.from({ length: 199 }, () => ({ nome: 'v' })) }), inventario: [arma(1, 'comum'), arma(2, 'comum')] });
        expect(absorverArmas(f, 'armaEspiritual')).toEqual(['A1']);
        expect(f.armaEspiritual.armasAbsorvidas).toHaveLength(LIMITE_ARMAS_ABSORVIDAS);
        expect(f.inventario.map(i => i.id)).toEqual([2]);
        expect(absorverArmas(f, 'armaEspiritual')).toEqual([]);
    });
    it('devolve como era, desequipada, sem absorvidaEm', () => {
        const f = ficha({ inventario: [arma(1, 'comum')] });
        absorverArmas(f, 'armaEspiritual');
        expect(devolverArmaAbsorvida(f, 'armaEspiritual', 0)).toBe('A1');
        expect(f.inventario).toEqual([arma(1, 'comum')]);
        expect(f.armaEspiritual.armasAbsorvidas).toEqual([]);
    });
    it('índice inválido devolve null', () => {
        const f = ficha({ armaEspiritual: ea({ armasAbsorvidas: [arma(1, 'comum')] }) });
        [-1, 1, 0.5, '0', undefined].forEach(i => expect(devolverArmaAbsorvida(f, 'armaEspiritual', i)).toBeNull());
        expect(devolverArmaAbsorvida(ficha(), 'armaEspiritual', 0)).toBeNull();
    });
});

describe('danoDaArmaAbsorvida', () => {
    it('dados, campo antigo ou vazio', () => {
        expect(danoDaArmaAbsorvida({ dadosQtd: 2, dadosFaces: 8, tipoDano: 'Cortante' })).toBe('2d8 Cortante');
        expect(danoDaArmaAbsorvida({ dano: '1d6+2' })).toBe('1d6+2');
        expect(danoDaArmaAbsorvida({ dadosQtd: 0, dadosFaces: 8 })).toBe('');
        expect(danoDaArmaAbsorvida(null)).toBe('');
    });
});
