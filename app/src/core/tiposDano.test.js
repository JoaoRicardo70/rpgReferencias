import { describe, it, expect } from 'vitest';
import { juntarTiposDano, naturezaDaReducao, ehGolpeSemFisico, normalizarTiposDano } from './tiposDano.js';
import { getPassosReducaoDano, aplicarReducoesSequenciais, passosDoCenario, alternarAlvoReducao } from './reducaoDano.js';
import { reduzirDanoNoAlvo } from './alvoCombate.js';
import { calcularDanoRapido } from './danoRapido.js';

const reducao = (nome, percentual, elementos, extra = {}) => ({ id: nome, nome, percentual, elementos, tipo: 'passiva', ...extra });
const tanque = {
    reducoesDano: [
        reducao('Placas', 40, ['dano:cortante']),
        reducao('Couro', 20, ['dano:perfurante']),
        reducao('Rigidez', -30, ['dano:contundente']),
    ]
};
const passam = (ficha, tipos, elemento = '', dano = 1000) => aplicarReducoesSequenciais(dano, getPassosReducaoDano(ficha, elemento, undefined, '', tipos)).final;
const alvo = (ficha) => ({ isPersonagem: true, nome: 'Ana', ficha });

describe('Tipos de Dano', () => {
    it('junta os tipos das fontes com os marcados, sem repetir e ignorando desconhecidos', () => {
        expect(juntarTiposDano([{ tiposDano: ['cortante', 'x'] }, null, { tiposDano: ['magico'] }], ['cortante'])).toEqual(['cortante', 'magico']);
        expect(normalizarTiposDano('cortante')).toEqual([]);
    });

    it('cada Redução mira no seu tipo; negativo é fraqueza', () => {
        expect(passam(tanque, ['cortante'])).toBe(600);
        expect(passam(tanque, ['perfurante'])).toBe(800);
        expect(passam(tanque, ['contundente'])).toBe(1300);
        expect(passam(tanque, [])).toBe(1000);
    });

    it('golpe com dois tipos: o dano não é dividido e vale tudo que combinar', () => {
        expect(passam(tanque, ['cortante', 'perfurante'])).toBe(480);
        const f = { reducoesDano: [reducao('Fogo', 50, ['fogo']), reducao('Corte', 50, ['dano:cortante'])] };
        expect(passam(f, ['cortante'], 'fogo')).toBe(250);
    });

    it('uma mesma Redução com vários alvos aplica uma vez só', () => {
        const f = { reducoesDano: [reducao('Dupla', 50, ['dano:cortante', 'dano:perfurante'])] };
        expect(passam(f, ['cortante', 'perfurante'])).toBe(500);
    });

    it('natureza deduzida dos alvos, ou a escolhida', () => {
        expect(naturezaDaReducao({}, ['fisico', 'dano:cortante'])).toBe('fisica');
        expect(naturezaDaReducao({}, ['fogo', 'dano:magico', 'pol:yin'])).toBe('energetica');
        expect(naturezaDaReducao({}, ['todos'])).toBe('outra');
        expect(naturezaDaReducao({}, ['fisico', 'fogo'])).toBe('outra');
        expect(naturezaDaReducao({ natureza: 'fisica' }, ['todos'])).toBe('fisica');
    });

    it('Lacerante atravessa defesas físicas, mas não fraquezas nem as outras', () => {
        const f = { reducoesDano: [reducao('Armadura', 50, ['todos'], { natureza: 'fisica' }), reducao('Barreira', 20, ['todos'], { natureza: 'energetica' }), reducao('Rigidez', -50, ['todos'], { natureza: 'fisica' })] };
        const passos = getPassosReducaoDano(f, '', undefined, '', ['lacerante']);
        expect(passos.atravessadas).toEqual(['Armadura']);
        expect(aplicarReducoesSequenciais(1000, passos).final).toBe(1200);
    });

    it('Necrótico atravessa energéticas: reduções, imunidade e Domínio; não as físicas', () => {
        const f = { reducoesDano: [reducao('Barreira', 50, ['fogo'])], afinidades: { imunidades: ['fogo'] } };
        expect(passam(f, [], 'fogo')).toBe(0);
        expect(passam(f, ['necrotico'], 'fogo')).toBe(1000);
        const r = reduzirDanoNoAlvo(alvo(f), 1000, 'fogo', { nivelDefensorOverride: 10, tiposDano: ['necrotico'] });
        expect(r.final).toBe(1000);
        expect(r.texto).toContain('Necrótico atravessou');
        expect(passam({ reducoesDano: [reducao('Armadura', 50, ['dano:necrotico'], { natureza: 'fisica' })] }, ['necrotico'])).toBe(500);
    });

    it('redução vinda de efeito usa a natureza guardada pelo nome', () => {
        const f = { passivas: [{ efeitos: [{ atributo: 'reducao_dano', valor: 30, nome: 'Guarda' }] }] };
        expect(passam(f, ['lacerante'])).toBe(700);
        expect(passam({ ...f, naturezaReducoes: { guarda: 'fisica' } }, ['lacerante'])).toBe(1000);
    });

    it('golpe só Mágico sem elemento não conta como físico', () => {
        const f = { reducoesDano: [reducao('Casca', 50, ['fisico'])] };
        expect(ehGolpeSemFisico(['magico'])).toBe(true);
        expect(passam(f, [])).toBe(500);
        expect(passam(f, ['cortante', 'magico'])).toBe(500);
        expect(passam(f, ['magico'])).toBe(1000);
    });

    it('alvo de tipo convive com elementos na mesma habilidade', () => {
        expect(alternarAlvoReducao(['fogo'], 'dano:cortante', true)).toEqual(['fogo', 'dano:cortante']);
    });
});

describe('Cenário e circunstância', () => {
    const cenario = { ativa: 'c1', lista: { c1: { modificadoresDano: [{ id: 'a', nome: 'Chuva', alvo: 'Raio', bonus: 25 }, { id: 'b', nome: 'Chuva', alvo: 'Fogo', bonus: -25 }, { id: 'c', nome: 'Desligado', alvo: 'todos', bonus: 100, ligado: false }] } } };
    const com = (elemento, extra = {}) => aplicarReducoesSequenciais(1000, passosDoCenario(cenario, { elemento, ...extra })).final;

    it('positivo causa mais, negativo menos, desligado não vale', () => {
        expect(com('raio')).toBe(1250);
        expect(com('fogo')).toBe(750);
        expect(com('')).toBe(1000);
    });

    it('ajuste do golpe entra como circunstância', () => {
        expect(com('', { ajuste: -50 })).toBe(500);
    });

    it('vale no golpe e no Dano Rápido; Dano Verdadeiro ignora', () => {
        expect(reduzirDanoNoAlvo(alvo({}), 1000, 'raio', { cenario }).final).toBe(1250);
        expect(reduzirDanoNoAlvo(alvo({}), 1000, 'raio', { cenario, verdadeiro: true }).final).toBe(1000);
        expect(calcularDanoRapido({ alvo: { nome: 'Ana', ficha: {} }, fichaDoAlvo: {}, dano: 1000, elemento: 'raio', cenario }).valor).toBe(1250);
    });
});
