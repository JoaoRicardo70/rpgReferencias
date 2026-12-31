import { describe, it, expect } from 'vitest';
import { getPoderDiretoMultiplier, calcularPoderAtual } from './poder.js';
import { decomporPoder } from './decomposicaoPoder.js';
import { escalarPorFator, normalizarMarcos } from './estagios.js';
import { resolverEfeitosEntidade, escalarEfeitosPorContador } from './efeitos-resolver.js';
import { enfraquecerInstinto } from './nervos.js';

// Regra do "PODER (Direto)": em mbase/mgeral/mformas/mabs o valor é o próprio multiplicador (50 = x50), soma dentro do grupo
// (50 e 10 = x60), grupos se multiplicam, grupo vazio = x1. Abaixo de 1 é bônus (0,5 = x1,5). Todos os esperados são contas à mão.

const GRUPOS = ['mbase', 'mgeral', 'mformas', 'mabs'];
const pd = (propriedade, valor, extra = {}) => ({ nome: 'x', atributo: 'poder_direto', propriedade, valor, ...extra });
const poder = (efeitos, extra = {}) => ({ id: 'p', nome: 'Heroi Poder', ativa: true, efeitos, efeitosPassivos: [], ...extra });
const ficha = (efeitos, extra = {}) => ({ poderes: [poder(efeitos)], inventario: [], seresSelados: [], ...extra });
const mult = (efeitos, extra) => getPoderDiretoMultiplier(ficha(efeitos, extra));
const comEstagio = (efeitos, estagioAtual, estagios = {}, extra = {}) => ({
    poderes: [poder(efeitos, { estagioAtual, estagios: { habilitado: true, maximo: 10, crescimento: 100, ...estagios }, ...extra })],
});

describe('valor exato, soma no grupo e produto entre grupos', () => {
    it.each(GRUPOS)('%s: 50 = x50 e 50 + 10 = x60', (g) => {
        expect(mult([pd(g, 50)])).toBe(50);
        expect(mult([pd(g, 50), pd(g, 10)])).toBe(60);
    });
    it('texto numérico vale igual', () => expect(mult([pd('mgeral', '50')])).toBe(50));
    it('grupos diferentes se multiplicam (2 x 3 x 4 x 5 = 120)', () => {
        expect(mult([pd('mbase', 2), pd('mgeral', 3), pd('mformas', 4), pd('mabs', 5)])).toBe(120);
    });
    it('sem efeitos, grupo vazio ou lista vazia = x1', () => {
        expect(mult([])).toBe(1);
        expect(getPoderDiretoMultiplier({})).toBe(1);
        expect(getPoderDiretoMultiplier(null)).toBe(1);
    });
    it('1 é neutro sozinho e soma 1 num grupo que já tem valor', () => {
        expect(mult([pd('mgeral', 1)])).toBe(1);
        expect(mult([pd('mgeral', 50), pd('mgeral', 1)])).toBe(51);
    });
    it('munico continua produto entre instâncias e não entra na soma dos grupos', () => {
        expect(mult([pd('munico', 3), pd('munico', 3), pd('mgeral', 2)])).toBe(18);
        expect(mult([pd('munico', 0.5)])).toBe(0.5);
        expect(mult([pd('munico', 0.5, { bonus: true })])).toBe(0.5);
        expect(mult([pd('munico', 0), pd('munico', -4)])).toBe(1);
    });
});

describe('bônus (abaixo de 1), negativos, zero e inválidos', () => {
    it.each(GRUPOS)('%s: 0,5 = x1,5 e -2 = x-1', (g) => {
        expect(mult([pd(g, 0.5)])).toBe(1.5);
        expect(mult([pd(g, -2)])).toBe(-1);
    });
    it('dois bônus somam: 0,5 + 0,25 = x1,75', () => expect(mult([pd('mgeral', 0.5), pd('mgeral', 0.25)])).toBe(1.75));
    it('exato com bônus no mesmo grupo: 50 e 0,5 = x50,5; 50 e -2 = x48', () => {
        expect(mult([pd('mgeral', 50), pd('mgeral', 0.5)])).toBe(50.5);
        expect(mult([pd('mgeral', 50), pd('mgeral', -2)])).toBe(48);
    });
    it('exato num grupo e bônus em outro: 50 x 1,5 = 75', () => expect(mult([pd('mgeral', 50), pd('mabs', 0.5)])).toBe(75));
    it('marca bonus: 1,5 = x2,5', () => expect(mult([pd('mgeral', 1.5, { bonus: true })])).toBe(2.5));
    it('zero não muda nada; -1 zera', () => {
        expect(mult([pd('mgeral', 0)])).toBe(1);
        expect(mult([pd('mgeral', -1)])).toBe(0);
    });
    it.each([NaN, 'abc', '', null, undefined])('valor %s é ignorado', (v) => {
        expect(mult([pd('mgeral', v)])).toBe(1);
        expect(mult([pd('mgeral', 50), pd('mgeral', v)])).toBe(50);
    });
    it('efeito nulo e propriedade base são ignorados; multiplicador de Status de Poder vira Poder direto (x9)', () => {
        expect(mult([null, { atributo: 'forca', propriedade: 'mgeral', valor: 9 }, pd('base', 9)])).toBe(9);
        expect(mult([null, { atributo: 'forca', propriedade: 'base', valor: 9 }, pd('base', 9)])).toBe(1);
    });
});

describe('crescimento por Estágio', () => {
    it.each([[1, 50], [2, 100], [3, 150]])('50 com 100%% por estágio: estágio %i = x%i', (n, esperado) => {
        expect(getPoderDiretoMultiplier(comEstagio([pd('mgeral', 50)], n))).toBe(esperado);
    });
    it.each([[1, 1.5], [2, 2], [3, 2.5]])('0,5 (bônus) continua bônus: estágio %i = x%f', (n, esperado) => {
        expect(getPoderDiretoMultiplier(comEstagio([pd('mgeral', 0.5)], n))).toBe(esperado);
    });
    it('efeito fixo não cresce', () => expect(getPoderDiretoMultiplier(comEstagio([pd('mgeral', 0.5, { fixo: true })], 3))).toBe(1.5));
    it('munico cresce como fator puro, sem marca de bônus', () => {
        expect(getPoderDiretoMultiplier(comEstagio([pd('munico', 0.5)], 3))).toBe(1.5);
        expect(escalarPorFator([pd('munico', 0.5)], 3)[0].bonus).toBeUndefined();
    });
    it('escalarPorFator não muta o original e não marca quem nasce >= 1', () => {
        const e = pd('mgeral', 0.5);
        const [r] = escalarPorFator([e], 4);
        expect(r).toMatchObject({ valor: 2, bonus: true });
        expect(e).toEqual(pd('mgeral', 0.5));
        expect(escalarPorFator([pd('mgeral', 1)], 4)[0].bonus).toBeUndefined();
        expect(escalarPorFator([r], 2)[0]).toMatchObject({ valor: 4, bonus: true });
    });
    it('sub-forma da técnica cresce pelo crescimento geral e o bônus continua bônus (estágio 3: 1,5 = x2,5)', () => {
        const f = comEstagio([], 3, {}, { formaAtivaId: 'f', formas: [{ id: 'f', efeitos: [pd('mgeral', 0.5)] }] });
        expect(getPoderDiretoMultiplier(f)).toBe(2.5);
    });
});

describe('marcos', () => {
    const marcos = (efeitos) => [{ estagio: 3, efeitos }];
    it('antes do marco vale a técnica; a partir dele, o valor do marco e seu crescimento', () => {
        const em = (n) => getPoderDiretoMultiplier(comEstagio([pd('mgeral', 50)], n, { marcos: marcos([pd('mgeral', 400)]) }));
        expect(em(2)).toBe(100);
        expect(em(3)).toBe(400);
        expect(em(4)).toBe(800);
    });
    it('marco com 0,5 cresce como bônus: 3º x1,5, 5º 1,5 = x2,5', () => {
        const em = (n) => getPoderDiretoMultiplier(comEstagio([], n, { marcos: marcos([pd('mgeral', 0.5)]) }));
        expect(em(3)).toBe(1.5);
        expect(em(5)).toBe(2.5);
    });
    it('normalizarMarcos preserva a marca bonus e não a cria', () => {
        const [m] = normalizarMarcos([{ estagio: 2, efeitos: [pd('mgeral', 1.5, { bonus: true }), pd('mgeral', 2)] }]);
        expect(m.efeitos[0].bonus).toBe(true);
        expect('bonus' in m.efeitos[1]).toBe(false);
        expect(getPoderDiretoMultiplier(comEstagio([], 2, { marcos: [m] }))).toBe(3.5); // 2 exato + 1,5 de bônus
    });
});

describe('crescimento por contador', () => {
    const escala = { contadorId: 'c', fator: 0.5 };
    const comContador = (valorBase, n) => ficha([pd('mgeral', valorBase, { escalaContador: escala })], { contadores: [{ id: 'c', valor: n }] });
    it('nasce 0,5 e cresce 0,5 por marca: continua bônus (4 marcas: 2,5 = x3,5)', () => {
        expect(getPoderDiretoMultiplier(comContador(0.5, 0))).toBe(1.5);
        expect(getPoderDiretoMultiplier(comContador(0.5, 4))).toBe(3.5);
    });
    it('nasce exato (50) e cresce como exato: 50 + 0,5 x 4 = x52', () => expect(getPoderDiretoMultiplier(comContador(50, 4))).toBe(52));
    it('resolverEfeitosEntidade marca bonus só quando nasce abaixo de 1', () => {
        const contadores = [{ id: 'c', valor: 4 }];
        expect(resolverEfeitosEntidade(poder([pd('mgeral', 0.5, { escalaContador: escala })]), contadores).efeitos[0]).toMatchObject({ valor: '2.5', bonus: true });
        expect(escalarEfeitosPorContador([pd('mgeral', 2, { escalaContador: escala })], contadores)[0].bonus).toBeUndefined();
        expect(escalarEfeitosPorContador([pd('munico', 0.5, { escalaContador: escala })], contadores)[0].bonus).toBeUndefined();
    });
    it('Estágio e contador juntos mantêm a marca: 0,5 x3 = 1,5, +2 = 3,5 = x4,5', () => {
        const f = { ...comEstagio([pd('mgeral', 0.5, { escalaContador: escala })], 3), contadores: [{ id: 'c', valor: 4 }] };
        expect(getPoderDiretoMultiplier(f)).toBe(4.5);
    });
});

describe('quando, item, pacto e entropia', () => {
    it('quando em_combate: fora x1; dentro x50 (ou bônus)', () => {
        const efs = [pd('mgeral', 50, { quando: 'em_combate' }), pd('mabs', 0.5, { quando: 'em_combate' })];
        expect(mult(efs, { iniciativa: 0 })).toBe(1);
        expect(mult(efs, { iniciativa: 7 })).toBe(75);
    });
    const item = (extra) => ({ id: 1, nome: 'Anel', equipado: true, ...extra });
    it('item equipado conta (ativo + passivo somam no grupo); desequipado não', () => {
        const efs = { efeitos: [pd('mgeral', 50)], efeitosPassivos: [pd('mgeral', 10)] };
        expect(getPoderDiretoMultiplier({ inventario: [item(efs)] })).toBe(60);
        expect(getPoderDiretoMultiplier({ inventario: [item({ ...efs, equipado: false })] })).toBe(1);
    });
    it('pacto sincronizado conta; desligado não', () => {
        const ser = (ativo) => ({ seresSelados: [{ nome: 'Ser', ativo, efeitos: [pd('mformas', 50)] }] });
        expect(getPoderDiretoMultiplier(ser(true))).toBe(50);
        expect(getPoderDiretoMultiplier(ser(false))).toBe(1);
    });
    it('entropia ativa: 50 = x50; -2 = x-1; inativa x1', () => {
        const en = (valor, ativa = true) => ({ entropias: [{ id: 'a', nome: 'Caos', ativa, efeitos: [pd('mgeral', valor)] }] });
        expect(getPoderDiretoMultiplier(en(50))).toBe(50);
        expect(getPoderDiretoMultiplier(en(-2))).toBe(-1);
        expect(getPoderDiretoMultiplier(en(50, false))).toBe(1);
    });
    it('todas as origens somam no mesmo grupo: 50 + 10 + 5 + 2 + 0,5 = x67,5', () => {
        const f = {
            poderes: [poder([pd('mgeral', 50)])], inventario: [item({ efeitos: [pd('mgeral', 10)] })],
            seresSelados: [{ nome: 'Ser', ativo: true, efeitos: [pd('mgeral', 5)] }],
            entropias: [{ id: 'a', nome: 'Caos', ativa: true, efeitos: [pd('mgeral', 2), pd('mgeral', 0.5)] }],
        };
        expect(getPoderDiretoMultiplier(f)).toBe(67.5);
    });
});

describe('Nervos: Instinto cai pela metade do bônus', () => {
    const fichaNervos = { combate: { nervos: { Vilao: { dono: 'Vilao', n: 2 } } } };
    const metadeDe = (e) => enfraquecerInstinto({ tipoInstinto: 'superior' }, fichaNervos, { efeitos: [e], efeitosPassivos: [] }).efeitos[0];
    const valeDepois = (e) => mult([metadeDe(e)]);
    it('exato 20 = x20 vira x10,5', () => expect(valeDepois(pd('mgeral', 20))).toBe(10.5));
    it('bônus crescido (1,5 = +150%) vira metade: x1,75', () => expect(valeDepois(pd('mgeral', 1.5, { bonus: true }))).toBe(1.75));
    it('bônus digitado (0,5 = +50%) também cai pela metade: x1,25', () => expect(valeDepois(pd('mgeral', 0.5))).toBe(1.25));
});

describe('decomposição dos Ajustes bate com o resultado', () => {
    const atributos = Object.fromEntries(['vida', 'mana', 'aura', 'chakra', 'corpo', 'forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao']
        .map(k => [k, { base: 1e9 }]));
    it.each([
        ['exato + soma', [pd('mgeral', 50), pd('mgeral', 10)], 60],
        ['exato + bônus', [pd('mgeral', 50), pd('mgeral', 0.5), pd('mabs', 2)], 101],
        ['só bônus', [pd('mbase', 0.5)], 1.5],
        ['negativo', [pd('mformas', -2)], -1],
        ['bônus crescido', [pd('mgeral', 1.5, { bonus: true })], 2.5],
        ['neutro', [], 1],
    ])('%s', (_, efeitos, esperado) => {
        const f = { ...atributos, ...ficha(efeitos) };
        const d = decomporPoder(f, 1);
        expect(d.etapas.find(e => e.id === 'direto').valor).toBe(esperado);
        expect(d.produtoConfere).toBe(true);
        expect(d.poderExato).toBe(calcularPoderAtual(f, 1).poderExato);
    });
});
