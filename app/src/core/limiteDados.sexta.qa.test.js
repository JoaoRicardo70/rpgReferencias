import { describe, it, expect, vi } from 'vitest';
import { textoLimitesDados, NIVEIS_LIMITE_DADOS } from './limiteDados';
import { normalizarMagia, DECLARACOES_CRIACAO } from './sextaFeiraCriacao';
import { executarFerramenta } from './sextaFeiraFerramentas';
import { montarInstrucaoSistema } from './sextaFeira';
import { nivelDoPedido } from './raciocinioSexta';

const semDados = (r) => r.avisos.filter(a => /^Sem dados de dano/.test(a));

describe('textoLimitesDados', () => {
    const texto = textoLimitesDados();
    const partes = texto.split(' · ');
    const parte = (rotulo) => partes.find(p => p.startsWith(`${rotulo} (`));

    it.each([
        ['Elementos Básicos', 50], ['Elementos Básicos Verdadeiros', 150], ['Elementos Avançados', 300],
        ['Elementos Avançados Verdadeiros', 750], ['Elementos Primordiais', 750], ['Elementos Primordiais Verdadeiros', 1250],
        ['Elementos Primordiais Absolutos', 1750], ['Elementos Astrais', 2500], ['Kekkei Genkai', 400], ['Kekkei Touta', 800],
    ])('%s com teto %i', (rotulo, teto) => {
        expect(parte(rotulo)).toBeDefined();
        expect(parte(rotulo).endsWith(` ${teto}`)).toBe(true);
    });
    it('uma parte por nivel', () => {
        expect(partes).toHaveLength(NIVEIS_LIMITE_DADOS.length);
    });
    it('exemplos de Verdadeiro e sem "Eter" duplicado', () => {
        expect(parte('Elementos Básicos Verdadeiros')).toContain('"Fogo Verdadeiro"');
        expect(parte('Elementos Avançados Verdadeiros')).toContain('"Solar Verdadeiro"');
        expect(texto).toContain('Ether');
        expect(texto).not.toMatch(/\bEter\b/);
    });
});

describe('normalizarMagia: aviso de tecnica sem dados', () => {
    it('Fogo (ataque padrao)', () => {
        expect(semDados(normalizarMagia({ nome: 'X', elemento: 'Fogo' })))
            .toEqual(['Sem dados de dano: o teto de Elementos Básicos é 50 (até 5d10).']);
    });
    it('Fogo Verdadeiro (saving)', () => {
        expect(semDados(normalizarMagia({ nome: 'X', elemento: 'Fogo Verdadeiro', tipoMecanica: 'saving' })))
            .toEqual(['Sem dados de dano: o teto de Elementos Básicos Verdadeiros é 150 (até 15d10).']);
    });
    it.each(['suporte', 'infusao'])('sem aviso para %s', (tipoMecanica) => {
        expect(semDados(normalizarMagia({ nome: 'X', elemento: 'Fogo', tipoMecanica }))).toEqual([]);
    });
    it.each(['Neutro', 'Artes Marciais', undefined])('sem aviso em elemento sem teto: %s', (elemento) => {
        expect(semDados(normalizarMagia({ nome: 'X', elemento }))).toEqual([]);
    });
    it('sem aviso quando ha dados', () => {
        expect(normalizarMagia({ nome: 'X', elemento: 'Fogo', dadosExtraQtd: 5, dadosExtraFaces: 10 }).avisos).toEqual([]);
    });
    it('dados acima do teto sao reduzidos, sem aviso de falta', () => {
        const r = normalizarMagia({ nome: 'X', elemento: 'Fogo Verdadeiro', dadosExtraQtd: 20, dadosExtraFaces: 10 });
        expect(r.objeto).toMatchObject({ dadosExtraQtd: 15, dadosExtraFaces: 10 });
        expect(r.avisos.some(a => /acima do limite/.test(a))).toBe(true);
        expect(semDados(r)).toEqual([]);
    });
});

describe('declaracao de propor_magia', () => {
    const decl = DECLARACOES_CRIACAO.find(d => d.name === 'propor_magia');
    it('descricao orienta Tecnica Elemental e traz a tabela', () => {
        expect(decl.description).toContain('Técnica Elemental');
        expect(decl.description).toContain('nunca habilidade/poder');
        expect(decl.description).toContain(textoLimitesDados());
    });
    it('elemento menciona Fogo Verdadeiro (individual e lote)', () => {
        expect(decl.parameters.properties.elemento.description).toContain('Fogo Verdadeiro');
        const lote = DECLARACOES_CRIACAO.find(d => d.name === 'propor_varias_magias');
        expect(lote.parameters.properties.itens.items.properties.elemento.description).toContain('Fogo Verdadeiro');
        expect(lote.parameters.properties.itens.items.properties).toHaveProperty('dadosExtraQtd');
        expect(lote.parameters.properties.itens.items.properties).toHaveProperty('dadosExtraFaces');
    });
});

describe('propor_varias_magias: instrucao de correcao', () => {
    const estado = () => ({
        meuNome: 'Ana', isMestre: true, minhaFicha: { poderes: [], inventario: [], ataquesElementais: [] }, personagens: {},
    });
    const rodar = async (itens) => {
        let n = 0;
        const registrarProposta = vi.fn(async () => `prop_${++n}`);
        const r = await executarFerramenta('propor_varias_magias', { itens }, estado(), { registrarProposta });
        return { r, registrarProposta };
    };
    const comDados = { nome: 'Brasa', elemento: 'Fogo', dadosExtraQtd: 5, dadosExtraFaces: 10 };

    it('acrescenta a frase quando algum cartao esta sem dados', async () => {
        const { r } = await rodar([comDados, { nome: 'Chama', elemento: 'Fogo' }]);
        expect(r.criados).toBe(2);
        expect(r.instrucao).toContain('corrija TODOS de uma vez');
        expect(r.instrucao).toContain('editar = id do cartão');
        expect(r.instrucao).toContain('"suporte"');
    });
    it('nao acrescenta quando todos tem dados, sao suporte ou sem teto', async () => {
        const { r } = await rodar([comDados, { nome: 'Luz', elemento: 'Fogo', tipoMecanica: 'suporte' }, { nome: 'Soco', elemento: 'Neutro' }]);
        expect(r.criados).toBe(3);
        expect(r.instrucao).not.toContain('corrija TODOS');
        expect(r.instrucao.endsWith('Nada foi gravado ainda.')).toBe(true);
    });
    it('o cartao sem dados pode ser corrigido pelo id, na mesma rodada', async () => {
        const cartoes = [];
        const registrarProposta = vi.fn(async (p) => {
            const id = `prop_${cartoes.length + 1}`;
            cartoes.push({ id, ...p, estado: 'nova' });
            return id;
        });
        const opcoes = { registrarProposta, cartoesDaConversa: () => cartoes };
        const lote = await executarFerramenta('propor_varias_magias', { itens: [{ nome: 'Chama', elemento: 'Fogo' }] }, estado(), opcoes);
        const r = await executarFerramenta('propor_magia', { editar: lote.cartoes[0].proposta, dadosExtraQtd: 5, dadosExtraFaces: 10 }, estado(), opcoes);
        expect(r.ok).toBe(true);
        expect(cartoes[1].substitui).toBe('prop_1');
        expect(cartoes[1].objeto).toMatchObject({ dadosExtraQtd: 5, dadosExtraFaces: 10 });
        expect(r.ajustes.filter(a => /^Sem dados/.test(a))).toEqual([]);
    });
});

describe('prompt do sistema', () => {
    it('traz TIPO CERTO e DADOS', () => {
        const p = montarInstrucaoSistema({ contextoFicha: '' });
        expect(p).toContain('TIPO CERTO:');
        expect(p).toContain('DADOS:');
        expect(p).toContain('nunca habilidade/poder');
    });
});

describe('nivelDoPedido', () => {
    it.each(['transcreva a aba Elementos Básicos', 'Transcrever as abas', 'pode fazer a transcrição'])('%s -> profundo', (m) => {
        expect(nivelDoPedido(m)).toBe('profundo');
    });
    it('respeita a preferencia fixada', () => {
        expect(nivelDoPedido('transcreva a aba Elementos Básicos', { preferencia: 'rapido' })).toBe('rapido');
    });
});
