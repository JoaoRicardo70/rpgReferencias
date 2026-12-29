import { describe, it, expect, beforeEach } from 'vitest';
import { reduzirDanoNoAlvo } from './alvoCombate';
import { calcularDanoRapido } from './danoRapido';
import useStore from '../stores/useStore';

// QA - Vantagem elemental dentro do cálculo de dano (reduzirDanoNoAlvo e calcularDanoRapido).

const base = useStore.getState();
const vital = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b });
const ficha = (extra = {}) => ({ vida: vital(1000000000), mana: vital(1000), aura: vital(1000), chakra: vital(1000), corpo: vital(1000), forca: { base: 1 }, poderes: [], inventario: [], passivas: [], divisores: {}, ...extra });
const marca = (elemento, onde = 'si') => ({ id: elemento + onde, nome: 'Goblin', elemento, onde });
const cena = (marcas, extra = {}) => ({ vantagensElementais: { marcas, ...extra } });
const alvo = (f = ficha()) => ({ isPersonagem: true, nome: 'Goblin', ficha: f });
const red = (f, el, opcoes = {}) => reduzirDanoNoAlvo(alvo(f || ficha()), 1000, el, opcoes);
const rapido = (el, extra = {}) => { const f = extra.f || ficha(); return calcularDanoRapido({ alvo: { nome: 'Goblin', ficha: f }, fichaDoAlvo: f, dano: 1000, elemento: el, divisorMesa: 1, pontosVida: 0, ...extra }); };

beforeEach(() => useStore.setState(base, true));

describe('reduzirDanoNoAlvo', () => {
    it('aplica UMA vez (+50 e -50)', () => {
        const forte = red(null, 'fogo', { cenario: cena([marca('vento')]) });
        expect(forte.final).toBe(1500);
        expect(forte.detalhe).toHaveLength(1);
        expect(red(null, 'fogo', { cenario: cena([marca('agua')]) }).final).toBe(500);
    });
    it('sem cenario na chamada, usa o da mesa (marcas e desligado)', () => {
        useStore.setState({ cenario: cena([marca('vento')]) });
        expect(red(null, 'fogo').final).toBe(1500);
        useStore.setState({ cenario: cena([marca('vento')], { ligado: false }) });
        expect(red(null, 'fogo').final).toBe(1000);
    });
    it('Dano Verdadeiro ignora', () => {
        expect(red(null, 'fogo', { verdadeiro: true, cenario: cena([marca('agua')]) }).final).toBe(1000);
    });
    it('nivelInteracao manda no desconto', () => {
        expect(red(null, 'fogo', { nivelInteracao: 2, cenario: cena([marca('agua')]) }).final).toBe(750);
    });
    it('Resistência ao elemento base vale contra o Verdadeiro, somada em sequência à vantagem', () => {
        const f = ficha({ reducoesDano: [{ id: 'r', nome: 'Couro', percentual: 20, elementos: ['fogo'], tipo: 'passiva' }] });
        expect(red(f, 'fogo verdadeiro', { cenario: cena([marca('vento')]) }).final).toBe(1200);
    });
    it('alvo que não é personagem ou ficha vazia não quebra', () => {
        expect(reduzirDanoNoAlvo(null, 1000, 'fogo', {}).final).toBe(1000);
        expect(reduzirDanoNoAlvo({ isPersonagem: true, nome: 'Goblin', ficha: {} }, 1000, 'fogo', { cenario: cena([marca('vento')]) }).final).toBe(1500);
    });
});

describe('calcularDanoRapido', () => {
    it('aplica UMA vez', () => {
        const r = rapido('fogo', { cenario: cena([marca('vento')]) });
        expect(r.valorBruto).toBe(1000);
        expect(r.valor).toBe(1500);
        expect(rapido('fogo', { cenario: cena([marca('agua', 'volta')]) }).valor).toBe(750);
    });
    it('neutro, desligado e Verdadeiro não mudam', () => {
        expect(rapido('fisico', { cenario: cena([marca('vento')]) }).valor).toBe(1000);
        expect(rapido('fogo', { cenario: cena([marca('vento')], { ligado: false }) }).valor).toBe(1000);
        expect(rapido('fogo', { verdadeiro: true, cenario: cena([marca('vento')]) }).valor).toBe(1000);
    });
    it('sem Domínio digitado usa o da ficha de quem golpeou; o digitado prevalece', () => {
        const atacante = { nome: 'Vilao', ficha: ficha({ dominios: { Fogo: { nivel: 2 } } }) };
        const c = cena([marca('agua')]);
        expect(rapido('fogo', { cenario: c, atacante }).valor).toBe(750);
        expect(rapido('fogo', { cenario: c, atacante, nivelDominioAtacante: 3 }).valor).toBe(875);
    });
});
