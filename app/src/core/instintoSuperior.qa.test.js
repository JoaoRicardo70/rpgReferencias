import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import useStore from '../stores/useStore';
import { calcularAcerto } from './engine';
import { montarAlvoPersonagem } from './alvoCombate';
import { instintoContraGolpe, enganaInstinto } from './instintoSuperior';
import { motivoDeNaoPerceber, motivoDaVantagemDeSurpresa } from './sentirPresenca';
import { poderMuitoSuperior } from './forcaBruta';
import { getPoderParaDisputa } from './disputaPoder';
import { golpeEquipado } from './classesMecanicas';
import { resolverTesteDeArremesso, podeDescreverTentativa } from './arremessoAutomatico';

const barra = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b, regeneracao: 0 });
const ef = (atributo, valor = 1, extra = {}) => ({ atributo, propriedade: 'base', valor, ...extra });
const instinto = (v = 1) => ef('instinto_superior', v);
const engana = ef('engana_instinto');
const imune = ef('imune_surpresa');
const sentir = ef('sentir_presenca', 5);
const cond = (...ids) => ids.map(id => ({ id, stacks: 1 }));
const ficha = (efeitos = [], extra = {}) => ({
    bio: {}, vida: barra(5000000), mana: barra(1000000), aura: barra(1000000), chakra: barra(1000000), corpo: barra(1000000),
    forca: { base: 1000 }, destreza: { base: 1000 }, inteligencia: { base: 1000 }, sabedoria: { base: 1000 }, energiaEsp: { base: 1000 }, carisma: { base: 1000 }, stamina: { base: 1000 }, constituicao: { base: 1000 },
    divisores: {}, poderes: [], inventario: [], seresSelados: [], dominios: {}, combate: {},
    posicao: { x: 0, y: 0, z: 0, cenaId: 'c1' }, passivas: efeitos.length ? [{ nome: 'DomRaro', efeitos }] : [], ...extra,
});
const atk = (efeitos = [], estados = [], extra = {}) => ficha(efeitos, { posicao: { x: 1, y: 0, z: 0, cenaId: 'c1' }, condicoes: cond(...estados), ...extra });
const def = (efeitos = [], estados = [], extra = {}) => ficha(efeitos, { condicoes: cond(...estados), ...extra });
const assassino = () => atk([], [], { bio: { classe: 'Assassin' }, ocultacaoPoder: 100 });

beforeEach(() => useStore.setState({ cenario: { ativa: 'c1', lista: { c1: { escala: 1.5 } } }, personagens: {}, minhaFicha: {}, meuNome: '' }));
afterEach(() => vi.restoreAllMocks());

const atacar = (a, d, extra = {}) => {
    vi.spyOn(Math, 'random').mockReturnValue(0.45);
    const r = calcularAcerto({ qD: 1, fD: 20, prof: 0, bonus: 0, sels: ['forca'], minhaFicha: a, itensEquipados: [], alvo: { nome: 'Vilao', isPersonagem: true, ficha: d }, ...extra });
    vi.restoreAllMocks();
    return r;
};
const liq = (a, d, extra) => atacar(a, d, extra).vantagemLiquida || 0;

describe('regra 1: instinto_superior cancela uma Vantagem', () => {
    it.each([[0, -1], [1, 0], [2, 1], [3, 2]])('atacante com %i Vantagem(ns) fica com %i', (v, esperado) => {
        expect(liq(atk(), def([instinto()]), { vantagens: v })).toBe(esperado);
    });
    it('com 1 Vantagem o campo vantagemLiquida fica ausente', () => {
        expect('vantagemLiquida' in atacar(atk(), def([instinto()]), { vantagens: 1 })).toBe(false);
    });
    it('NPC montado por montarAlvoPersonagem', () => {
        const npc = montarAlvoPersonagem('Goblin', def([instinto()], [], { isNPC: true }), 1);
        expect(liq(atk(), null, { alvo: npc })).toBe(-1);
        expect(liq(atk(), null, { alvo: npc, vantagens: 2 })).toBe(1);
    });
    it('dois Instintos na mesma ficha nao somam; valor 2 impoe 2; teto 10', () => {
        expect(liq(atk(), def([instinto(), instinto()]))).toBe(-1);
        expect(liq(atk(), def([instinto(2)]))).toBe(-2);
        expect(instintoContraGolpe({ fichaDefensor: def([instinto(999)]) }).desvantagens).toBe(10);
    });
    it('sem Instinto nada muda', () => expect(liq(atk(), def())).toBe(0));
    it('funciona vindo de Poder ligado e nao de Poder desligado', () => {
        const comPoder = (ativa) => def([], [], { poderes: [{ id: 'p', nome: 'Aura Prata', ativa, efeitos: [instinto()], efeitosPassivos: [] }] });
        expect(liq(atk(), comPoder(true))).toBe(-1);
        expect(liq(atk(), comPoder(false))).toBe(0);
    });
    it('golpe em area (aplicarDesvantagemDoAlvo false): nada entra', () => {
        const r = atacar(atk([], ['invisivel']), def([instinto()], ['atordoado', 'surpreso']), { aplicarDesvantagemDoAlvo: false, vantagens: 1 });
        expect(r.vantagemLiquida).toBe(1);
        expect(r.profBonusTexto).not.toMatch(/Surpresa|Estado do alvo|impõe/);
    });
});

const ocultos = [['Escondido', () => atk([], ['escondido'])], ['Invisivel', () => atk([], ['invisivel'])], ['Assassino ocultando', assassino]];

describe('regra 2: surpresa', () => {
    it('alvo Surpreso: +1', () => expect(liq(atk(), def([], ['surpreso']))).toBe(1));
    it.each(ocultos)('atacante %s: +1', (_, a) => expect(liq(a(), def())).toBe(liq(a(), def([imune])) + 1));
    it.each(ocultos.slice(0, 2))('atacante %s: valor absoluto +1', (_, a) => expect(liq(a(), def())).toBe(1));
    it.each(ocultos)('%s: imune_surpresa tira a Vantagem', (_, a) => {
        expect(motivoDaVantagemDeSurpresa(a(), def([imune]))).toBe('');
        expect(atacar(a(), def([imune])).profBonusTexto).not.toContain('Surpresa');
    });
    it.each(ocultos)('%s: imune_estado surpreso tambem tira', (_, a) => {
        expect(motivoDaVantagemDeSurpresa(a(), def([ef('imune_estado', 1, { escopo: 'surpreso' })]))).toBe('');
    });
    it.each(ocultos.slice(0, 2))('%s: imune + Instinto = -1; so Instinto = 0', (_, a) => {
        expect(liq(a(), def([imune, instinto()]))).toBe(-1);
        expect(liq(a(), def([instinto()]))).toBe(0);
    });
    it.each(ocultos)('%s: sentir_presenca no alcance tira a surpresa', (_, a) => {
        expect(motivoDaVantagemDeSurpresa(a(), def([sentir]))).toBe('');
    });
    it('sentir_presenca fora do alcance nao tira', () => {
        expect(liq(atk([], ['invisivel'], { posicao: { x: 40, y: 0, z: 0, cenaId: 'c1' } }), def([sentir]))).toBe(1);
    });
    it('escondido + invisivel juntos contam uma so', () => expect(liq(atk([], ['escondido', 'invisivel']), def())).toBe(1));
    it('alvo Surpreso e atacante invisivel contam uma so', () => expect(liq(atk([], ['invisivel']), def([], ['surpreso']))).toBe(1));
    it('alvo Cego com atacante invisivel: so a Vantagem do estado', () => expect(liq(atk([], ['invisivel']), def([], ['cego']))).toBe(1));
});

describe('regra 3: quando o Instinto nao age', () => {
    it('engana_instinto', () => {
        expect(liq(atk([engana]), def([instinto()]))).toBe(0);
        expect(instintoContraGolpe({ fichaDefensor: def([instinto()]), fichaAtacante: atk([engana]) }).vencido).toBe('engana');
    });
    it.each(ocultos.slice(0, 2))('engana_instinto + %s vale a surpresa mesmo contra imune', (_, a) => {
        const quem = { ...a(), passivas: [{ nome: 'x', efeitos: [engana] }] };
        expect(liq(quem, def([imune, instinto()]))).toBe(1);
    });
    it('engana_instinto sozinho (sem estar oculto) nao da surpresa', () => expect(liq(atk([engana]), def([imune]))).toBe(0));
    it('atacanteMuitoSuperior true: nao age; false ou valor nao booleano: age', () => {
        expect(liq(atk(), def([instinto()]), { atacanteMuitoSuperior: () => true })).toBe(0);
        expect(liq(atk(), def([instinto()]), { atacanteMuitoSuperior: () => false })).toBe(-1);
        expect(liq(atk(), def([instinto()]), { atacanteMuitoSuperior: () => 'sim' })).toBe(-1);
    });
    it('atacanteMuitoSuperior so e chamada quando ha Instinto', () => {
        const f = vi.fn(() => true);
        atacar(atk(), def(), { atacanteMuitoSuperior: f });
        expect(f).not.toHaveBeenCalled();
    });
    it('atacante com Instinto desconta', () => {
        expect(liq(atk([instinto()]), def([instinto()]))).toBe(0);
        expect(liq(atk([instinto()]), def([instinto(2)]))).toBe(-1);
        expect(liq(atk([instinto(3)]), def([instinto()]))).toBe(0);
    });
    it.each(['imobilizado', 'incapacitado', 'paralisado', 'inconsciente', 'dormindo'])('defensor %s: nao age', (id) => {
        const r = instintoContraGolpe({ fichaDefensor: def([instinto()], [id]), fichaAtacante: atk() });
        expect(r).toEqual({ desvantagens: 0, vencido: 'preso' });
        expect(liq(atk(), def([instinto()], [id]))).toBe(liq(atk(), def([], [id])));
    });
    it('defensor atordoado ainda tem o Instinto (nao esta imovel)', () => {
        expect(liq(atk(), def([instinto()], ['atordoado']))).toBe(0);
    });
});

describe('regra 3: forcaBruta', () => {
    const p = () => getPoderParaDisputa(atk(), 1, { ...golpeEquipado(atk()) });
    it('dobro exato ou mais: true; abaixo do dobro: false', () => {
        const poder = p();
        expect(poder).toBeGreaterThan(0);
        expect(poderMuitoSuperior(atk(), { poderCalculado: poder / 2 }, 1)).toBe(true);
        expect(poderMuitoSuperior(atk(), { poderCalculado: poder / 4 }, 1)).toBe(true);
        expect(poderMuitoSuperior(atk(), { poderCalculado: poder / 1.99 }, 1)).toBe(false);
        expect(poderMuitoSuperior(atk(), { poderCalculado: poder }, 1)).toBe(false);
    });
    it('sem Poder para comparar: false', () => {
        for (const alvo of [null, undefined, {}, { poderCalculado: null }, { poderCalculado: '' }, { poderCalculado: 'abc' }, { poderCalculado: NaN }, { poderCalculado: -5 }]) {
            expect(poderMuitoSuperior(atk(), alvo, 1)).toBe(false);
        }
        expect(poderMuitoSuperior(null, { poderCalculado: 1 }, 1)).toBe(false);
    });
    it('integrado: NPC fraco nao mantem o Instinto contra o dobro do Poder', () => {
        const npc = montarAlvoPersonagem('Goblin', def([instinto()]), 1);
        const fraco = { ...npc, poderCalculado: p() / 3 };
        expect(liq(atk(), null, { alvo: fraco, atacanteMuitoSuperior: () => poderMuitoSuperior(atk(), fraco, 1) })).toBe(0);
        const igual = { ...npc, poderCalculado: p() };
        expect(liq(atk(), null, { alvo: igual, atacanteMuitoSuperior: () => poderMuitoSuperior(atk(), igual, 1) })).toBe(-1);
    });
});

describe('regra 4: desvantagem_atacante ataque_surpresa', () => {
    const des = ef('desvantagem_atacante', 1, { quando: 'ataque_surpresa' });
    it.each(ocultos.slice(0, 2))('%s contra imune: continua valendo (-1)', (_, a) => {
        const r = atacar(a(), def([des, imune]));
        expect(r.desvantagemDoAlvo).toBe(1);
        expect(r.vantagemLiquida).toBe(-1);
    });
    it('soma com o Instinto', () => {
        const r = atacar(atk([], ['invisivel']), def([des, imune, instinto()]));
        expect(r.desvantagemDoAlvo).toBe(2);
        expect(r.vantagemLiquida).toBe(-2);
    });
});

describe('regra 6: texto nao entrega o outro lado', () => {
    const textoDe = (r) => Object.values(r).filter(v => typeof v === 'string').join(' | ');
    const cenarios = [
        ['Instinto age', atk(), def([instinto()]), {}],
        ['forca bruta vence', atk(), def([instinto()]), { atacanteMuitoSuperior: () => true }],
        ['engana', atk([engana]), def([instinto()]), {}],
        ['invisivel', atk([], ['invisivel']), def([instinto()]), {}],
        ['escondido', atk([], ['escondido']), def(), {}],
        ['assassino', assassino(), def([instinto()]), {}],
        ['imune', atk([], ['invisivel']), def([imune]), {}],
    ];
    it.each(cenarios)('%s', (_, a, d, extra) => {
        const t = textoDe(atacar(a, d, extra));
        expect(t).not.toMatch(/instinto|for[çc]a bruta|invis[ií]vel|escondid|imune|engana|DomRaro/i);
    });
});

describe('regra 8: arremesso automatico', () => {
    const rolar = () => 10;
    const teste = (a, d, vantagem = 1) => resolverTesteDeArremesso({ fichaAtacante: a, fichaAlvo: d, vantagem, rolar });
    it('escondido contra alvo comum: desprevenido', () => {
        expect(teste(atk([], ['escondido']), def()).automatico).toContain('Atacante escondido');
        expect(teste(atk([], ['escondido']), def(), 0).desvantagem).toBe(true);
    });
    it('alvo imune: nao fica desprevenido', () => {
        const r = teste(atk([], ['escondido']), def([imune]));
        expect(r.automatico).toBeNull();
        expect(r.desvantagem).toBe(false);
        expect(podeDescreverTentativa({ fichaAtacante: atk([], ['escondido']), fichaAlvo: def([imune]) }, { sempre: true })).toBe(true);
    });
    it('engana_instinto passa pela imunidade', () => {
        expect(teste(atk([engana], ['escondido']), def([imune])).automatico).toContain('Atacante escondido');
    });
});

describe('regra 9: fichas malformadas', () => {
    const lixo = [null, undefined, {}, [], 'x', 5, { passivas: null, condicoes: null, poderes: null }, { passivas: [null], condicoes: [null], poderes: [null], inventario: [null] }];
    it.each(lixo.map((l, i) => [i, l]))('funcoes puras toleram entrada %i', (_, l) => {
        expect(() => instintoContraGolpe({ fichaDefensor: l, fichaAtacante: l })).not.toThrow();
        expect(() => enganaInstinto(l, l)).not.toThrow();
        expect(() => motivoDeNaoPerceber(l, l)).not.toThrow();
        expect(() => motivoDaVantagemDeSurpresa(l, l)).not.toThrow();
        expect(() => poderMuitoSuperior(l, l, l)).not.toThrow();
    });
    it.each(['abc', NaN, -3, 0, '', null, 0.5, Infinity])('valor %s no efeito nao impoe nada', (v) => {
        expect(instintoContraGolpe({ fichaDefensor: def([instinto(v)]) }).desvantagens).toBe(0);
    });
    it('valor em texto numerico vale', () => expect(instintoContraGolpe({ fichaDefensor: def([instinto('2')]) }).desvantagens).toBe(2));
    it('alvo sem ficha e atacante vazio no calculo', () => {
        expect(() => atacar(atk(), null)).not.toThrow();
        expect(() => atacar({ forca: { base: 1 } }, { passivas: [instinto()] })).not.toThrow();
    });
});
