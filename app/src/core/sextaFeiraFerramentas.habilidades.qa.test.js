import { describe, it, expect, vi } from 'vitest';
import { executarFerramenta } from './sextaFeiraFerramentas.js';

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
    return { feitos, registrarProposta: vi.fn(async (p) => { feitos.push({ id: `p${feitos.length}`, estado: 'nova', ...p }); return `p${feitos.length - 1}`; }), cartoesDaConversa: () => feitos };
};
const HABS = [{ nome: 'Genjutsu', tipo: 'acao', dano: { valor: '2d10' } }, { nome: 'Cópia Perfeita', tipo: 'reacao' }];
const existente = () => estado({ minhaFicha: fichaBase({ poderes: [{ id: 1, nome: 'Sharingan', categoria: 'ocular', descricao: 'olho', custoPercentual: 5 }] }) });

describe('propor_habilidade com habilidades', () => {
    it('Poder novo: o cartão leva as habilidades', async () => {
        const c = ctx();
        const r = await executarFerramenta('propor_habilidade', { nome: 'Sharingan', categoria: 'ocular', habilidades: HABS }, estado(), c);
        expect(r.ok).toBe(true);
        expect(r.resumo).toMatch(/2 habilidade\(s\) dentro/);
        expect(c.feitos[0].objeto.habilidades.map(h => h.nome)).toEqual(['Genjutsu', 'Cópia Perfeita']);
    });
    it('ajuste de cartão aberto preserva habilidades e ids', async () => {
        const c = ctx();
        await executarFerramenta('propor_habilidade', { nome: 'Sharingan', categoria: 'ocular', habilidades: HABS }, estado(), c);
        const r = await executarFerramenta('propor_habilidade', { editar: 'Sharingan', descricao: 'novo texto' }, estado(), c);
        expect(r.ok).toBe(true);
        expect(c.feitos[1].objeto.habilidades).toEqual(c.feitos[0].objeto.habilidades);
    });
    it('editar item da ficha só com habilidades: a edição cria as habilidades de dentro', async () => {
        const c = ctx();
        const args = { editar: 'Sharingan', habilidades: HABS };
        const r = await executarFerramenta('propor_habilidade', args, existente(), c);
        expect(r.ok).toBe(true);
        expect(c.feitos[0].edicao.chaves).toEqual([]);
        expect(c.feitos[0].edicao.filhas.criar.map(i => i.nome)).toEqual(['Genjutsu', 'Cópia Perfeita']);
        expect(r.mudancas.join()).toMatch(/Habilidade nova: \+ Genjutsu/);
        expect(args.habilidades).toBe(HABS);
    });
    it('editar item da ficha com outra mudança: o Poder muda e as habilidades vão no plano, não no item', async () => {
        const c = ctx();
        const r = await executarFerramenta('propor_habilidade', { editar: 'Sharingan', descricao: 'mudou', habilidades: HABS }, existente(), c);
        expect(r.ok).toBe(true);
        expect(c.feitos[0].objeto.habilidades).toBeUndefined();
        expect(c.feitos[0].edicao.chaves).toEqual(['descricao']);
        expect(c.feitos[0].edicao.filhas.criar).toHaveLength(2);
    });
});
