import { describe, it, expect, vi } from 'vitest';
import { executarFerramenta } from './sextaFeiraFerramentas.js';
import { normalizarProposta } from './sextaFeiraCriacao.js';
import { separarHabilidadesDoPoder } from './migrarHabilidadesDoPoder.js';
import { verificarPedidoDeEdicao } from './pedidoEdicao.js';

const fichaBase = (over = {}) => ({
    bio: {}, vida: { base: 5000000, atual: 5000000 }, mana: { base: 5e7, atual: 5e7 }, aura: { base: 5e7, atual: 5e7 },
    chakra: { base: 5e7, atual: 5e7 }, corpo: { base: 5e7, atual: 5e7 }, forca: { base: 1e6 },
    poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combos: [], followUps: [], combate: {}, supressaoPoder: 100, ...over,
});
const estado = (over = {}) => ({
    meuNome: 'Ana', isMestre: true, podeVerFuturo: false, minhaFicha: fichaBase(), personagens: {},
    resumoTurnoMapa: { ordem: [], turnoAtualIndex: 0 }, cenario: {}, feedCombate: [], divisorPoderMesa: 1, capitulosPresente: [], capitulosFuturo: [], ...over,
});
const ctx = () => {
    const feitos = [];
    return { feitos, registrarProposta: vi.fn(async (p) => { const id = `p${feitos.length}`; feitos.push({ id, estado: 'nova', ...p }); return id; }), cartoesDaConversa: () => feitos };
};
const comSharingan = () => {
    const { objeto } = normalizarProposta('poder', {
        nome: 'Sharingan', categoria: 'ocular', descricao: 'olho',
        habilidades: [
            { nome: 'Genjutsu', tipo: 'acao', descricao: 'ilusão forte', dano: { valor: '2d10' }, custo: { modo: 'fixo', valor: 50, energia: 'chakra' } },
            { nome: 'Ver Fraquezas', tipo: 'bonus', descricao: 'vê' },
            { nome: 'Visão de Fluxo', tipo: 'passiva', descricao: 'fluxo' },
        ],
    });
    return estado({ minhaFicha: fichaBase({ poderes: separarHabilidadesDoPoder({ ...objeto, id: 1 }) }) });
};
const ARGS = {
    editar: 'Sharingan',
    habilidades: [{ nome: 'Genjutsu', dano: { valor: '3d10' } }, { nomeAtual: 'Ver Fraquezas', nome: 'Olho Analítico' }, { nome: 'Cópia Perfeita', tipo: 'reacao', descricao: 'copia' }],
    removerHabilidades: ['Visão de Fluxo'],
};
const rodar = (c, e, a) => executarFerramenta('propor_habilidade', a, e, c);
const inicial = async () => { const c = ctx(); const e = comSharingan(); const r = await rodar(c, e, ARGS); expect(r.ok).toBe(true); return { c, e, r }; };
const ultimo = (c) => c.feitos[c.feitos.length - 1].edicao;
const nomes = (l) => l.map(x => x.nome);
const atualizada = (ed, nome) => ed.filhas.atualizar.find(u => u.nome === nome);

describe('propor_habilidade editando as habilidades de dentro', () => {
    it('1 criar, 2 atualizar, 1 remover e a descrição do Genjutsu fica', async () => {
        const { c } = await inicial();
        const ed = ultimo(c);
        expect(nomes(ed.filhas.criar)).toEqual(['Cópia Perfeita']);
        expect(nomes(ed.filhas.atualizar)).toEqual(['Genjutsu', 'Olho Analítico']);
        expect(nomes(ed.filhas.remover)).toEqual(['Visão de Fluxo']);
        const g = atualizada(ed, 'Genjutsu');
        expect(g.chaves).toEqual(['direto']);
        expect(g.depois.direto.dano.valor).toBe('3d10');
        expect(ed.habilidades[0].hab.descricao).toBe('ilusão forte');
        expect(atualizada(ed, 'Olho Analítico').chaves).toEqual(['nome']);
    });
    it('removerHabilidades no ajuste tira a nova do plano', async () => {
        const { c, e } = await inicial();
        const r = await rodar(c, e, { editar: c.feitos[0].id, removerHabilidades: ['Cópia Perfeita'] });
        expect(r.ok).toBe(true);
        const ed = ultimo(c);
        expect(ed.filhas.criar).toEqual([]);
        expect(ed.filhas.atualizar).toHaveLength(2);
        expect(nomes(ed.filhas.remover)).toEqual(['Visão de Fluxo']);
        expect(c.feitos[1].substitui).toBe('p0');
    });
    it('mandar de novo a habilidade marcada para sair cancela a remoção', async () => {
        const { c, e } = await inicial();
        const r = await rodar(c, e, { editar: c.feitos[0].id, habilidades: [{ nome: 'Visão de Fluxo', descricao: 'x' }] });
        expect(r.ok).toBe(true);
        const ed = ultimo(c);
        expect(ed.filhas.remover).toEqual([]);
        expect(atualizada(ed, 'Visão de Fluxo').depois.descricao).toBe('x');
        expect(nomes(ed.filhas.criar)).toEqual(['Cópia Perfeita']);
    });
    it('ajuste do cartão sem tocar nas habilidades mantém o plano', async () => {
        const { c, e } = await inicial();
        await rodar(c, e, { editar: c.feitos[0].id, descricao: 'novo' });
        expect(ultimo(c).filhas).toEqual(c.feitos[0].edicao.filhas);
    });
    it('ajuste parcial de habilidade que já existe mantém a mudança anterior (vale por cima)', async () => {
        const { c, e } = await inicial();
        await rodar(c, e, { editar: c.feitos[0].id, habilidades: [{ nome: 'Genjutsu', descricao: 'outra' }] });
        const g = atualizada(ultimo(c), 'Genjutsu');
        expect(g.depois.descricao).toBe('outra');
        expect(g.depois.direto?.dano?.valor).toBe('3d10');
    });
    it('ajuste parcial de habilidade nova mantém o que o cartão já trazia', async () => {
        const { c, e } = await inicial();
        await rodar(c, e, { editar: c.feitos[0].id, habilidades: [{ nome: 'Cópia Perfeita', efeitoMesa: 'copia um golpe' }] });
        const nova = ultimo(c).filhas.criar[0];
        expect(nova.descricao).toBe('copia');
        expect(nova.tipoAcao).toBe('reacao');
    });
    it('ajuste pelo nome NOVO de uma renomeada continua sendo a mesma habilidade', async () => {
        const { c, e } = await inicial();
        await rodar(c, e, { editar: c.feitos[0].id, habilidades: [{ nome: 'Olho Analítico', descricao: 'analisa' }] });
        const ed = ultimo(c);
        expect(nomes(ed.filhas.criar)).toEqual(['Cópia Perfeita']);
        expect(atualizada(ed, 'Olho Analítico').chaves.sort()).toEqual(['descricao', 'nome']);
    });
    it('custo tirado no cartão continua tirado depois de outro ajuste', async () => {
        const c = ctx(); const e = comSharingan();
        await rodar(c, e, { editar: 'Sharingan', habilidades: [{ nome: 'Genjutsu', custo: null }] });
        expect(atualizada(ultimo(c), 'Genjutsu').chaves).toContain('custoPorTurno');
        await rodar(c, e, { editar: c.feitos[0].id, descricao: 'novo' });
        expect(atualizada(ultimo(c), 'Genjutsu')?.chaves).toContain('custoPorTurno');
    });
    it('remover no ajuste a habilidade renomeada (pelo nome novo)', async () => {
        const { c, e } = await inicial();
        await rodar(c, e, { editar: c.feitos[0].id, removerHabilidades: ['Olho Analítico'] });
        const ed = ultimo(c);
        expect(nomes(ed.filhas.atualizar)).toEqual(['Genjutsu']);
    });
    it('ver_item_da_ficha devolve habilidadesDeDentro', async () => {
        const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', item: 'Sharingan' }, comSharingan(), ctx());
        expect(r.habilidadesDeDentro.map(h => h.nome)).toEqual(['Genjutsu', 'Ver Fraquezas', 'Visão de Fluxo']);
        expect(r.habilidadesDeDentro[0].custo).toMatchObject({ valor: 50 });
    });
    it('cartão novo com o mesmo nome de item da ficha avisa sobre editar', async () => {
        const r = await rodar(ctx(), comSharingan(), { nome: 'sharingan', categoria: 'ocular' });
        expect(r.ok).toBe(true);
        expect(JSON.stringify(r)).toMatch(/editar = /);
    });
    it('cartão novo com nome inédito não avisa', async () => {
        const r = await rodar(ctx(), comSharingan(), { nome: 'Rinnegan', categoria: 'ocular' });
        expect(JSON.stringify(r)).not.toMatch(/este cartão criaria outro/);
    });
});

describe('verificarPedidoDeEdicao com habilidades de dentro', () => {
    const pedidoDe = (c) => { const p = c.feitos[0]; return JSON.parse(JSON.stringify({ tipo: p.tipo, objeto: p.objeto, alvo: p.alvo, edicao: p.edicao })); };
    it('pedido só com filhas é válido e recalcula o mesmo plano', async () => {
        const { c, e } = await inicial();
        expect(c.feitos[0].edicao.chaves).toEqual([]);
        const v = verificarPedidoDeEdicao(pedidoDe(c), e.minhaFicha);
        expect(v.erro).toBeUndefined();
        expect(v.chaves).toEqual([]);
        expect(v.filhas.atualizar.map(u => [u.nome, u.chaves])).toEqual(c.feitos[0].edicao.filhas.atualizar.map(u => [u.nome, u.chaves]));
        expect(nomes(v.filhas.criar)).toEqual(['Cópia Perfeita']);
        expect(nomes(v.filhas.remover)).toEqual(['Visão de Fluxo']);
    });
    it('não usa o plano enviado; filhaId desconhecido vira criação', async () => {
        const { c, e } = await inicial();
        const pedido = pedidoDe(c);
        pedido.edicao.filhas = { criar: [], atualizar: [], remover: [{ id: 1 }] };
        pedido.edicao.habilidades[0].filhaId = 'forjado';
        const v = verificarPedidoDeEdicao(pedido, e.minhaFicha);
        expect(nomes(v.filhas.criar)).toContain('Genjutsu');
        expect(v.filhas.remover.map(r => String(r.id))).not.toContain('1');
    });
    it('filhas que nada mudam e sem chaves: erro', async () => {
        const { c, e } = await inicial();
        const pedido = pedidoDe(c);
        pedido.edicao.habilidades = [];
        pedido.edicao.removerHabilidades = ['Nada'];
        expect(verificarPedidoDeEdicao(pedido, e.minhaFicha).erro).toMatch(/não muda nada/);
    });
});
