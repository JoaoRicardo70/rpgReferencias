import { describe, it, expect } from 'vitest';
import { normalizarEscopoDoCusto, reducaoCustoDoGolpe, textoEscopoDoCusto, GRUPOS_ALVO_CUSTO } from './reducaoCustoEscopo';
import { getBuffs } from './attributes';
import { calcularDano } from './engine';
import { custoBrutoDeEnergia } from './custoPoder';
import { montarHabilidadesDoGolpe } from './configGolpe';
import { normalizarPoder } from './sextaFeiraCriacao';
import { resumirEfeitoParaCartao } from './efeitoResumo';

const vital = (base, atual) => ({ base, nome: 'v', atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
const ficha = (efeitos = [], extra = {}) => ({
    forca: vital(100), destreza: vital(80), inteligencia: vital(100), vida: vital(1000), corpo: vital(500),
    mana: vital(1000, 1e9), aura: vital(1000, 1e9), chakra: vital(1000, 1e9),
    dano: { base: 0, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mPotencial: 1, mUnico: '1.0' },
    poderes: efeitos.length ? [{ id: 'p', nome: 'Passiva', ativa: false, efeitos: [], efeitosPassivos: efeitos }] : [],
    inventario: [], ataquesElementais: [], bio: {}, combate: {}, ...extra,
});
const red = (valor, escopo, atributo = 'todas_energias') => ({ nome: 'R', atributo, propriedade: 'reducaocusto', valor, ...(escopo ? { escopo } : {}) });
const tecnica = (elemento, extra = {}) => ({ id: 'h', nome: 'Tec', dadosQtd: 2, dadosFaces: 6, custoPercentual: 20, statusUsados: ['forca'], energiaCombustao: 'mana', efeitos: [], vertente: 'magia', elemento, ...extra });
const golpe = (f, habs) => calcularDano({ minhaFicha: f, configArma: { statusUsados: ['forca'], energiaCombustao: 'mana', percEnergia: 0 }, configHabilidades: habs, itensEquipados: [] });
const dreno = (f, habs) => { const r = golpe(f, habs); if (r.erro) throw new Error(r.erro); return r.drenos.reduce((t, d) => t + d.valor, 0); };

describe('normalizarEscopoDoCusto / GRUPOS_ALVO_CUSTO', () => {
    it.each([['', ''], [null, ''], [undefined, ''], ['todos', ''], ['pol:yin', 'pol:yin'], ['POL:YANG', 'pol:yang'], ['Fogo', 'fogo'], ['Trevas', 'trevas'], ['cat:elementos-basicos', 'cat:elementos-basicos']])('%j -> %j', (a, b) => expect(normalizarEscopoDoCusto(a)).toBe(b));
    it.each(['tipo:projetil', 'tipo:golpe', 'dano:cortante', 'pol:nada', 'cat:nada', 'yin', 'ataque', 'banana'])('%s é recusado', (v) => expect(normalizarEscopoDoCusto(v)).toBeNull());
    it('o seletor só tem escopos aceitos, sem Tipo de ataque nem Tipo de Dano', () => {
        const ids = GRUPOS_ALVO_CUSTO.flatMap(g => g.itens.map(i => i.id));
        expect(ids.length).toBeGreaterThan(0);
        ids.forEach(id => expect(normalizarEscopoDoCusto(id)).toBe(id));
        expect(GRUPOS_ALVO_CUSTO.map(g => g.titulo)).not.toContain('Tipo de ataque');
        expect(GRUPOS_ALVO_CUSTO.map(g => g.titulo)).not.toContain('Tipo de Dano');
    });
});

describe('reducaoCustoDoGolpe', () => {
    const buffs = { reducaoCustoEscopo: [{ escopo: 'pol:yin', valor: 25 }, { escopo: 'trevas', valor: 10 }, { escopo: 'pol:yang', valor: 40 }, { escopo: 'cat:elementos-basicos', valor: 5 }] };
    it('soma as que combinam com o elemento', () => {
        expect(reducaoCustoDoGolpe(buffs, { elemento: 'Trevas' })).toBe(35);
        expect(reducaoCustoDoGolpe(buffs, { elemento: 'Fogo' })).toBe(30);
        expect(reducaoCustoDoGolpe(buffs, { elemento: 'Luz' })).toBe(40);
    });
    it.each(['Neutro', ' neutro ', '', '  ', undefined, null, 5])('elemento %j não recebe nada', (elemento) => {
        expect(reducaoCustoDoGolpe(buffs, { elemento })).toBe(0);
    });
    it('entradas inválidas não quebram nem contam', () => {
        expect(reducaoCustoDoGolpe(null, { elemento: 'Fogo' })).toBe(0);
        expect(reducaoCustoDoGolpe({}, { elemento: 'Fogo' })).toBe(0);
        expect(reducaoCustoDoGolpe(buffs, null)).toBe(0);
        expect(reducaoCustoDoGolpe({ reducaoCustoEscopo: [null, { escopo: 'fogo', valor: 'x' }, { valor: 9 }, { escopo: 'fogo', valor: '7' }] }, { elemento: 'Fogo' })).toBe(7);
    });
});

describe('textoEscopoDoCusto / resumo do cartão', () => {
    it('mostra o alvo só na Redução de Custo com escopo', () => {
        expect(textoEscopoDoCusto(red(25, 'pol:yin'))).toBe(' nas técnicas de Elemento Yin');
        expect(textoEscopoDoCusto(red(25))).toBe('');
        expect(textoEscopoDoCusto({ propriedade: 'base', escopo: 'fogo' })).toBe('');
        expect(textoEscopoDoCusto(null)).toBe('');
        expect(resumirEfeitoParaCartao(red(25, 'pol:yin'))).toBe('[TODAS ENERGIAS] REDUCAOCUSTO: +25 (nas técnicas de Elemento Yin)');
        expect(resumirEfeitoParaCartao(red(25))).toBe('[TODAS ENERGIAS] REDUCAOCUSTO: +25');
    });
});

describe('getBuffs: com e sem escopo', () => {
    it('sem escopo soma em reducaoCusto; com escopo vai para a lista', () => {
        const b = getBuffs(ficha([red(10), red(25, 'pol:yin'), red(50, 'pol:yin', 'mana')]), 'mana');
        expect(b.reducaoCusto).toBe(10);
        expect(b.reducaoCustoEscopo.map(r => [r.escopo, r.valor])).toEqual([['pol:yin', 25], ['pol:yin', 50]]);
    });
    it('respeita o atributo: Redução de aura não entra em mana', () => {
        const f = ficha([red(50, 'pol:yin', 'aura'), red(30, '', 'aura')]);
        expect(getBuffs(f, 'mana')).toMatchObject({ reducaoCusto: 0, reducaoCustoEscopo: [] });
        expect(getBuffs(f, 'aura').reducaoCusto).toBe(30);
        expect(getBuffs(f, 'aura').reducaoCustoEscopo).toHaveLength(1);
    });
    it('sem ficha devolve a lista vazia', () => expect(getBuffs(null, 'mana').reducaoCustoEscopo).toEqual([]));
});

describe('calcularDano: dreno', () => {
    const cheio = () => dreno(ficha(), [tecnica('Trevas')]);
    it('técnica Yin paga menos; Neutra, Yang e sem elemento pagam cheio', () => {
        const total = cheio();
        expect(total).toBeGreaterThan(0);
        const f = () => ficha([red(25, 'pol:yin')]);
        expect(dreno(f(), [tecnica('Trevas')])).toBe(Math.floor(total * 0.75));
        expect(dreno(f(), [tecnica('Neutro')])).toBe(total);
        expect(dreno(f(), [tecnica('Luz')])).toBe(total);
        expect(dreno(f(), [tecnica('')])).toBe(total);
    });
    it('num golpe com as duas, só a Yin é barateada', () => {
        const total = cheio();
        expect(dreno(ficha([red(100, 'pol:yin')]), [tecnica('Trevas'), tecnica('Neutro', { id: 'n' })])).toBe(total);
    });
    it('soma com a geral e com a da ficha, limitada a 100', () => {
        const total = cheio();
        expect(dreno(ficha([red(10), red(25, 'pol:yin'), red(50, 'pol:yin')]), [tecnica('Trevas')])).toBe(Math.floor(total * (1 - 85 / 100)));
        const r = golpe(ficha([red(100, 'pol:yin'), red(75, 'pol:yin')]), [tecnica('Trevas')]);
        expect(r.drenos).toEqual([]);
        expect(r.erro).toBeUndefined();
    });
    it('a energia acima do Custo mínimo (custoExtra) também é barateada', () => {
        const total = dreno(ficha(), [tecnica('Trevas', { custoExtra: 10 })]);
        expect(dreno(ficha([red(50, 'pol:yin')]), [tecnica('Trevas', { custoExtra: 10 })])).toBeCloseTo(total / 2, -1);
    });
    it('Técnica montada por montarHabilidadesDoGolpe leva o elemento até o dreno', () => {
        const magia = (elemento) => ({ id: 'm', nome: 'M', elemento, custoValor: 20, dadosExtraQtd: 2, dadosExtraFaces: 6, energiaCombustao: 'mana' });
        const drenoDe = (f, elemento) => dreno(f, montarHabilidadesDoGolpe({ ficha: f, magias: [magia(elemento)] }));
        const total = drenoDe(ficha(), 'Trevas');
        expect(total).toBeGreaterThan(0);
        expect(drenoDe(ficha([red(50, 'pol:yin')]), 'Trevas')).toBe(Math.floor(total / 2));
        expect(drenoDe(ficha([red(50, 'pol:yin')]), 'Neutro')).toBe(drenoDe(ficha(), 'Neutro'));
    });
});

describe('custoBrutoDeEnergia com golpe', () => {
    const base = () => custoBrutoDeEnergia(ficha(), 'mana', 10);
    const f = () => ficha([red(25, 'pol:yin')]);
    it('só desconta quando o golpe combina', () => {
        expect(base()).toBeGreaterThan(0);
        expect(custoBrutoDeEnergia(f(), 'mana', 10, true, { elemento: 'Trevas' })).toBeCloseTo(base() * 0.75);
        expect(custoBrutoDeEnergia(f(), 'mana', 10, true, { elemento: 'Neutro' })).toBeCloseTo(base());
        expect(custoBrutoDeEnergia(f(), 'mana', 10, true)).toBeCloseTo(base());
    });
    it('"como Poder" (sem redução) não muda', () => expect(custoBrutoDeEnergia(f(), 'mana', 10, false, { elemento: 'Trevas' })).toBeCloseTo(base()));
    it('limite de 100: nunca negativo', () => {
        expect(custoBrutoDeEnergia(ficha([red(100, 'pol:yin'), red(80)]), 'mana', 10, true, { elemento: 'Trevas' })).toBe(0);
    });
});

describe('normalizarPoder: escopo da Redução de Custo', () => {
    const norm = (escopo) => normalizarPoder({ nome: 'X', efeitosPassivos: [{ nome: 'R', atributo: 'todas_energias', propriedade: 'reducaocusto', valor: 25, ...(escopo !== undefined ? { escopo } : {}) }] });
    it.each(['pol:yin', 'pol:yang', 'trevas', 'cat:elementos-basicos'])('mantém %s', (escopo) => {
        expect(norm(escopo).objeto.efeitosPassivos[0].escopo).toBe(escopo);
    });
    it('canoniza o nome do elemento', () => expect(norm('Trevas').objeto.efeitosPassivos[0].escopo).toBe('trevas'));
    it.each([undefined, '', 'todos'])('%j = sem escopo', (v) => expect(norm(v).objeto.efeitosPassivos[0]).not.toHaveProperty('escopo'));
    it.each(['tipo:projetil', 'dano:cortante', 'banana'])('%s descarta o efeito com aviso (não vira "tudo")', (v) => {
        const r = norm(v);
        expect(r.objeto.efeitosPassivos).toEqual([]);
        expect(r.avisos.join(' ')).toContain(v);
    });
});
