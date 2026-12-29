import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import FeedCombate from './FeedCombate';
import useStore from '../../stores/useStore';

// QA - avisosEnergia no Feed: só o Mestre e quem distingue as energias leem.
vi.mock('../../services/firebase-sync');

const VISIVEL = 'Vantagem de energia: Aura contra Mana (+25%)';
const OCULTA = 'Desvantagem de energia: Aura contra Chakra (−25%)';
const ficha = (extra = {}) => ({ iniciativa: 10, poderes: [], passivas: [], inventario: [], condicoes: [], ...extra });
const com = (...atributos) => ficha({ poderes: [{ id: 'o', nome: 'Olho', ativa: true, efeitos: atributos.map(atributo => ({ atributo, propriedade: 'base', valor: 1 })) }] });
const avisos = () => [{ texto: VISIVEL }, { texto: OCULTA, oculta: true }];
const sistema = (extra = {}) => ({ tipo: 'sistema', nome: 'SISTEMA', texto: 'Goblin sofreu o golpe', textoMestre: 'conta secreta 1250', avisosEnergia: avisos(), ts: 1, ...extra });
const dano = (extra = {}) => ({ tipo: 'dano', nome: 'Heroi', dano: 1000, atributosUsados: 'Forca', alvoNome: 'Goblin', alvoSobreviveu: true, textoReducao: `conta ${VISIVEL}`, avisosEnergia: avisos(), ts: 2, ...extra });
const area = () => dano({ alvoNome: undefined, alvosAplicados: ['Goblin', 'Vilao'], areaEf: 2, avisosEnergia: [{ texto: `Goblin: ${VISIVEL}` }, { texto: `Vilao: ${OCULTA}`, oculta: true }], ts: 3 });

function texto(feed, { minhaFicha = ficha(), isMestre = false, meuNome = 'Aliado', cenario = { ativa: 'default' }, personagens = {} } = {}) {
    useStore.setState({ meuNome, isMestre, minhaFicha, feedCombate: feed, cenario, personagens });
    return render(<FeedCombate />).container.textContent;
}
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false }); });

describe.each([['sistema', () => sistema()], ['dano alvo único', () => dano()], ['dano em área', () => area()]])('entrada %s', (_, entrada) => {
    it('Mestre lê os dois', () => {
        const t = texto([entrada()], { isMestre: true });
        expect(t).toContain(VISIVEL);
        expect(t).toContain(OCULTA);
    });
    it('jogador comum não lê nada de energia', () => {
        const t = texto([entrada()]);
        expect(t).not.toMatch(/energia|🔋|1250/i);
    });
    it('identificar_energia: só o visível', () => {
        const t = texto([entrada()], { minhaFicha: com('identificar_energia') });
        expect(t).toContain(VISIVEL);
        expect(t).not.toContain(OCULTA);
    });
    it('ver_energia_escondida: só o escondido', () => {
        const t = texto([entrada()], { minhaFicha: com('ver_energia_escondida') });
        expect(t).toContain(OCULTA);
        expect(t).not.toContain(VISIVEL);
    });
    it('os dois efeitos: tudo', () => {
        const t = texto([entrada()], { minhaFicha: com('identificar_energia', 'ver_energia_escondida') });
        expect(t).toContain(VISIVEL);
        expect(t).toContain(OCULTA);
    });
});

describe('formatos', () => {
    it('avisosEnergia como objeto do Firebase, com buraco', () => {
        const t = texto([sistema({ avisosEnergia: { 0: { texto: VISIVEL }, 2: { texto: OCULTA, oculta: true } } })], { isMestre: true });
        expect(t).toContain(VISIVEL);
        expect(t).toContain(OCULTA);
    });
    it.each([[undefined], [null], [[]], [{}], [[null, { texto: '' }]]])('entrada antiga ou vazia (%j) não quebra', (avisosEnergia) => {
        const t = texto([sistema({ avisosEnergia }), dano({ avisosEnergia })], { isMestre: true });
        expect(t).toContain('Goblin sofreu o golpe');
        expect(t).not.toContain('🔋');
    });
    it('técnica desligada não identifica', () => {
        const f = com('identificar_energia');
        f.poderes[0].ativa = false;
        expect(texto([sistema()], { minhaFicha: f })).not.toContain('🔋');
    });
});

describe('quem está Cego ou sob ilusão', () => {
    const nomes = { Goblin: ficha(), Vilao: ficha(), Heroi: ficha(), Aliado: ficha() };
    it('Cego com identificar_energia lê o aviso sem o nome', () => {
        const f = com('identificar_energia');
        f.condicoes = [{ id: 'cego', stacks: 1 }];
        const t = texto([area()], { minhaFicha: f, personagens: nomes });
        expect(t).toContain(`vulto: ${VISIVEL}`);
        expect(t).not.toContain('Goblin');
    });
    it('escondido por ilusão vira "alguém" no aviso', () => {
        const ilusao = { id: 'i1', usuario: 'Mestre1', poderId: 'p1', poderNome: 'Miragem', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1,
            alvos: [{ nome: 'Aliado', estado: 'oculta', cd: 10 }], mapa: { e1: { id: 'e1', tipo: 'esconder', quem: 'Goblin', cena: 'default', criadoEm: 1 } } };
        const t = texto([sistema({ texto: 'algo', textoMestre: '', avisosEnergia: [{ texto: `Goblin: ${VISIVEL}` }] })], {
            minhaFicha: com('identificar_energia'), cenario: { ativa: 'default', ilusoes: { i1: ilusao } },
            personagens: { ...nomes, Mestre1: ficha({ poderes: [{ id: 'p1', ativa: true }] }) },
        });
        expect(t).not.toContain('Goblin');
    });
});
