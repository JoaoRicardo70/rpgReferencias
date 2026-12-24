import { describe, it, expect } from 'vitest';
import { taxaDeConversao, planejarConversao, converterEnergia } from './converterEnergia';
import { getTetoExibidoComFator, FATOR_EXIBICAO_VITAIS as F } from './vitals';

const vital = (atual) => ({ base: 100000000, atual });
const passiva = (...valores) => [{ nome: 'p', efeitos: valores.map(valor => ({ atributo: 'converter_energia', propriedade: 'base', valor })) }];
const ficha = (taxa = 100, extra = {}) => ({ passivas: passiva(taxa), mana: vital(100 * F), aura: vital(100 * F), chakra: vital(0), corpo: vital(100 * F), ...extra });
const pedido = (pontos, de = 'mana', para = 'chakra') => ({ de, para, pontos });

describe('taxaDeConversao', () => {
    it('vale o maior efeito, nao a soma', () => expect(taxaDeConversao({ passivas: passiva(30, 60, 40) })).toBe(60));
    it('limita a 100', () => expect(taxaDeConversao({ passivas: passiva(250) })).toBe(100));
    it('negativo, lixo, vazio e nulo: 0', () => {
        expect(taxaDeConversao({ passivas: passiva(-10) })).toBe(0);
        expect(taxaDeConversao({ passivas: passiva('x') })).toBe(0);
        expect(taxaDeConversao({})).toBe(0);
        expect(taxaDeConversao(null)).toBe(0);
    });
});

describe('converterEnergia', () => {
    it('pontos da tela viram escala gravada', () => {
        const f = ficha(100);
        const r = converterEnergia(f, pedido(30));
        expect(r).toMatchObject({ sai: 30 * F, entra: 30 * F, saiTela: 30, entraTela: 30 });
        expect(f.mana.atual).toBe(70 * F);
        expect(f.chakra.atual).toBe(30 * F);
    });
    it('50%: metade se perde; aceita texto do campo', () => {
        const f = ficha(50);
        converterEnergia(f, pedido('40'));
        expect(f.mana.atual).toBe(60 * F);
        expect(f.chakra.atual).toBe(20 * F);
    });
    it('nunca tira mais do que ha', () => {
        const f = ficha(100);
        const r = converterEnergia(f, pedido(999999));
        expect(r.sai).toBe(100 * F);
        expect(f.mana.atual).toBe(0);
    });
    it('so sai o que cabe, considerando a taxa', () => {
        const f = ficha(50);
        const t = getTetoExibidoComFator('chakra', f);
        f.chakra.atual = t - 10 * F;
        const r = converterEnergia(f, pedido(100));
        expect(r.sai).toBe(20 * F);
        expect(f.chakra.atual).toBe(t);
        expect(f.mana.atual).toBe(80 * F);
    });
    it('destino cheio ou acima do teto: recusa sem mexer', () => {
        const f = ficha(100);
        f.chakra.atual = getTetoExibidoComFator('chakra', f) * 2;
        const antes = JSON.stringify(f);
        expect(converterEnergia(f, pedido(10)).erro).toContain('cheia');
        expect(JSON.stringify(f)).toBe(antes);
    });
    it.each([
        ['mesma energia', pedido(10, 'mana', 'mana'), 'diferentes'],
        ['vida como origem', pedido(10, 'vida', 'mana'), 'diferentes'],
        ['sem argumentos', undefined, 'diferentes'],
        ['zero', pedido(0), 'Digite'],
        ['negativo', pedido(-5), 'Digite'],
        ['fracao menor que 1', pedido(0.5), 'Digite'],
        ['texto', pedido('abc'), 'Digite'],
        ['vazio', pedido(''), 'Digite'],
        ['NaN', pedido(NaN), 'Digite'],
    ])('invalido: %s', (_, p, erro) => {
        const f = ficha(100);
        const antes = JSON.stringify(f);
        expect(converterEnergia(f, p).erro).toContain(erro);
        expect(JSON.stringify(f)).toBe(antes);
    });
    it('Infinity converte so o que existe, sem NaN', () => {
        const f = ficha(100);
        converterEnergia(f, pedido(Infinity));
        expect(f.mana.atual).toBe(0);
        expect(f.chakra.atual).toBe(100 * F);
    });
    it('origem negativa ou ausente: recusa, sem NaN', () => {
        const f = ficha(100);
        f.mana.atual = -50;
        expect(converterEnergia(f, pedido(10)).erro).toContain('Não resta');
        f.mana = {};
        expect(converterEnergia(f, pedido(10)).erro).toContain('Não resta');
        delete f.mana;
        expect(converterEnergia(f, pedido(10)).erro).toContain('não tem');
    });
    it('sem o efeito recusa', () => expect(planejarConversao(ficha(0), pedido(1)).erro).toContain('não converte'));
    it('origem bloqueada nao converte', () => {
        const f = ficha(100, { combate: { bloqueios: [{ id: 'b', nome: 'Selo', turnos: 2, restam: 3, energias: ['mana'] }] } });
        const antes = JSON.stringify(f);
        const r = converterEnergia(f, pedido(10));
        expect(r.erro).toMatch(/bloquead/);
        expect(JSON.stringify(f)).toBe(antes);
    });
});
