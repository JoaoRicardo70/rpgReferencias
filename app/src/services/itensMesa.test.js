import { describe, it, expect, beforeEach, vi } from 'vitest';

// Um Firebase de mentira, em memória: caminho → valor, com transação (e a 1ª passada sem leitura, como no de verdade).
const banco = vi.hoisted(() => ({ dados: {}, recusar: null, vazioAntes: false }));
vi.mock('firebase/database', () => {
    const partes = c => c.split('/');
    const ler = (c) => partes(c).reduce((o, k) => (o && o[k] !== undefined ? o[k] : null), banco.dados);
    const escrever = (c, v) => {
        if (banco.recusar && banco.recusar.test(c)) throw new Error('PERMISSION_DENIED');
        const p = partes(c); const fim = p.pop();
        const no = p.reduce((o, k) => { if (!o[k]) o[k] = {}; return o[k]; }, banco.dados);
        if (v === null || v === undefined || (Array.isArray(v) && !v.length)) delete no[fim]; else no[fim] = JSON.parse(JSON.stringify(v));
    };
    return {
        ref: (_, c) => c, get: async c => ({ val: () => ler(c) }), set: async (c, v) => escrever(c, v), remove: async c => escrever(c, null),
        update: async (c, o) => Object.entries(o).forEach(([k, v]) => escrever(`${c}/${k}`, v)),
        onValue: (c, f) => { f({ val: () => ler(c) }); return () => {}; },
        runTransaction: async (c, f) => {
            if (banco.vazioAntes) f(null);
            const novo = f(JSON.parse(JSON.stringify(ler(c))));
            if (novo === undefined) return { committed: false };
            escrever(c, novo);
            return { committed: true };
        },
    };
});
vi.mock('./firebase-config', () => ({ db: {} }));
const feed = vi.hoisted(() => []);
vi.mock('./firebase-sync', () => ({ enviarParaFeed: d => feed.push(d.texto), salvarFirebaseImediato: vi.fn(async () => {}) }));

import useStore from '../stores/useStore';
import { catalogoBase, acharPorNome, montarCatalogo } from '../core/catalogoItens';
import { quantosTem } from '../core/mochilaItens';
import * as s from './itensMesa';

const ferro = q => ({ id: 1, nome: 'Ferro', tipo: 'mundano', raridade: 'comum', quantidade: q });
const como = (nome, isMestre = false) => useStore.setState({ mesaId: 'm', meuNome: nome, isMestre, personagens: banco.dados.mesas.m.personagens });
const inv = n => banco.dados.mesas.m.personagens[n].inventario;
const itens = () => banco.dados.mesas.m.itens || {};
const unico = o => Object.values(o || {})[0];
const base = n => acharPorNome(catalogoBase(), n);

beforeEach(() => {
    feed.length = 0; banco.recusar = null; banco.vazioAntes = false;
    banco.dados = { mesas: { m: { personagens: { Ana: { nome: 'Ana', inventario: [ferro(10)] }, Bia: { nome: 'Bia', inventario: [{ id: 5, nome: 'Prata', tipo: 'mundano', quantidade: 3 }] }, Natsu: { nome: 'Natsu' } } } } };
});

describe('pedido de item', () => {
    it('jogador pede, Mestre aprova: o item entra uma vez só, mesmo com dois cliques', async () => {
        como('Ana');
        expect((await s.pedirItem({ entrada: base('Katana'), raridade: 'rara', qtd: 2 }, {})).ok).toBe(true);
        const pedido = unico(itens().pedidos);
        expect((await s.aprovarItem(pedido, { entrada: base('Katana') })).erro).toMatch(/Só o Mestre/);
        como('Natsu', true);
        const [a, b] = await Promise.all([s.aprovarItem(pedido, { entrada: base('Katana') }), s.aprovarItem(pedido, { entrada: base('Katana') })]);
        expect([a.ok, b.ok].sort()).toEqual([false, true]);
        expect(inv('Ana').filter(i => i.nome === 'Katana')).toHaveLength(1);
        expect(inv('Ana')[1]).toMatchObject({ dadosQtd: 75, dadosFaces: 5, quantidade: 2, raridade: 'rara' });
        expect(itens().pedidos).toEqual({});
    });
    it('a gravação na ficha falhou: o pedido volta para a lista', async () => {
        como('Ana');
        await s.pedirItem({ entrada: base('Ferro'), raridade: 'comum', qtd: 1 }, {});
        como('Natsu', true);
        banco.recusar = /inventario/;
        expect((await s.aprovarItem(unico(itens().pedidos), { entrada: base('Ferro') })).ok).toBe(false);
        expect(Object.keys(itens().pedidos)).toHaveLength(1);
        expect(inv('Ana')).toEqual([ferro(10)]);
    });
    it('só quem pediu (ou o Mestre) tira o pedido', async () => {
        como('Ana');
        await s.pedirItem({ entrada: base('Ferro'), raridade: 'comum' }, {});
        const p = unico(itens().pedidos);
        como('Bia');
        expect((await s.tirarPedido(p)).ok).toBe(false);
        como('Ana');
        expect((await s.tirarPedido(p)).ok).toBe(true);
    });
    it('entregar vale para ficha sem inventário e com a 1ª passada vazia', async () => {
        banco.vazioAntes = true;
        como('Natsu', true);
        const r = await s.entregarItem({ entrada: base('Poção de vida'), raridade: 'comum', qtd: 3, alvos: ['Natsu', 'Ana', 'Ninguém'] });
        expect(r.dados).toEqual(['Natsu', 'Ana']);
        expect(r.falhas[0].erro).toMatch(/Não encontrei/);
        expect(inv('Ana')).toHaveLength(2);
    });
});

describe('Forja', () => {
    const peca = { nome: 'Aurora', tipo: 'arma', quantidade: 1 };
    const forjar = async (gastos) => {
        como('Ana');
        await s.pedirForja({ nome: 'Aurora', ideia: 'Espada de ferro', tipoItem: 'arma', materiais: [{ id: 1, nome: 'Ferro', qtd: 8 }] }, {});
        como('Natsu', true);
        return s.aprovarForja(unico(itens().pedidos), { item: peca, gastos });
    };
    it('gasta o que o Mestre disse e entrega', async () => {
        banco.vazioAntes = true; // a 1ª passada não acha o ferro, e mesmo assim a forja sai
        expect((await forjar([{ id: 1, qtd: 6 }])).ok).toBe(true);
        expect(inv('Ana').map(i => [i.nome, i.quantidade])).toEqual([['Ferro', 4], ['Aurora', 1]]);
        expect(feed.at(-1)).toBe('⚒️ Ana forjou Aurora gastando 6× Ferro.');
    });
    it('falta material: nada é gasto, a peça não sai e o pedido continua', async () => {
        const r = await forjar([{ id: 1, qtd: 11 }]);
        expect(r.erro).toBe('Falta Ferro (tem 10 de 11).');
        expect(inv('Ana')).toEqual([ferro(10)]);
        expect(Object.keys(itens().pedidos)).toHaveLength(1);
    });
});

describe('troca entre jogadores', () => {
    const oferecer = async (pede = [{ nome: 'prata', qtd: 2 }]) => { como('Ana'); const r = await s.oferecerTroca({ para: 'Bia', oferta: [{ id: 1, qtd: 4 }], pede }, {}); return { r, t: unico(itens().trocas) }; };
    const total = (n) => (inv('Ana') ? quantosTem(inv('Ana'), n) : 0) + (inv('Bia') ? quantosTem(inv('Bia'), n) : 0) + Object.values(itens().trocas || {}).reduce((x, t) => x + quantosTem(t.oferta, n), 0);
    it('o oferecido sai na hora e, ao aceitar, cada um recebe a sua parte', async () => {
        const { t } = await oferecer();
        expect(quantosTem(inv('Ana'), 'Ferro')).toBe(6);
        como('Bia');
        const [a, b] = await Promise.all([s.aceitarTroca(t), s.aceitarTroca(t)]);
        expect([a.ok, b.ok].sort()).toEqual([false, true]);
        expect([quantosTem(inv('Ana'), 'Prata'), quantosTem(inv('Bia'), 'Ferro'), quantosTem(inv('Bia'), 'Prata')]).toEqual([2, 4, 1]);
        expect([total('Ferro'), total('Prata')]).toEqual([10, 3]);
    });
    it('não tem o que foi pedido: nada muda e a oferta continua', async () => {
        const { t } = await oferecer([{ nome: 'Prata', qtd: 9 }]);
        como('Bia');
        expect((await s.aceitarTroca(t)).ok).toBe(false);
        expect(Object.keys(itens().trocas)).toHaveLength(1);
        expect([total('Ferro'), total('Prata')]).toEqual([10, 3]);
    });
    it('recusar e desistir devolvem; quem não é da troca não mexe', async () => {
        const { t } = await oferecer();
        como('Natsu');
        expect((await s.encerrarTroca(t)).ok).toBe(false);
        como('Bia');
        expect((await s.encerrarTroca(t)).ok).toBe(true);
        expect(quantosTem(inv('Ana'), 'Ferro')).toBe(10);
        expect((await s.encerrarTroca(t)).ok).toBe(false); // já resolvida: não devolve duas vezes
        expect(total('Ferro')).toBe(10);
    });
    it('desistir devolve a arma com o mesmo id (o Poder preso a ela não se solta)', async () => {
        inv('Ana').push({ id: 77, nome: 'Katana', tipo: 'arma', raridade: 'rara' });
        como('Ana');
        await s.oferecerTroca({ para: 'Bia', oferta: [{ id: 77, qtd: 1 }], pede: [] }, {});
        expect(inv('Ana').some(i => i.id === 77)).toBe(false);
        await s.encerrarTroca(unico(itens().trocas));
        expect(inv('Ana').find(i => i.nome === 'Katana').id).toBe(77);
    });
    it('raridade pedida vale; sem ela, sai a mais comum', async () => {
        const katanas = () => [{ id: 7, nome: 'Katana', tipo: 'arma', raridade: 'rara' }, { id: 8, nome: 'Katana', tipo: 'arma', raridade: 'comum' }];
        inv('Bia').push(...katanas());
        let { t } = await oferecer([{ nome: 'Katana', qtd: 1 }]);
        como('Bia');
        await s.aceitarTroca(t);
        expect(inv('Bia').filter(i => i.nome === 'Katana').map(i => i.raridade)).toEqual(['rara']);
        inv('Bia').push(katanas()[1]);
        ({ t } = await oferecer([{ nome: 'Katana', qtd: 1, raridade: 'rara' }]));
        como('Bia');
        await s.aceitarTroca(t);
        expect(inv('Bia').filter(i => i.nome === 'Katana').map(i => i.raridade)).toEqual(['comum']);
    });
    it('falhou tudo no meio: o Feed conta o que estava guardado', async () => {
        const { t } = await oferecer();
        como('Bia');
        banco.recusar = /Ana\/inventario/;
        const gravarDeNovo = banco.recusar;
        banco.recusar = { test: c => gravarDeNovo.test(c) || (/trocas/.test(c) && !itens().trocas?.[t.id]) };
        const r = await s.encerrarTroca(t);
        expect(r.erro).toMatch(/Avise o Mestre: estava guardado 4× Ferro/);
        expect(feed.at(-1)).toMatch(/entregue de novo: 4× Ferro/);
    });
    it('a ficha de quem ofereceu sumiu: o Mestre limpa a troca', async () => {
        const { t } = await oferecer();
        delete banco.dados.mesas.m.personagens.Ana;
        como('Natsu', true);
        expect((await s.encerrarTroca(t)).aviso).toMatch(/não existe mais/);
        expect(itens().trocas).toEqual({});
    });
    it('o servidor recusou abrir a troca: os itens voltam', async () => {
        banco.recusar = /trocas/;
        const { r } = await oferecer();
        expect(r.ok).toBe(false);
        expect(quantosTem(inv('Ana'), 'Ferro')).toBe(10);
    });
    it('o pagamento não chegou: fica esperando como presente, nada se perde', async () => {
        const { t } = await oferecer();
        como('Bia');
        banco.recusar = /Ana\/inventario/;
        const r = await s.aceitarTroca(t);
        expect(r.aviso).toMatch(/esperando Ana/);
        expect([total('Ferro'), total('Prata')]).toEqual([10, 3]);
    });
});

describe('taxas e catálogo do Mestre', () => {
    it('converter usa a taxa; sem material não sai nada', async () => {
        como('Natsu', true);
        await s.salvarTaxas({ id: 'taxa_1', de: 'Ferro', deQtd: 3, para: 'Aço', paraQtd: 1 }, {});
        const taxa = itens().taxas.taxa_1;
        como('Ana');
        expect((await s.converterMaterial(taxa, 3, catalogoBase())).ok).toBe(true);
        expect([quantosTem(inv('Ana'), 'Ferro'), quantosTem(inv('Ana'), 'Aço')]).toEqual([1, 3]);
        expect((await s.converterMaterial(taxa, 1, catalogoBase())).erro).toMatch(/Falta Ferro/);
    });
    it('criar, esconder, mostrar e apagar; jogador não mexe', async () => {
        const novo = { id: 'item_1_1', nome: 'Peitoral', grupo: 'armaduras', versoes: { 'avançada': {}, 'lendaria (Longuinus)': {} } };
        como('Ana');
        expect((await s.salvarEntrada(novo, {})).ok).toBe(false);
        como('Natsu', true);
        expect((await s.salvarEntrada(novo, {})).ok).toBe(true);
        await s.apagarEntrada(base('Katana'));
        const lista = montarCatalogo(itens());
        expect(Object.keys(acharPorNome(lista, 'Peitoral').versoes)).toHaveLength(2);
        expect(acharPorNome(lista, 'Katana')).toBeNull();
        await s.mostrarEntrada('base_katana');
        await s.apagarEntrada(acharPorNome(lista, 'Peitoral'));
        expect(acharPorNome(montarCatalogo(itens()), 'Katana')).toBeTruthy();
        expect(acharPorNome(montarCatalogo(itens()), 'Peitoral')).toBeNull();
    });
});
