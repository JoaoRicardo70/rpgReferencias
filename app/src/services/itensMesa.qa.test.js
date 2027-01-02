import { describe, it, expect, beforeEach, vi } from 'vitest';

const banco = vi.hoisted(() => ({ dados: {}, recusar: null, vazioAntes: false }));
vi.mock('firebase/database', () => {
    const partes = c => c.split('/');
    const ler = (c) => partes(c).reduce((o, k) => (o && o[k] !== undefined ? o[k] : null), banco.dados);
    const escrever = (c, v) => {
        if (banco.recusar && banco.recusar(c)) throw new Error('PERMISSION_DENIED');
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
            const atual = ler(c);
            const novo = f(atual === null ? null : JSON.parse(JSON.stringify(atual)));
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
import { catalogoBase } from '../core/catalogoItens';
import { quantosTem, listaDoInventario } from '../core/mochilaItens';
import * as s from './itensMesa';

const mat = (id, nome, quantidade) => ({ id, nome, tipo: 'mundano', raridade: 'comum', quantidade, desc: '' });
const mesa = () => banco.dados.mesas.m;
const como = (nome, isMestre = false) => useStore.setState({ mesaId: 'm', meuNome: nome, isMestre, personagens: mesa().personagens });
const itens = () => mesa().itens || {};
const NOMES = ['Ana', 'Bia', 'Caio'];
const inv = n => mesa().personagens[n] && mesa().personagens[n].inventario;
const total = nome => NOMES.reduce((x, n) => x + quantosTem(inv(n), nome), 0) + Object.values(itens().trocas || {}).reduce((x, t) => x + quantosTem(t.oferta, nome), 0);

beforeEach(() => {
    feed.length = 0; banco.recusar = null; banco.vazioAntes = false;
    banco.dados = { mesas: { m: { personagens: {
        Ana: { nome: 'Ana', inventario: [mat(1, 'Ferro', 40), mat(2, 'Prata', 7)] },
        Bia: { nome: 'Bia', inventario: [mat(3, 'Prata', 12), mat(4, 'Ferro', 5)] },
        Caio: { nome: 'Caio', inventario: [mat(5, 'Ouro', 6)] },
    } } } };
});

// gerador determinístico
const sorteador = (semente) => { let x = semente; return (n) => { x = (x * 48271) % 2147483647; return x % n; }; };

describe('conservação em sequências aleatórias com falhas', () => {
    it.each([1, 7, 13, 99, 1234, 5555, 8080, 31337])('semente %i: uma gravação falhando por vez não perde nem duplica', async (semente) => {
        const d = sorteador(semente);
        const materiais = ['Ferro', 'Prata', 'Ouro', 'Aço'];
        const esperado = Object.fromEntries(materiais.map(n => [n, total(n)]));
        const dec = () => [1, 2, 0.5, 0.1, 3, 100][d(6)];
        for (let passo = 0; passo < 150; passo++) {
            banco.vazioAntes = !!d(2);
            const falhaEm = d(3) === 0 ? d(3) : -1; // falha a 1ª, 2ª ou 3ª gravação desta operação
            let n = 0;
            const armar = () => { banco.recusar = () => n++ === falhaEm; };
            const quem = NOMES[d(3)];
            const trocas = Object.values(itens().trocas || {});
            const op = d(6);
            const jaAvisados = feed.length;
            let log = `passo ${passo} op ${op} falha ${falhaEm}`;
            if (op === 0) {
                como(quem);
                const bolsa = listaDoInventario(inv(quem));
                if (!bolsa.length) continue;
                const i = bolsa[d(bolsa.length)];
                armar();
                await s.oferecerTroca({ para: NOMES[d(3)], oferta: [{ id: i.id, qtd: dec() }], pede: d(2) ? [{ nome: materiais[d(3)], qtd: dec() }] : [] }, { trocas: itens().trocas });
            } else if (op === 1 && trocas.length) {
                const t = trocas[d(trocas.length)];
                como(t.para); armar();
                await Promise.all([s.aceitarTroca(t), d(2) ? s.aceitarTroca(t) : null]);
            } else if (op === 2 && trocas.length) {
                const t = trocas[d(trocas.length)];
                como(d(2) ? t.de : t.para); armar();
                await Promise.all([s.encerrarTroca(t), d(2) ? s.encerrarTroca(t) : null]);
            } else if (op === 3) {
                como(quem); armar();
                const vezes = 1 + d(3);
                const r = await s.converterMaterial({ id: 'taxa_1', de: 'Ferro', deQtd: 3, para: 'Aço', paraQtd: 1 }, vezes, catalogoBase());
                if (r.ok) { esperado.Ferro -= 3 * vezes; esperado['Aço'] += vezes; }
            } else if (op === 4) {
                como(quem);
                await s.pedirForja({ nome: 'Peça', ideia: 'i', tipoItem: 'arma', materiais: [] }, {});
            } else if (op === 5) {
                const p = Object.values(itens().pedidos || {})[0];
                if (!p) continue;
                como('GM', true);
                const i = listaDoInventario(inv(p.de)).find(x => materiais.includes(x.nome));
                const gasto = i ? [{ id: i.id, qtd: dec() }] : [];
                armar();
                const r = await s.aprovarForja(p, { item: { nome: 'Peça', tipo: 'arma', quantidade: 1 }, gastos: gasto });
                if (r.ok && i) esperado[i.nome] -= gasto[0].qtd;
            }
            banco.recusar = null;
            // Último recurso previsto no código: se nem devolver a troca à lista deu, o Feed avisa o Mestre; desconta o que ele teria de reentregar.
            feed.slice(jaAvisados).filter(t => t.includes('se perdeu no meio')).forEach(() => {
                trocas.filter(t => !(itens().trocas || {})[t.id]).forEach(t => materiais.forEach(m => { esperado[m] -= quantosTem(t.oferta, m); }));
            });
            materiais.forEach(m => expect(Math.round(total(m) * 100) / 100, `${log} ${m}\n${feed.slice(-2).join('\n')}`).toBeCloseTo(esperado[m], 5));
        }
    });
});

describe('limites, nomes e cliques', () => {
    it('aceitar sem ter o pedido não tira a troca do banco antes de conferir (uma gravação falha = itens guardados somem)', async () => {
        como('Ana');
        await s.oferecerTroca({ para: 'Bia', oferta: [{ id: 1, qtd: 4 }], pede: [{ nome: 'Ouro', qtd: 1 }] }, {});
        const t = Object.values(itens().trocas)[0];
        como('Bia');
        let n = 0;
        banco.recusar = c => /trocas/.test(c) && n++ === 1;
        await s.aceitarTroca(t);
        expect(total('Ferro')).toBe(45);
    });
    it('jogador com acento: pede, é aprovado, e o duplo tirar não avisa duas vezes', async () => {
        mesa().personagens['João'] = { nome: 'João' };
        como('João');
        await s.pedirItem({ entrada: catalogoBase()[0], raridade: 'comum', qtd: '0' }, {});
        const p = Object.values(itens().pedidos)[0];
        expect(p).toMatchObject({ de: 'João', qtd: 1 });
        como('GM', true);
        const [a, b] = await Promise.all([s.tirarPedido(p), s.tirarPedido(p)]);
        expect([a.ok, b.ok].sort()).toEqual([false, true]);
        expect(feed.filter(t => t.includes('negou'))).toHaveLength(1);
    });
    it('15 pedidos por jogador', async () => {
        como('Ana');
        const pedidos = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`ped_${i}`, { id: `ped_${i}`, de: 'Ana', tipo: 'forja', nome: 'n', ideia: 'i' }]));
        expect((await s.pedirForja({ nome: 'x', ideia: 'y' }, { pedidos })).erro).toMatch(/15 pedidos/);
    });
    it('oferta vazia, zero, negativa, para si mesmo ou acima do que tem: nada muda', async () => {
        como('Ana');
        for (const [para, qtd] of [['Bia', 0], ['Bia', -1], ['Bia', 41], ['Ana', 1], ['', 1]]) {
            expect((await s.oferecerTroca({ para, oferta: [{ id: 1, qtd }] }, {})).ok).toBe(false);
        }
        expect(quantosTem(inv('Ana'), 'Ferro')).toBe(40);
    });
    it('aprovar com o item já usado na forja em outro lugar: falta e o pedido volta', async () => {
        como('Ana');
        await s.pedirForja({ nome: 'x', ideia: 'y', materiais: [] }, {});
        como('GM', true);
        const r = await s.aprovarForja(Object.values(itens().pedidos)[0], { item: { nome: 'x', tipo: 'arma' }, gastos: [{ id: 404, qtd: 1 }] });
        expect(r.ok).toBe(false);
        expect(Object.keys(itens().pedidos)).toHaveLength(1);
    });
    it('pedir algo em troca com quantidade vazia ou zero não vira presente', async () => {
        como('Ana');
        for (const qtd of ['', '0']) {
            const r = await s.oferecerTroca({ para: 'Bia', oferta: [{ id: 1, qtd: 1 }], pede: [{ nome: 'Ouro', qtd }] }, {});
            const t = Object.values(itens().trocas || {}).at(-1);
            if (r.ok) expect(t.pede, `qtd=${JSON.stringify(qtd)}`).toHaveLength(1);
        }
    });
});
