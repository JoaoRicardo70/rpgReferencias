import { describe, it, expect, vi } from 'vitest';
import { normalizarMagia, normalizarProposta, DECLARACOES_CRIACAO } from './sextaFeiraCriacao';
import { executarFerramenta } from './sextaFeiraFerramentas';
import { montarInstrucaoSistema } from './sextaFeira';

const RE_CUSTO = /^Custo .*% passa de 100%/;
const avisosCusto = (lista) => (lista || []).filter(a => RE_CUSTO.test(a));
// Neutro: sem faixa de custo padrão (core/custoPadrao.js), então o custo mandado é o que vale e o teto de 100% é testado.
const tec = (extra) => ({ nome: 'Brasa', elemento: 'Neutro', dadosExtraQtd: 5, dadosExtraFaces: 10, ...extra });

const estado = (ataquesElementais = []) => ({
    meuNome: 'Ana', isMestre: true, minhaFicha: { poderes: [], inventario: [], ataquesElementais }, personagens: {},
});
const mesa = () => {
    const cartoes = [];
    const registrarProposta = vi.fn(async (p) => {
        const id = `prop_${cartoes.length + 1}`;
        cartoes.push({ id, ...p, estado: 'nova' });
        return id;
    });
    return { cartoes, opcoes: { registrarProposta, cartoesDaConversa: () => cartoes } };
};

describe('normalizarMagia: custoValor', () => {
    it.each([0, 9, 30, 100])('%s fica igual, sem aviso', (v) => {
        const r = normalizarMagia(tec({ custoValor: v }));
        expect(r.objeto.custoValor).toBe(v);
        expect(avisosCusto(r.avisos)).toEqual([]);
    });
    it.each([100.5, 58320, '58320', 1e20])('%s vira o custo padrão (20%%), com um aviso', (v) => {
        const r = normalizarMagia(tec({ custoValor: v }));
        expect(r.objeto.custoValor).toBe(20);
        expect(avisosCusto(r.avisos)).toHaveLength(1);
        expect(r.valido).toBe(true);
    });
    it('texto do aviso', () => {
        expect(avisosCusto(normalizarMagia(tec({ custoValor: 58320 })).avisos)[0].startsWith('Custo 58320% passa de 100%')).toBe(true);
    });
    it.each([undefined, null, '', 'abc', -5, NaN])('%s vira 0, sem aviso', (v) => {
        const r = normalizarMagia(tec({ custoValor: v }));
        expect(r.objeto.custoValor).toBe(0);
        expect(avisosCusto(r.avisos)).toEqual([]);
    });
    it('renormalizar o objeto ja limitado nao avisa de novo', () => {
        const um = normalizarMagia(tec({ custoValor: 58320 })).objeto;
        expect(avisosCusto(normalizarMagia(um).avisos)).toEqual([]);
    });
    it('Tecnica dentro de NPC tambem e limitada', () => {
        const r = normalizarProposta('npc', { nome: 'Oni', magias: [tec({ custoValor: 58320 })] });
        expect(r.objeto.magias[0].custoValor).toBe(20);
    });
});

describe('declaracoes e prompt', () => {
    it('propor_magia: PORCENTAGEM e pontos', () => {
        const d = DECLARACOES_CRIACAO.find(x => x.name === 'propor_magia').parameters.properties.custoValor.description;
        expect(d).toContain('PORCENTAGEM');
        expect(d).toContain('pontos');
    });
    it('prompt do sistema', () => {
        expect(montarInstrucaoSistema({ contextoFicha: '' })).toContain('CUSTO de Técnica Elemental é % da energia');
    });
});

describe('propor_varias_magias: instrucao de custo', () => {
    const rodar = async (itens) => executarFerramenta('propor_varias_magias', { itens }, estado(), mesa().opcoes);

    it('acrescenta quando algum cartao passou de 100%', async () => {
        const r = await rodar([tec({ custoValor: 10 }), tec({ nome: 'Chama', custoValor: 58320 })]);
        expect(r.criados).toBe(2);
        expect(r.instrucao).toContain('custo acima de 100%');
        expect(r.instrucao).toContain('PORCENTAGEM');
        expect(r.instrucao).toContain('editar = id do cartão');
    });
    it('nao acrescenta quando todos ficam ate 100%', async () => {
        const r = await rodar([tec({ custoValor: 0 }), tec({ nome: 'Chama', custoValor: 100 })]);
        expect(r.instrucao).not.toContain('custo acima de 100%');
        expect(r.instrucao.endsWith('Nada foi gravado ainda.')).toBe(true);
    });
    it('o cartao pode ser corrigido pelo id, sem novo aviso', async () => {
        const m = mesa();
        const lote = await executarFerramenta('propor_varias_magias', { itens: [tec({ custoValor: 58320 })] }, estado(), m.opcoes);
        const r = await executarFerramenta('propor_magia', { editar: lote.cartoes[0].proposta, custoValor: 15 }, estado(), m.opcoes);
        expect(r.ok).toBe(true);
        expect(m.cartoes[1].substitui).toBe('prop_1');
        expect(m.cartoes[1].objeto.custoValor).toBe(15);
        expect(avisosCusto(r.ajustes)).toEqual([]);
    });
});

describe('edicao de Tecnica que ja esta na ficha com custo acima de 100', () => {
    const naFicha = () => [{ ...normalizarMagia(tec({})).objeto, id: 'm1', custoValor: 250 }];

    it('editar outro campo nao mexe no custo', async () => {
        const m = mesa();
        const r = await executarFerramenta('propor_magia', { editar: 'm1', descricao: 'Nova' }, estado(naFicha()), m.opcoes);
        expect(r.ok).toBe(true);
        expect(m.cartoes[0].objeto.custoValor).toBe(250);
        expect(m.cartoes[0].edicao.chaves).not.toContain('custoValor');
    });
    it('editar outro campo nao avisa que o custo ficou 100%', async () => {
        const m = mesa();
        const r = await executarFerramenta('propor_magia', { editar: 'm1', descricao: 'Nova' }, estado(naFicha()), m.opcoes);
        expect(avisosCusto(r.ajustes)).toEqual([]);
        expect(avisosCusto(m.cartoes[0].avisos)).toEqual([]);
    });
});
