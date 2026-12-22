// 📦 Lote (propor_varias_*): declarações, execução e contagem no progresso.
import { describe, it, expect, vi } from 'vitest';
import { executarFerramenta } from './sextaFeiraFerramentas.js';
import { DECLARACOES_CRIACAO, FERRAMENTA_DO_LOTE, MAX_LOTE, TIPOS_SO_MESTRE, TIPO_POR_FERRAMENTA } from './sextaFeiraCriacao.js';
import { avancarProgresso, progressoInicial, rotuloDaFerramenta } from './progressoSexta.js';

const LOTES = ['propor_varias_habilidades', 'propor_varias_magias', 'propor_varios_itens'];
const decl = (n) => DECLARACOES_CRIACAO.find(d => d.name === n);

describe('declarações de lote', () => {
    it('MAX_LOTE e o mapa lote → individual', () => {
        expect(MAX_LOTE).toBe(10);
        expect(FERRAMENTA_DO_LOTE).toEqual({ propor_varias_habilidades: 'propor_habilidade', propor_varias_magias: 'propor_magia', propor_varios_itens: 'propor_item' });
        Object.values(FERRAMENTA_DO_LOTE).forEach(b => expect(TIPOS_SO_MESTRE).not.toContain(TIPO_POR_FERRAMENTA[b]));
    });
    it.each(LOTES)('%s: array de objetos, sem campos de edição/alvo nem esquemas grandes', (nome) => {
        const d = decl(nome);
        expect(d.parameters.type).toBe('OBJECT');
        expect(d.parameters.required).toEqual(['itens']);
        expect(d.parameters.properties.alvo).toBeDefined();
        expect(d.parameters.properties.substitui).toBeUndefined();
        expect(d.parameters.properties.editar).toBeUndefined();
        const { itens } = d.parameters.properties;
        expect(itens.type).toBe('ARRAY');
        expect(itens.items.type).toBe('OBJECT');
        const props = itens.items.properties;
        ['substitui', 'editar', 'alvo', 'gatilhos', 'efeitos', 'efeitosPassivos', 'suporte', 'aplicaEstados'].forEach(k => expect(props[k]).toBeUndefined());
        Object.values(props).forEach(v => expect(JSON.stringify(v).length).toBeLessThanOrEqual(1000));
        itens.items.required.forEach(k => expect(props[k]).toBeDefined());
        expect(itens.items.required).toEqual(decl(FERRAMENTA_DO_LOTE[nome]).parameters.required);
        expect(JSON.stringify(d).length).toBeLessThan(8000);
    });
    it('a ferramenta individual não perdeu campos ao montar o lote', () => {
        ['substitui', 'editar', 'alvo', 'suporte'].forEach(k => expect(decl('propor_magia').parameters.properties[k]).toBeDefined());
        expect(decl('propor_habilidade').parameters.properties.gatilhos).toBeDefined();
    });
});

const ficha = () => ({
    bio: {}, vida: { base: 5000000 }, mana: { base: 50000000 }, aura: { base: 50000000 }, chakra: { base: 50000000 }, corpo: { base: 50000000 },
    forca: { base: 1000000 }, poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combos: [], followUps: [], combate: {},
});
const estado = (over = {}) => ({
    meuNome: 'Ana', isMestre: false, minhaFicha: ficha(), personagens: { Bruno: ficha(), Caio: ficha() }, resumoTurnoMapa: { ordem: [] }, cenario: { lista: {} },
    feedCombate: [], divisorPoderMesa: 1, capitulosPresente: [], capitulosFuturo: [], ...over,
});
const mestre = () => estado({ isMestre: true, meuNome: 'Mestre' });
function ctx() {
    const cartoes = [];
    return {
        cartoes,
        registrarProposta: vi.fn(async ({ substitui, ...p }) => { const id = `p${cartoes.length}`; cartoes.push({ id, ...p, substitui, estado: 'nova' }); return id; }),
        cartoesDaConversa: () => cartoes,
    };
}
const magia = (nome, extra = {}) => ({ nome, elemento: 'Fogo', ...extra });
const rodar = async (nome, args, est = estado()) => { const c = ctx(); const r = await executarFerramenta(nome, args, est, c); return { r, c }; };

describe('executarFerramenta: lote', () => {
    it('um cartão por item, na ordem e com os nomes originais; resposta enxuta', async () => {
        const nomes = ['Bola de Fogo (Kai)', 'Lâmina Ígnea ♨', 'Chuva'];
        const { r, c } = await rodar('propor_varias_magias', { itens: nomes.map(n => magia(n)) });
        expect(r).toMatchObject({ ok: true, criados: 3 });
        expect(c.registrarProposta).toHaveBeenCalledTimes(3);
        expect(c.cartoes.map(x => x.objeto.nome)).toEqual(nomes);
        expect(c.cartoes.every(x => x.tipo === 'magia' && x.alvo === 'Ana')).toBe(true);
        expect(r.cartoes.map(x => x.proposta)).toEqual(['p0', 'p1', 'p2']);
        r.cartoes.forEach(x => expect(x.referencias).toBeUndefined());
        expect(r.faltaram).toBeUndefined();
    });
    it.each([
        ['propor_varias_habilidades', { nome: 'A', categoria: 'habilidade', vertente: 'Elemental', elemento: 'gelo' }, 'poder'],
        ['propor_varios_itens', { nome: 'Espada', tipo: 'arma' }, 'item'],
    ])('%s gera o tipo certo', async (fn, item, tipo) => {
        const { r, c } = await rodar(fn, { itens: [item] });
        expect(r.criados).toBe(1);
        expect(c.cartoes[0].tipo).toBe(tipo);
    });
    it('poderes recebem a pasta do elemento (ou Neutro); pasta pedida fica', async () => {
        const { c } = await rodar('propor_varias_habilidades', { itens: [
            { nome: 'A', categoria: 'habilidade', vertente: 'Elemental', elemento: 'fogo' },
            { nome: 'B', categoria: 'habilidade' },
            { nome: 'C', categoria: 'habilidade', pasta: 'Clã' },
        ] });
        expect(c.cartoes.map(x => x.objeto.pasta)).toEqual(['Fogo', 'Neutro', 'Clã']);
    });
    it('editar/substitui dentro do item são ignorados: saem cartões novos', async () => {
        const c = ctx();
        await executarFerramenta('propor_magia', magia('Chama'), estado(), c);
        const r = await executarFerramenta('propor_varias_magias', { editar: 'Chama', substitui: 'p0', itens: [magia('Chama', { editar: 'Chama', substitui: 'p0' })] }, estado(), c);
        expect(r.criados).toBe(1);
        expect(c.cartoes).toHaveLength(2);
        expect(c.cartoes[1].substitui).toBeFalsy();
    });
    it('alvo do topo vale para quem não tem; o do item ganha', async () => {
        const { c } = await rodar('propor_varias_magias', { alvo: 'Bruno', itens: [magia('A'), magia('B', { alvo: 'Caio' }), magia('C', { alvo: '' })] }, mestre());
        expect(c.cartoes.map(x => x.alvo)).toEqual(['Bruno', 'Caio', 'Bruno']);
        c.cartoes.forEach(x => expect(x.objeto.alvo).toBeUndefined());
    });
    it('jogador com item para outro personagem: erro só daquele item, ok geral', async () => {
        const { r, c } = await rodar('propor_varias_magias', { itens: [magia('Minha'), magia('Dele', { alvo: 'Bruno' })] });
        expect(r).toMatchObject({ ok: true, criados: 1 });
        expect(r.cartoes[1]).toMatchObject({ nome: 'Dele' });
        expect(r.cartoes[1].erro).toMatch(/próprio personagem/);
        expect(r.cartoes[1].proposta).toBeUndefined();
        expect(c.cartoes).toHaveLength(1);
    });
    it('item incompleto e falha ao registrar aparecem como erro do item', async () => {
        const c = ctx();
        const original = c.registrarProposta.getMockImplementation();
        c.registrarProposta.mockImplementation(async (p) => { if (p.objeto.nome === 'Quebra') throw new Error('boom'); return original(p); });
        const r = await executarFerramenta('propor_varias_magias', { itens: [magia('Ok'), magia('Quebra'), { elemento: 'Fogo' }] }, estado(), c);
        expect(r.criados).toBe(1);
        expect(r.cartoes[1].erro).toMatch(/boom/);
        expect(r.cartoes[2].erro).toBeTruthy();
    });
    it('nenhum sucesso → { erro } curto com os nomes', async () => {
        const { r, c } = await rodar('propor_varias_magias', { alvo: 'Bruno', itens: Array.from({ length: 10 }, (_, i) => magia(`T${i}`)) });
        expect(r.ok).toBeUndefined();
        expect(r.erro).toContain('T0');
        expect(r.erro.length).toBeLessThanOrEqual(600);
        expect(c.registrarProposta).not.toHaveBeenCalled();
    });
    it.each([[undefined], [{}], [{ itens: [] }], [{ itens: 'x' }], [{ itens: [null, 'a', 3] }]])('lista inválida %j → erro', async (args) => {
        const { r, c } = await rodar('propor_varias_magias', args);
        expect(r.erro).toMatch(/itens/);
        expect(c.registrarProposta).not.toHaveBeenCalled();
    });
    it('exatamente 10 itens: sem "faltaram"', async () => {
        const { r } = await rodar('propor_varias_magias', { itens: Array.from({ length: 10 }, (_, i) => magia(`T${i}`)) });
        expect(r.criados).toBe(10);
        expect(r.faltaram).toBeUndefined();
    });
    it('13 itens: só 10 criados e nota do resto', async () => {
        const { r, c } = await rodar('propor_varias_magias', { itens: Array.from({ length: 13 }, (_, i) => magia(`T${i}`)) });
        expect(r.criados).toBe(10);
        expect(c.cartoes.at(-1).objeto.nome).toBe('T9');
        expect(r.faltaram).toMatch(/^3 item/);
    });
    it('não muta os argumentos', async () => {
        const args = { alvo: 'Ana', itens: [magia('A', { editar: 'x' })] };
        const antes = JSON.stringify(args);
        await rodar('propor_varias_magias', args);
        expect(JSON.stringify(args)).toBe(antes);
    });
});

describe('avancarProgresso com lote', () => {
    const passo = (nome, quantidade) => avancarProgresso(progressoInicial('conversa', 0), { tipo: 'ferramenta', nome, quantidade });
    it('lote soma por item, com teto de 10 e piso 1', () => {
        expect(passo('propor_varias_magias', 4).criacoes).toBe(4);
        expect(passo('propor_varios_itens', 25).criacoes).toBe(10);
        [undefined, 0, -3, 'x', NaN].forEach(q => expect(passo('propor_varias_habilidades', q).criacoes).toBe(1));
        expect(passo('propor_varias_magias', 4).consultas).toBe(0);
    });
    it('propor_npc com quantidade 5 (inventário) soma 1; consulta soma 0', () => {
        expect(passo('propor_npc', 5).criacoes).toBe(1);
        expect(passo('consultar_ficha', 5)).toMatchObject({ criacoes: 0, consultas: 1 });
    });
    it('os lotes têm rótulo próprio', () => {
        LOTES.forEach(n => expect(rotuloDaFerramenta(n)).toMatch(/^📦/));
    });
});
