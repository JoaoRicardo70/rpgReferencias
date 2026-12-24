import { describe, it, expect, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { alcanceDeSentir, sentePresenca, presencasSentidas, estaSeEscondendo } from './sentirPresenca';
import { motivoDeNaoPerceber } from './arremessoAutomatico';
import { ATRIBUTOS_AGRUPADOS, getPropriedadesDoAtributo } from './efeitos-constants';
import { ATRIBUTOS_COM_QUANDO as COM_QUANDO } from './efeitosCondicionais';

const cenario = { ativa: 'c1', lista: { c1: { escala: 1.5 } } };
const ef = (valor, quando) => ({ atributo: 'sentir_presenca', propriedade: 'base', valor, ...(quando ? { quando } : {}) });
const ficha = (x, y, extra = {}) => ({ bio: {}, posicao: { x, y, z: 0, cenaId: 'c1' }, vida: { atual: 10 }, poderes: [], ...extra });
const sensor = (valor = 5, x = 0, y = 0, extra = {}) => ficha(x, y, { passivas: [{ nome: 'En', efeitos: [ef(valor)] }], ...extra });
const cond = (...ids) => ({ condicoes: ids.map(id => ({ id, stacks: 1 })) });

beforeEach(() => { useStore.setState({ cenario, personagens: {}, minhaFicha: {}, meuNome: '' }); });

describe('alcanceDeSentir', () => {
    it('sem efeito ou ficha invalida = 0', () => {
        expect(alcanceDeSentir(null)).toBe(0);
        expect(alcanceDeSentir(ficha(0, 0))).toBe(0);
    });
    it('vale o maior, arredondado para baixo, nunca negativo', () => {
        expect(alcanceDeSentir(ficha(0, 0, { passivas: [{ efeitos: [ef(3)] }, { efeitos: [ef(7.9)] }, { efeitos: [ef(2)] }] }))).toBe(7);
        expect(alcanceDeSentir(sensor(-4))).toBe(0);
        expect(alcanceDeSentir(sensor('abc'))).toBe(0);
    });
    it('respeita a condicao "quando"', () => {
        const f = ficha(0, 0, { passivas: [{ efeitos: [ef(6, 'em_combate')] }] });
        expect(alcanceDeSentir(f)).toBe(0);
        expect(alcanceDeSentir({ ...f, iniciativa: 10 })).toBe(6);
    });
    it('Poder desligado nao conta', () => {
        expect(alcanceDeSentir(ficha(0, 0, { poderes: [{ id: 1, nome: 'En', ativa: false, efeitos: [ef(5)], efeitosPassivos: [] }] }))).toBe(0);
    });
    it('cadastro do atributo', () => {
        expect(ATRIBUTOS_AGRUPADOS.some(g => g.options.includes('sentir_presenca'))).toBe(true);
        expect(getPropriedadesDoAtributo('sentir_presenca').map(p => (typeof p === 'string' ? p : p.value || p.id))).toEqual(['base']);
        expect(COM_QUANDO).toContain('sentir_presenca');
    });
});

describe('sentePresenca', () => {
    it('dentro, na borda e fora do alcance', () => {
        expect(sentePresenca(sensor(5), ficha(5, 5), cenario)).toBe(true);
        expect(sentePresenca(sensor(5), ficha(6, 0), cenario)).toBe(false);
    });
    it('altura conta em casas pela escala', () => {
        const alto = (z) => ficha(0, 0, { posicao: { x: 0, y: 0, z, cenaId: 'c1' } });
        expect(sentePresenca(sensor(2), alto(3), cenario)).toBe(true);
        expect(sentePresenca(sensor(2), alto(4.5), cenario)).toBe(false);
    });
    it('cena diferente, sem posicao, a propria ficha e sem efeito', () => {
        const s = sensor(9);
        expect(sentePresenca(s, ficha(1, 1, { posicao: { x: 1, y: 1, cenaId: 'c2' } }), cenario)).toBe(false);
        expect(sentePresenca(s, { bio: {} }, cenario)).toBe(false);
        expect(sentePresenca(s, s, cenario)).toBe(false);
        expect(sentePresenca(ficha(0, 0), ficha(1, 1), cenario)).toBe(false);
        expect(sentePresenca(s, null, cenario)).toBe(false);
    });
    it('usa o cenario da mesa quando nao recebe um', () => {
        useStore.setState({ cenario: { ativa: 'c2' } });
        expect(sentePresenca(sensor(9), ficha(1, 1))).toBe(false);
    });
    const planos = () => {
        const dono = ficha(0, 9, { poderes: [{ id: 'e1', nome: 'Alma', ativa: true, expansaoAtiva: { plano: 'k1' } }] });
        const preso = ficha(1, 0, { combate: { planoExpansao: { chave: 'k1' } }, condicoes: cond('escondido').condicoes });
        return { Vilao: dono, Heroi: sensor(5), Goblin: preso };
    };
    it('presencasSentidas: quem esta em outro plano nao e sentido', () => {
        expect(presencasSentidas(['Heroi'], planos(), cenario)).toEqual([]);
    });
    it('sentePresenca: quem esta em outro plano nao e sentido (promessa do cabecalho)', () => {
        const f = planos();
        useStore.setState({ personagens: f });
        expect(sentePresenca(f.Heroi, f.Goblin, cenario)).toBe(false);
    });
});

describe('presencasSentidas', () => {
    it('so escondido, invisivel ou oculto; oculto e soMestre', () => {
        const fichas = { Heroi: sensor(5), Goblin: ficha(1, 0, cond('escondido')), Vilao: ficha(2, 0, cond('invisivel')), Aliado: ficha(1, 1), Oculto: ficha(3, 0, cond('escondido')) };
        expect(presencasSentidas(['Heroi'], fichas, cenario, ['Oculto'])).toEqual([
            { quemSente: 'Heroi', sentido: 'Goblin', soMestre: false },
            { quemSente: 'Heroi', sentido: 'Vilao', soMestre: false },
            { quemSente: 'Heroi', sentido: 'Oculto', soMestre: true },
        ]);
        expect(estaSeEscondendo(fichas.Aliado)).toBe(false);
    });
    it('derrotado (sensor ou sentido) nao conta', () => {
        const g = ficha(1, 0, { ...cond('escondido'), vida: { atual: 0 } });
        expect(presencasSentidas(['Heroi'], { Heroi: sensor(5), Goblin: g }, cenario)).toEqual([]);
        expect(presencasSentidas(['Heroi'], { Heroi: sensor(5, 0, 0, { vida: { atual: 0 } }), Goblin: ficha(1, 0, cond('escondido')) }, cenario)).toEqual([]);
    });
});

describe('motivoDeNaoPerceber com Sentir Presenca', () => {
    const atacante = (extra = {}) => ficha(2, 0, extra);
    it('cego que sente percebe', () => {
        expect(motivoDeNaoPerceber(atacante(), sensor(5, 0, 0, cond('cego')))).toBe('');
        expect(motivoDeNaoPerceber(atacante(), ficha(0, 0, cond('cego')))).toBe('Cego');
    });
    it('escondido e invisivel dentro do alcance nao pegam desprevenido', () => {
        expect(motivoDeNaoPerceber(atacante(cond('escondido')), sensor(5))).toBe('');
        expect(motivoDeNaoPerceber(atacante(cond('invisivel')), sensor(5))).toBe('');
    });
    it('fora do alcance volta a valer', () => {
        expect(motivoDeNaoPerceber(atacante(cond('invisivel')), sensor(1))).toBe('Atacante invisível');
        expect(motivoDeNaoPerceber(atacante(cond('escondido')), sensor(1))).toBe('Atacante escondido');
        expect(motivoDeNaoPerceber(atacante(), sensor(1, 0, 0, cond('cego')))).toBe('Cego');
    });
    it('Surpreso continua surpreso', () => {
        expect(motivoDeNaoPerceber(atacante(), sensor(9, 0, 0, cond('surpreso')))).toBe('Surpreso');
    });
    it('cena diferente nao ajuda', () => {
        useStore.setState({ cenario: { ativa: 'c2' } });
        expect(motivoDeNaoPerceber(atacante(), sensor(5, 0, 0, cond('cego')))).toBe('Cego');
    });
});
