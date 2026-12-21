import { describe, it, expect, vi } from 'vitest';
import { executarFerramenta } from './sextaFeiraFerramentas.js';
import { pastaDoElemento, comPastaDoElemento } from './sextaFeiraCriacao.js';

describe('pastaDoElemento / comPastaDoElemento', () => {
    it.each([['fogo', 'Fogo'], ['ÁGUA', 'Agua'], ['  vácuo  verdadeiro ', 'Vacuo Verdadeiro'], ['Luz', 'Luz'], ['', 'Neutro'], [undefined, 'Neutro']])('%s → %s', (e, p) => {
        expect(pastaDoElemento({ elemento: e })).toBe(p);
    });
    it('"/" não vira subpasta', () => { expect(pastaDoElemento({ elemento: 'Fogo/Gelo' })).toBe('Fogo-Gelo'); });
    it('objeto nulo → Neutro', () => { expect(pastaDoElemento(null)).toBe('Neutro'); });
    it('pasta existente é mantida (mesmo objeto); sem pasta devolve cópia', () => {
        const a = { elemento: 'Fogo', pasta: 'Minhas' };
        expect(comPastaDoElemento(a)).toBe(a);
        const b = { elemento: 'Fogo', pasta: '  ' };
        expect(comPastaDoElemento(b)).toEqual({ elemento: 'Fogo', pasta: 'Fogo' });
        expect(b.pasta).toBe('  ');
        expect(comPastaDoElemento(null)).toBe(null);
    });
});

const ficha = () => ({
    bio: {}, vida: { base: 5000000 }, mana: { base: 50000000 }, aura: { base: 50000000 }, chakra: { base: 50000000 }, corpo: { base: 50000000 },
    forca: { base: 1000000 }, poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combos: [], followUps: [], combate: {},
});
const estado = () => ({
    meuNome: 'Ana', isMestre: false, minhaFicha: ficha(), personagens: {}, resumoTurnoMapa: { ordem: [] }, cenario: { lista: {} },
    feedCombate: [], divisorPoderMesa: 1, capitulosPresente: [], capitulosFuturo: [],
});
function ctx() {
    const cartoes = [];
    let n = 0;
    return {
        cartoes,
        registrarProposta: vi.fn(async ({ substitui, ...p }) => { const id = `p${n++}`; cartoes.push({ id, ...p, estado: 'nova' }); return id; }),
        cartoesDaConversa: () => cartoes,
    };
}
const BASE = { nome: 'Golpe', categoria: 'habilidade', dadosQtd: 2, dadosFaces: 6, custoPercentual: 5 };
const criar = async (args) => { const c = ctx(); const r = await executarFerramenta('propor_habilidade', { ...BASE, ...args }, estado(), c); return { c, r, obj: c.cartoes[0]?.objeto }; };
const ajustar = async (c, args) => { const r = await executarFerramenta('propor_habilidade', { editar: 'Golpe', ...args }, estado(), c); return { r, obj: c.cartoes.at(-1).objeto }; };

describe('propor_habilidade: pasta do elemento', () => {
    it('elemental vai para a pasta do elemento', async () => {
        expect((await criar({ vertente: 'Elemental', elemento: 'fogo' })).obj.pasta).toBe('Fogo');
    });
    it('sem elemento vai para Neutro', async () => { expect((await criar({})).obj.pasta).toBe('Neutro'); });
    it('pasta pedida é mantida', async () => {
        expect((await criar({ vertente: 'Elemental', elemento: 'Fogo', pasta: 'Clã' })).obj.pasta).toBe('Clã');
    });
    it('item não ganha pasta de elemento', async () => {
        const c = ctx();
        await executarFerramenta('propor_item', { nome: 'Espada', tipo: 'arma' }, estado(), c);
        expect(c.cartoes[0].objeto.pasta || '').toBe('');
    });
    it('ajuste que troca o elemento move a pasta automática', async () => {
        const { c } = await criar({ vertente: 'Elemental', elemento: 'Fogo' });
        const { r, obj } = await ajustar(c, { elemento: 'Gelo' });
        expect(r.ok).toBe(true);
        expect(obj).toMatchObject({ elemento: 'Gelo', pasta: 'Gelo' });
    });
    it('ajuste não move pasta escolhida à mão', async () => {
        const { c } = await criar({ vertente: 'Elemental', elemento: 'Fogo', pasta: 'Clã' });
        expect((await ajustar(c, { elemento: 'Gelo' })).obj.pasta).toBe('Clã');
    });
    it('ajuste com pasta explícita vence', async () => {
        const { c } = await criar({ vertente: 'Elemental', elemento: 'Fogo' });
        expect((await ajustar(c, { elemento: 'Gelo', pasta: 'Outra' })).obj.pasta).toBe('Outra');
    });
    it('ajuste sem mexer no elemento mantém a pasta', async () => {
        const { c } = await criar({ vertente: 'Elemental', elemento: 'Fogo' });
        expect((await ajustar(c, { dadosQtd: 4 })).obj.pasta).toBe('Fogo');
    });
});
