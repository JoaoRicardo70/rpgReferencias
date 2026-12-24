import { describe, it, expect, beforeEach } from 'vitest';
import { somarGastos, rodadaDeAbsorcao, absorcoesDoGolpe, CAMINHO_ABSORVEU } from './absorverGasto';
import { normalizarDominioSimples } from './dominioSimples';
import { getTetoExibidoComFator } from './vitals';

const vital = (atual) => ({ base: 1000000, atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' });
const pos = (x, y) => ({ posicoes: { c1: { x, y, z: 0 } } });
const DS = (extra = {}) => ({ id: 'd', nome: 'Barreira', categoria: 'habilidade', ativa: true, dominioSimples: { raio: 3, absorve: true }, ...extra });
const personagem = (x = 0, y = 0, extra = {}) => ({ ...pos(x, y), poderes: [], vida: vital(500000), mana: vital(1000), aura: vital(1000), chakra: vital(1000), corpo: vital(1000), ...extra });
const dono = (x = 0, y = 0, extra = {}) => personagem(x, y, { poderes: [DS()], ...extra });
const cenario = (rodada = 1, iniciadoEm = 100) => ({ ativa: 'c1', combates: { c1: { ativo: true, rodada, iniciadoEm } } });
const DRENOS = [{ key: 'mana', valor: 5000 }];
let fichas;
beforeEach(() => { fichas = { Heroi: personagem(1, 0), Aliado: dono(0, 0) }; });
const absorver = (extra = {}) => absorcoesDoGolpe({ atacante: 'Heroi', fichas, drenos: DRENOS, cenario: cenario(), ...extra });

describe('somarGastos', () => {
    it('ignora entradas estranhas e soma por energia', () => {
        expect(somarGastos([
            null, undefined, 'x', 5, {}, { key: 'vida', valor: 10 }, { key: 'mana', valor: -3 }, { key: 'mana', valor: 0 },
            { key: 'mana', valor: NaN }, { key: 'mana', valor: Infinity }, { key: 'mana', valor: 'abc' },
            { key: 'mana', valor: 10 }, { key: 'mana', valor: '5' }, { key: 'aura', valor: 2 }, { key: 'chakra', valor: 1 }, { key: 'corpo', valor: 4 },
        ])).toEqual({ mana: 15, aura: 2, chakra: 1, corpo: 4 });
    });
    it.each([undefined, null, {}, 'mana', 7])('entrada que nao e lista (%s) vira {}', (v) => expect(somarGastos(v)).toEqual({}));
});

describe('normalizarDominioSimples com absorve', () => {
    it('so grava absorve quando e exatamente true', () => {
        expect(normalizarDominioSimples({ raio: 3, absorve: true })).toEqual({ raio: 3, absorve: true });
        [false, 'true', 1, undefined].forEach(v => expect(normalizarDominioSimples({ raio: 3, absorve: v })).toEqual({ raio: 3 }));
    });
});

describe('rodadaDeAbsorcao', () => {
    it('vazia fora de combate; muda por rodada e por combate', () => {
        expect(rodadaDeAbsorcao(undefined, 'c1')).toBe('');
        expect(rodadaDeAbsorcao({ ativa: 'c1' }, 'c1')).toBe('');
        expect(rodadaDeAbsorcao({ combates: { c1: { ativo: false, rodada: 3 } } }, 'c1')).toBe('');
        const marcas = [cenario(1, 100), cenario(2, 100), cenario(1, 200)].map(c => rodadaDeAbsorcao(c, 'c1'));
        expect(new Set(marcas).size).toBe(3);
    });
});

describe('absorcoesDoGolpe', () => {
    it('dentro da area: so os campos certos, sem tocar no atacante nem nas fichas', () => {
        const antes = JSON.stringify(fichas);
        const r = absorver();
        expect(r).toHaveLength(1);
        expect(r[0].dono).toBe('Aliado');
        expect(r[0].ganhos).toEqual({ mana: 5000 });
        expect(r[0].campos).toEqual({ 'mana/atual': 6000, [CAMINHO_ABSORVEU]: 'c1:100:1' });
        expect(r[0].poder.nome).toBe('Barreira');
        expect(JSON.stringify(fichas)).toBe(antes);
    });
    it('varias energias', () => {
        const r = absorver({ drenos: [{ key: 'mana', valor: 10 }, { key: 'aura', valor: 20 }, { key: 'vida', valor: 999 }] });
        expect(Object.keys(r[0].campos).sort()).toEqual(['aura/atual', CAMINHO_ABSORVEU, 'mana/atual'].sort());
    });
    it('fora da area', () => { fichas.Heroi = personagem(10, 10); expect(absorver()).toEqual([]); });
    it('em outra cena', () => { fichas.Heroi = personagem(0, 0, { posicoes: { c2: { x: 0, y: 0 } } }); expect(absorver()).toEqual([]); });
    it('o proprio dono nao conta', () => {
        fichas = { Heroi: dono(0, 0) };
        expect(absorver()).toEqual([]);
    });
    it('sem absorve, desligado ou sem Dominio', () => {
        fichas.Aliado.poderes = [DS({ dominioSimples: { raio: 3 } })]; expect(absorver()).toEqual([]);
        fichas.Aliado.poderes = [DS({ ativa: false })]; expect(absorver()).toEqual([]);
        fichas.Aliado.poderes = []; expect(absorver()).toEqual([]);
    });
    it('dono derrotado', () => {
        fichas.Aliado.vida = vital(0); expect(absorver()).toEqual([]);
        fichas.Aliado.vida = vital(100); fichas.Aliado.condicoes = [{ id: 'inconsciente', stacks: 1 }]; expect(absorver()).toEqual([]);
    });
    it('planos diferentes nao absorve; mesmo plano absorve', () => {
        const aberta = { id: 'e', nome: 'Alma', categoria: 'expansao', ativa: true, expansaoAtiva: { plano: 'p1', cenaId: 'c1' } };
        fichas.Vilao = personagem(20, 20, { poderes: [aberta] });
        fichas.Heroi.combate = { planoExpansao: { chave: 'p1' } };
        expect(absorver()).toEqual([]);
        fichas.Aliado.combate = { planoExpansao: { chave: 'p1' } };
        expect(absorver({ fichas: { ...fichas } })).toHaveLength(1);
    });
    it('fora de combate, sem atacante ou sem gasto', () => {
        expect(absorver({ cenario: { ativa: 'c1' } })).toEqual([]);
        expect(absorver({ cenario: undefined })).toEqual([]);
        expect(absorver({ atacante: 'Ninguem' })).toEqual([]);
        expect(absorver({ drenos: [] })).toEqual([]);
        expect(absorver({ drenos: [{ key: 'vida', valor: 10 }] })).toEqual([]);
        expect(absorcoesDoGolpe({ atacante: 'Heroi', fichas: undefined, drenos: DRENOS, cenario: cenario() })).toEqual([]);
    });
    it('uma vez por rodada; volta na rodada seguinte e no combate seguinte', () => {
        fichas.Aliado.combate = { absorveuGasto: absorver()[0].campos[CAMINHO_ABSORVEU] };
        expect(absorver()).toEqual([]);
        expect(absorver({ cenario: cenario(2, 100) })).toHaveLength(1);
        expect(absorver({ cenario: cenario(1, 999) })).toHaveLength(1);
    });
    it('teto: limita o ganho, e quem esta acima nao perde nem gasta o uso', () => {
        const teto = getTetoExibidoComFator('mana', fichas.Aliado);
        fichas.Aliado.mana = vital(teto - 10);
        expect(absorver()[0].campos['mana/atual']).toBe(teto);
        expect(absorver()[0].ganhos.mana).toBe(10);
        fichas.Aliado.mana = vital(teto + 500);
        expect(absorver()).toEqual([]);
        fichas.Aliado.mana = vital(teto);
        expect(absorver()).toEqual([]);
    });
    it('energia que o dono nao tem e ignorada', () => {
        delete fichas.Aliado.mana;
        expect(absorver()).toEqual([]);
    });
    it('varios donos absorvem o mesmo gasto', () => {
        fichas.Vilao = dono(2, 0);
        fichas.Longe = dono(30, 30);
        expect(absorver().map(x => x.dono).sort()).toEqual(['Aliado', 'Vilao']);
    });
});
