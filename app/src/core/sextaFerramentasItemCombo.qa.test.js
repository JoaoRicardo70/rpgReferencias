import { describe, it, expect, vi } from 'vitest';
import { executarFerramenta } from './sextaFeiraFerramentas';
import { lerAjuste } from './criacaoGuiada';

const ficha = () => ({
    vida: { base: 5000000, atual: 5000000 }, forca: { base: 1000000 }, mana: { base: 50000000, atual: 50000000 },
    poderes: [{
        id: 'p1', nome: 'Impacto', categoria: 'poder', uso: 'ataque', dadosQtd: 2, dadosFaces: 10, alcance: 3, custoPercentual: 10, empurrao: 3,
        aoAcertar: [{ tipo: 'curarAtacante', modo: 'percMax', valor: 5 }], aplicaEstados: [{ id: 'sangrando', stacks: 1, duracao: '2' }], efeitos: [{ atributo: 'acerto', propriedade: 'base', valor: '2' }],
    }],
    inventario: [
        { id: 'i1', nome: 'Anel Velho', tipo: 'artefato', raridade: 'rara', efeitosPassivos: [{ atributo: 'acerto', propriedade: 'base', valor: '3' }] },
        { id: 'i2', nome: 'Adaga Fria', tipo: 'arma', armaTipo: 'adaga', raridade: 'rara', dadosQtd: 2, dadosFaces: 20, alcance: 1, aoAcertar: [{ tipo: 'curarAtacante', modo: 'percMax', valor: 5 }] },
    ],
    combos: [], followUps: [], ataquesElementais: [], passivas: [], seresSelados: [], combate: {},
});
const estado = (over = {}) => ({
    meuNome: 'Ana', isMestre: false, minhaFicha: ficha(), personagens: { Bruno: ficha() }, resumoTurnoMapa: { ordem: [] },
    cenario: { ativa: 'c', lista: { c: {} } }, feedCombate: [], capitulosPresente: [], capitulosFuturo: [], ...over,
});
async function propor(ferramenta, args, est = estado()) {
    const registrarProposta = vi.fn(async () => 'prop');
    const r = await executarFerramenta(ferramenta, args, est, { registrarProposta });
    return { r, p: registrarProposta.mock.calls[0]?.[0], registrarProposta };
}
// Como o chat faz: lê o ajuste no objeto da ficha e manda como edição.
async function ajustar(texto, tipo, ferramenta, id) {
    const f = ficha();
    const objeto = [...f.poderes, ...f.inventario].find(x => x.id === id);
    const a = lerAjuste(texto, tipo, objeto);
    return propor(ferramenta, { ...a.args, editar: id }, estado({ minhaFicha: f }));
}

describe('edição de algo que já está na ficha', () => {
    it.each([
        ['tira o roubo de vida', 'poder', 'propor_habilidade', 'p1', 'aoAcertar'],
        ['tira o sangrando', 'poder', 'propor_habilidade', 'p1', 'aplicaEstados'],
        ['tira o empurrão', 'poder', 'propor_habilidade', 'p1', 'empurrao'],
        ['tira o roubo de vida', 'item', 'propor_item', 'i2', 'aoAcertar'],
    ])('"%s" em %s remove o campo', async (texto, tipo, ferramenta, id, campo) => {
        const { r, p } = await ajustar(texto, tipo, ferramenta, id);
        expect(r.erro).toBeUndefined();
        expect(p.edicao.id).toBe(id);
        expect(p.objeto[campo] || []).toHaveLength(0);
        expect(p.objeto.nome).toBeTruthy();
    });

    it.each([['i1', 'propor_item', 'item', 'efeitosPassivos'], ['p1', 'propor_habilidade', 'poder', 'efeitos']])('%s: "tira o bônus de acerto" via %s', async (id, ferramenta, tipo, campo) => {
        const { p } = await ajustar('tira o bônus de acerto', tipo, ferramenta, id);
        expect(p.objeto[campo]).toEqual([]);
    });

    it('"mais forte" em arma sobe os dados e preserva o resto', async () => {
        const { p } = await ajustar('mais forte', 'item', 'propor_item', 'i2');
        expect(p.objeto).toMatchObject({ nome: 'Adaga Fria', dadosQtd: 3, dadosFaces: 20, armaTipo: 'adaga', raridade: 'rara' });
        expect(p.objeto.aoAcertar).toHaveLength(1);
    });

    it('"empurra 4 casas" em poder mantém o que não foi pedido', async () => {
        const { p } = await ajustar('empurra 4 casas', 'poder', 'propor_habilidade', 'p1');
        expect(p.objeto).toMatchObject({ empurrao: 4, dadosQtd: 2 });
        expect(p.objeto.aoAcertar).toHaveLength(1);
        expect(p.objeto.aplicaEstados).toHaveLength(1);
    });

    it('a edição não altera a ficha original', async () => {
        const est = estado();
        const antes = JSON.stringify(est);
        await propor('propor_item', { editar: 'i2', raridade: 'lendaria' }, est);
        expect(JSON.stringify(est)).toBe(antes);
    });
});

describe('permissões jogador x Mestre', () => {
    const casos = [
        ['propor_item', { nome: 'E', tipo: 'arma' }],
        ['propor_combo', { nome: 'C', iniciador: { nome: 'Soco' }, passos: [{ nome: 'Chute' }] }],
        ['propor_follow_up', { nome: 'F', acao: 'reacao' }],
    ];

    it.each(casos)('%s: jogador cria para si', async (ferramenta, args) => {
        const { r, p } = await propor(ferramenta, args);
        expect(r.ok).toBe(true);
        expect(p.alvo).toBe('Ana');
    });

    it.each(casos)('%s: jogador não cria para outro', async (ferramenta, args) => {
        const { r, registrarProposta } = await propor(ferramenta, { ...args, alvo: 'Bruno' });
        expect(r.erro).toBeTruthy();
        expect(registrarProposta).not.toHaveBeenCalled();
    });

    it.each(casos)('%s: Mestre cria para outro', async (ferramenta, args) => {
        const { p } = await propor(ferramenta, { ...args, alvo: 'Bruno' }, estado({ isMestre: true }));
        expect(p.alvo).toBe('Bruno');
    });

    it('Tier List: jogador é recusado, Mestre monta', async () => {
        const args = { ranks: [{ nome: 'Bruno', rank: 'S' }] };
        const j = await propor('propor_tier_list', args);
        expect(j.r.erro).toMatch(/Mestre/);
        expect(j.registrarProposta).not.toHaveBeenCalled();
        const m = await propor('propor_tier_list', args, estado({ isMestre: true }));
        expect(m.p.objeto.ranks).toEqual([expect.objectContaining({ nome: 'Bruno', rank: 'S' })]);
    });
});
