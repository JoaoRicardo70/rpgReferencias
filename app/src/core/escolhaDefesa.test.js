import { describe, it, expect, vi } from 'vitest';
import { DEFESAS, escolhaValida, mesmoNome, lerPedidos, escolhasDoFeed, pedidoFechadoNoFeed, todosEscolheram, resolverPedido, textoDaRevelacao } from './escolhaDefesa.js';
import { ocultarValorDoAcerto } from './dadosMestre.js';

const pedido = (id = 'p1', alvos = ['Defensor', 'Goblin']) => ({ tipo: 'sistema', nome: 'Atacante', ts: 10, defesaPedido: { id, alvos } });
const escolha = (alvo, e, id = 'p1', porMestre) => ({ tipo: 'sistema', nome: alvo, defesaEscolha: { id, alvo, escolha: e, porMestre } });
const final = (id = 'p1') => ({ tipo: 'acerto', nome: 'Atacante', defesaPedidoId: id });
const cancel = (id = 'p1') => ({ tipo: 'sistema', nome: 'Atacante', defesaCancelada: { id } });

describe('utilitarios', () => {
    it('so evasiva e resistencia sao escolhas validas', () => {
        expect(DEFESAS.map(d => d.id)).toEqual(['evasiva', 'resistencia']);
        ['evasiva', 'resistencia'].forEach(e => expect(escolhaValida(e)).toBe(true));
        [undefined, null, '', 'esquiva', 'EVASIVA'].forEach(e => expect(escolhaValida(e)).toBe(false));
    });
    it('mesmoNome ignora caixa e espacos nas pontas', () => {
        expect(mesmoNome(' Goblin ', 'goblin')).toBe(true);
        expect(mesmoNome('Goblin', 'Goblin 2')).toBe(false);
    });
});

describe('lerPedidos', () => {
    it('feed vazio, nulo ou nao-array devolve lista vazia', () => {
        [undefined, null, [], {}, 'x', [null, undefined]].forEach(f => expect(lerPedidos(f)).toEqual([]));
    });
    it('le o pedido aberto sem escolhas', () => {
        expect(lerPedidos([pedido()])).toEqual([{ id: 'p1', atacante: 'Atacante', ts: 10, alvos: ['Defensor', 'Goblin'], escolhas: {} }]);
    });
    it('aceita alvos como objeto (formato do Firebase) e descarta vazios', () => {
        expect(lerPedidos([pedido('p1', { 0: 'Defensor', 2: 'Goblin', 3: '' })])[0].alvos).toEqual(['Defensor', 'Goblin']);
    });
    it('vale a primeira escolha de cada alvo', () => {
        const [p] = lerPedidos([pedido(), escolha('Defensor', 'resistencia'), escolha('defensor', 'evasiva', 'p1', true)]);
        expect(p.escolhas).toEqual({ Defensor: { escolha: 'resistencia', porMestre: false } });
    });
    it('ignora escolha invalida, de alvo alheio ou de outro pedido', () => {
        const [p] = lerPedidos([pedido(), escolha('Defensor', 'fugir'), escolha('Estranho', 'evasiva'), escolha('Goblin', 'evasiva', 'outro'), escolha('Goblin', 'resistencia', 'p1', true)]);
        expect(p.escolhas).toEqual({ Goblin: { escolha: 'resistencia', porMestre: true } });
    });
    it('escolha que aparece antes do pedido no array tambem conta', () => {
        expect(lerPedidos([escolha('Defensor', 'evasiva'), pedido()])[0].escolhas.Defensor.escolha).toBe('evasiva');
    });
    it('cancelamento fecha so o pedido cancelado', () => {
        expect(lerPedidos([pedido('p1'), pedido('p2'), cancel('p1')]).map(p => p.id)).toEqual(['p2']);
    });
    it('Acerto final fecha o pedido; entrada que nao e acerto nao fecha', () => {
        expect(lerPedidos([pedido(), final()])).toEqual([]);
        expect(lerPedidos([pedido(), { tipo: 'sistema', defesaPedidoId: 'p1' }])).toHaveLength(1);
    });
    it('pedidoFechadoNoFeed reconhece final e cancelamento', () => {
        expect(pedidoFechadoNoFeed([final()], 'p1')).toBe(true);
        expect(pedidoFechadoNoFeed([cancel()], 'p1')).toBe(true);
        expect(pedidoFechadoNoFeed([pedido()], 'p1')).toBe(false);
        expect(pedidoFechadoNoFeed(null, 'p1')).toBe(false);
    });
});

describe('escolhasDoFeed / todosEscolheram', () => {
    it('le escolhas mesmo sem a entrada do pedido, usando a grafia do alvo', () => {
        expect(escolhasDoFeed([escolha('DEFENSOR', 'evasiva')], 'p1', ['Defensor'])).toEqual({ Defensor: { escolha: 'evasiva', porMestre: false } });
    });
    it('escolhas anteriores prevalecem e o objeto anterior nao e mutado', () => {
        const antes = { Defensor: { escolha: 'resistencia', porMestre: false } };
        const r = escolhasDoFeed([escolha('Defensor', 'evasiva'), escolha('Goblin', 'evasiva')], 'p1', ['Defensor', 'Goblin'], antes);
        expect(r.Defensor.escolha).toBe('resistencia');
        expect(r.Goblin.escolha).toBe('evasiva');
        expect(Object.keys(antes)).toEqual(['Defensor']);
    });
    it('tolera feed/alvos/anteriores nulos', () => {
        expect(escolhasDoFeed(null, 'p1', null, null)).toEqual({});
        expect(escolhasDoFeed([escolha('Defensor', 'evasiva')], 'p1', undefined)).toEqual({});
    });
    it('todosEscolheram ignora quem nao escolhe', () => {
        const p = { alvos: [{ nome: 'Defensor', escolher: true }, { nome: 'Atacante', escolher: false }] };
        expect(todosEscolheram(p, {})).toBe(false);
        expect(todosEscolheram(p, { Defensor: {} })).toBe(true);
        expect(todosEscolheram(null, {})).toBe(false);
    });
});

describe('resolverPedido', () => {
    const alvo = (over = {}) => ({ nome: 'Defensor', escolher: true, automatico: { evasiva: false, resistencia: false }, extras: { alvoId: 'pj:Defensor' }, ...over });
    const base = (a, over = {}) => ({ acertoTotal: 15, naturalD20: null, poderAtacante: null, alvos: [a], ...over });
    const defesas = { evasiva: 20, resistencia: 10 };
    const def = (_a, e) => ({ defesa: defesas[e], poderAlvo: null });

    it('usa a defesa da escolha', () => {
        const r = resolverPedido(base(alvo()), { Defensor: { escolha: 'resistencia' } }, def);
        expect(r.itens[0]).toMatchObject({ nome: 'Defensor', defesa: 10, acertou: true, tipoDefesa: 'resistencia', alvoId: 'pj:Defensor' });
        expect(r.revelacoes).toEqual([]);
        const e = resolverPedido(base(alvo()), { Defensor: { escolha: 'evasiva' } }, def);
        expect(e.itens[0]).toMatchObject({ defesa: 20, acertou: false, tipoDefesa: 'evasiva' });
    });
    it('chama defesaDe com o alvo e a escolha', () => {
        const spy = vi.fn(def);
        const a = alvo();
        resolverPedido(base(a), { Defensor: { escolha: 'resistencia' } }, spy);
        expect(spy).toHaveBeenCalledWith(a, 'resistencia');
    });
    it.each([['evasiva', 'indesviavel'], ['resistencia', 'imbloqueavel']])('auto-acerto so em %s e escolhida: proibicao %s e revelacao', (e, proib) => {
        const a = alvo({ automatico: { evasiva: e === 'evasiva', resistencia: e === 'resistencia' } });
        const r = resolverPedido(base(a, { acertoTotal: 0 }), { Defensor: { escolha: e } }, def);
        expect(r.itens[0]).toMatchObject({ acertou: true, automatico: true, proibicao: proib });
        expect(r.revelacoes).toEqual([{ nome: 'Defensor', escolha: e, proibicao: proib }]);
    });
    it('escolheu a outra defesa: golpe normal, sem proibicao', () => {
        const a = alvo({ automatico: { evasiva: true, resistencia: false } });
        const r = resolverPedido(base(a, { acertoTotal: 0 }), { Defensor: { escolha: 'resistencia' } }, def);
        expect(r.itens[0].acertou).toBe(false);
        expect(r.itens[0].proibicao).toBeUndefined();
        expect(r.revelacoes).toEqual([]);
    });
    it('auto-acerto nas duas defesas: acerta sem proibicao', () => {
        const a = alvo({ automatico: { evasiva: true, resistencia: true } });
        const r = resolverPedido(base(a, { acertoTotal: 0 }), { Defensor: { escolha: 'evasiva' } }, def);
        expect(r.itens[0]).toMatchObject({ acertou: true, automatico: true });
        expect(r.itens[0].proibicao).toBeUndefined();
        expect(r.revelacoes).toEqual([]);
    });
    it('quem nao escolhe usa escolhaFixa e nunca recebe proibicao', () => {
        const a = alvo({ escolher: false, escolhaFixa: 'evasiva', automatico: { evasiva: true, resistencia: false } });
        const r = resolverPedido(base(a), {}, def);
        expect(r.itens[0]).toMatchObject({ tipoDefesa: 'evasiva', acertou: true });
        expect(r.itens[0].proibicao).toBeUndefined();
        expect(r.revelacoes).toEqual([]);
    });
    it('20 natural acerta e 1 natural falha', () => {
        const esc = { Defensor: { escolha: 'evasiva' } };
        expect(resolverPedido(base(alvo(), { acertoTotal: 0, naturalD20: 20 }), esc, def).itens[0].acertou).toBe(true);
        expect(resolverPedido(base(alvo(), { acertoTotal: 999, naturalD20: 1 }), esc, def).itens[0].acertou).toBe(false);
    });
    it('area: cada alvo com sua escolha, na ordem', () => {
        const p = { acertoTotal: 15, alvos: [alvo(), alvo({ nome: 'Goblin', extras: {} })] };
        const r = resolverPedido(p, { Defensor: { escolha: 'evasiva' }, Goblin: { escolha: 'resistencia' } }, def);
        expect(r.itens.map(i => [i.nome, i.acertou])).toEqual([['Defensor', false], ['Goblin', true]]);
    });
    it('textoDaRevelacao diz a proibicao e a escolha', () => {
        expect(textoDaRevelacao('Atacante', { nome: 'Defensor', escolha: 'evasiva', proibicao: 'indesviavel' })).toBe('🎯 O golpe de Atacante era Indesviável: Defensor escolheu Esquiva e foi atingido.');
    });
    it('Acerto com valor oculto tambem remove a proibicao de cada alvo', () => {
        const o = ocultarValorDoAcerto({ tipo: 'acerto', valorOculto: true, acertoTotal: 9, alvosArea: [{ nome: 'Defensor', acertou: true, proibicao: 'indesviavel' }] });
        expect(o.acertoTotal).toBeUndefined();
        expect(o.alvosArea[0]).toEqual({ nome: 'Defensor', acertou: true });
    });
});
