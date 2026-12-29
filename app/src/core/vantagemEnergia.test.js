import { describe, it, expect } from 'vitest';
import { avisoDeEnergia, avisosDeEnergiaVisiveis, energiasDoAlvo, energiaDoEscudo, passosDaVantagemDeEnergia, relacaoDeEnergia, VALIDADE_ESCUDO_MS } from './vantagemEnergia.js';
import { reduzirDanoNoAlvo } from './alvoCombate.js';
import { calcularDanoRapido } from './danoRapido.js';
import { restaurarAcoes } from './acoes.js';

const forma = (energia, extra = {}) => ({ id: energia, nome: 'Manto', ativa: true, custoPorTurno: { energia, valor: 5, modo: 'fixo' }, ...extra });
const com = (...poderes) => ({ poderes, vida: { atual: 1000 } });
const escudo = (energia, ts = Date.now()) => ({ combate: { escudoEnergia: { energia, ts } } });
const alvo = (ficha) => ({ nome: 'Goblin', personagemNome: 'Goblin', isPersonagem: true, ficha });

describe('ciclo Aura > Mana > Chakra > Aura', () => {
    it.each([
        [['aura'], ['mana'], 1], [['mana'], ['chakra'], 1], [['chakra'], ['aura'], 1],
        [['mana'], ['aura'], -1], [['chakra'], ['mana'], -1], [['aura'], ['chakra'], -1],
        [['aura'], ['aura'], 0], [['corpo'], ['mana'], 0], [[], ['mana'], 0], [undefined, ['mana'], 0], [null, ['mana'], 0],
        [['mana', 'aura', 'chakra'], ['mana'], 0], [['aura', 'corpo'], ['mana'], 1],
        [['aura', 'mana'], ['chakra'], 0], [['aura', 'mana'], ['mana'], 1],
    ])('%j contra %j = %i', (g, a, r) => expect(relacaoDeEnergia(g, a)).toBe(r));
});

describe('energia do alvo', () => {
    it('Poderes ligados com custo; desligados, de golpe, de uso direto e bloqueados não', () => {
        expect(energiasDoAlvo(com(forma('mana')))).toEqual(['mana']);
        expect(energiasDoAlvo(com({ id: 'x', ativa: true, custoPercentual: 10, energiaCombustao: 'aura' }))).toEqual(['aura']);
        expect(energiasDoAlvo(com(forma('mana', { ativa: false }), forma('aura', { uso: 'ataque' }), forma('chakra', { uso: 'direto' })))).toEqual([]);
        expect(energiasDoAlvo(com({ id: 'x', ativa: true, vertente: 'Elemental', custoPercentual: 10 }))).toEqual([]);
        expect(energiasDoAlvo(null)).toEqual([]);
    });
    it('o Escudo declarado vale no lugar, até o próximo turno ou o prazo', () => {
        const f = { ...com(forma('mana')), ...escudo('chakra') };
        expect(energiasDoAlvo(f)).toEqual(['chakra']);
        expect(energiasDoAlvo({ ...f, ...escudo('poder') })).toEqual([]);
        expect(energiaDoEscudo(escudo('aura', Date.now() - VALIDADE_ESCUDO_MS - 1))).toBe('');
        restaurarAcoes(f);
        expect(energiasDoAlvo(f)).toEqual(['mana']);
    });
});

describe('dano', () => {
    it('25% a mais ou a menos, igual no Ataque e no Dano Rápido', () => {
        const ficha = com(forma('mana'));
        const rapido = (energias) => calcularDanoRapido({ alvo: { nome: 'Goblin', ficha }, fichaDoAlvo: ficha, dano: 1000, energias, cenario: {} }).valor;
        [[['aura'], 1250], [['chakra'], 750], [['corpo'], 1000], [undefined, 1000]].forEach(([energias, valor]) => {
            expect(reduzirDanoNoAlvo(alvo(ficha), 1000, '', { energias, cenario: {} }).final).toBe(valor);
            expect(rapido(energias)).toBe(valor);
        });
        expect(reduzirDanoNoAlvo(alvo(ficha), 1000, '', { energias: ['aura'], verdadeiro: true }).final).toBe(1000);
    });
    it('o Mestre muda a porcentagem ou desliga', () => {
        const passo = (vantagensElementais) => passosDaVantagemDeEnergia({ energias: ['aura'], fichaAlvo: com(forma('mana')), cenario: { vantagensElementais } });
        expect(passo({ energia: 40 })[0]).toMatchObject({ nome: 'Vantagem de energia: Aura contra Mana', percentual: -40 });
        expect(passo({ energia: 0 })).toEqual([]);
        expect(passo({ ligado: false })).toEqual([]);
    });
    it('só o Mestre e quem distingue as energias leem o aviso', () => {
        const aviso = (oculta, f = com(forma('mana'))) => avisoDeEnergia(passosDaVantagemDeEnergia({ energias: ['aura'], fichaAlvo: f, oculta }));
        const quem = (atributo) => ({ passivas: [], poderes: [{ id: 'o', nome: 'Olho', ativa: true, efeitos: [{ atributo, propriedade: 'base', valor: 1 }] }] });
        const texto = 'Vantagem de energia: Aura contra Mana (+25%)';
        expect(aviso()).toEqual({ texto });
        expect(avisosDeEnergiaVisiveis([aviso()], {}, true)).toEqual([texto]);
        expect(avisosDeEnergiaVisiveis([aviso()], {})).toEqual([]);
        expect(avisosDeEnergiaVisiveis([aviso()], quem('identificar_tipo_ataque'))).toEqual([]);
        expect(avisosDeEnergiaVisiveis({ 0: aviso() }, quem('identificar_energia'))).toEqual([texto]);
        // Escondida no golpe, ou de Habilidade secreta do alvo: só quem enxerga as escondidas.
        [aviso(true), aviso(false, com(forma('mana', { secreta: true })))].forEach((a) => {
            expect(a.oculta).toBe(true);
            expect(avisosDeEnergiaVisiveis([a], quem('identificar_energia'))).toEqual([]);
            expect(avisosDeEnergiaVisiveis([a], quem('ver_energia_escondida'))).toEqual([texto]);
        });
        expect(avisosDeEnergiaVisiveis(undefined, null)).toEqual([]);
        expect(avisoDeEnergia([])).toBeNull();
    });
});
