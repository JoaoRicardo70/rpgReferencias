import { describe, it, expect, vi } from 'vitest';
import { executarFerramenta } from './sextaFeiraFerramentas.js';
import { aplicarMudancas } from './edicaoSexta.js';
import { aplicarEdicaoNaLista } from './edicaoFilhas.js';
import { verificarPedidoDeEdicao } from './pedidoEdicao.js';

const base = (over) => ({
    id: 1, nome: 'Corte do Heroi', descricao: 'antiga', categoria: 'habilidade', vertente: '', elemento: '', elementosAfetados: '',
    ativa: false, efeitos: [], efeitosPassivos: [], imagemUrl: '', dadosQtd: 0, dadosFaces: 20, custoPercentual: 0, alcance: 1, area: 0,
    armaVinculada: '', pasta: 'Neutro', tipoAcao: 'padrao', notasIA: '', maestria: 0, maestriaRequerida: 0, ...over,
});
const ITEM = base({
    uso: 'direto',
    direto: { alvo: 'varios', maxAlvos: 3, dano: { valor: '4d10' }, empurrao: 3, estados: [{ id: 'sangrando', stacks: 2, teste: { atributo: 'sabedoria', cd: 15 } }] },
    nasceDe: { tipo: 'poder', id: '7', nome: 'Aura' },
    requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: '7', nome: 'Aura' } }, { tipo: 'arma', id: 'a1', nome: 'Lamina' }, { tipo: 'contador', id: 'c1', nome: 'Cargas', minimo: 2 }],
    requisitosLiberados: true,
});
const EXPANSAO = base({ categoria: 'expansao', expansao: { tipo: 'fechada', areaBase: 20, continuaAposDerrota: true, invertida: true, efeitosInimigos: { alvo: 'um', dano: { valor: '2d6' } } } });
const SIMPLES = base({ dominioSimples: { raio: 3, absorve: true } });
const CAMPOS = ['uso', 'direto', 'nasceDe', 'requisitos', 'requisitosLiberados', 'expansao', 'dominioSimples'];

const rodar = async (item, args) => {
    const cartoes = [];
    const ficha = { poderes: [JSON.parse(JSON.stringify(item))], contadores: [{ id: 'c1', nome: 'Cargas' }] };
    const estado = { meuNome: 'Heroi', isMestre: true, minhaFicha: ficha, personagens: {}, cenario: {}, feedCombate: [] };
    const r = await executarFerramenta('propor_habilidade', { editar: item.nome, ...args }, estado, {
        cartoesDaConversa: () => cartoes, registrarProposta: async (p) => { cartoes.push({ id: `p${cartoes.length}`, estado: 'nova', ...p }); return `p${cartoes.length - 1}`; },
    });
    return { r, ficha, ed: cartoes[0]?.edicao, final: cartoes[0]?.objeto };
};

describe('editar só a descrição não mexe nos campos novos', () => {
    it.each([['uso direto', ITEM], ['expansão invertida', EXPANSAO], ['domínio simples', SIMPLES]])('%s', async (_, item) => {
        const { r, ed, final, ficha } = await rodar(item, { descricao: 'nova' });
        expect(r.ok).toBe(true);
        expect(ed.chaves).toEqual(['descricao']);
        CAMPOS.forEach(k => expect(final[k], k).toEqual(item[k]));
        const pedido = verificarPedidoDeEdicao({ tipo: 'poder', objeto: final, edicao: ed }, ficha);
        expect(pedido.chaves).toEqual(['descricao']);
    });
});

describe('mandar um campo muda só ele, e desfazer volta', () => {
    it.each([
        ['uso', ITEM, { uso: 'ataque' }, ['uso']],
        ['direto', ITEM, { direto: { alvo: 'um', dano: { valor: '9d10' } } }, ['direto']],
        ['nasceDe', ITEM, { nasceDe: { tipo: 'tecnica', nome: 'Raio' } }, ['nasceDe']],
        ['requisitos', ITEM, { requisitos: [{ tipo: 'desarmado' }] }, ['requisitos']],
        ['expansao', EXPANSAO, { expansao: { tipo: 'aberta', areaBase: 30 } }, ['expansao']],
        ['dominioSimples', SIMPLES, { dominioSimples: { raio: 5, absorve: true } }, ['dominioSimples']],
    ])('%s', async (_, item, args, chaves) => {
        const { r, ed, final } = await rodar(item, args);
        expect(r.ok).toBe(true);
        expect(ed.chaves).toEqual(chaves);
        CAMPOS.filter(k => !chaves.includes(k)).forEach(k => expect(final[k], k).toEqual(item[k]));
        const aplicado = aplicarEdicaoNaLista([item], { id: 1, valores: ed.depois, chaves: ed.chaves, aplicarItem: aplicarMudancas, agora: 1 }).lista;
        const volta = aplicarEdicaoNaLista(aplicado, { id: 1, valores: ed.antes, chaves: ed.chaves, desfazer: true, aplicarItem: aplicarMudancas, agora: 1 }).lista[0];
        const { editadoEm, ...resto } = volta;
        expect(resto).toEqual(item);
    });
});

// Possíveis defeitos: estes testes descrevem o comportamento esperado.
describe('desligar um campo pela edição', () => {
    it.each([
        ['uso volta para ligar', ITEM, { uso: 'ligar' }, 'uso'],
        ['requisitos = []', ITEM, { requisitos: [] }, 'requisitos'],
        ['dominioSimples ativo:false', SIMPLES, { dominioSimples: { ativo: false } }, 'dominioSimples'],
    ])('%s', async (_, item, args, campo) => {
        const { r, final } = await rodar(item, args);
        expect(r.erro).toBeUndefined();
        expect(final[campo]).toBeUndefined();
    });
});

describe('mandar o campo "completo" pelo esquema não perde o que o esquema não tem', () => {
    it('mudar a área mantém a barreira invertida', async () => {
        const { final } = await rodar(EXPANSAO, { expansao: { tipo: 'fechada', areaBase: 30, continuaAposDerrota: true, efeitosInimigos: { dano: { valor: '2d6' } } } });
        expect(final.expansao.invertida).toBe(true);
    });
    it('mudar o dano do uso direto mantém o empurrão', async () => {
        const { final } = await rodar(ITEM, { direto: { alvo: 'varios', maxAlvos: 3, dano: { valor: '9d10' }, estados: [{ id: 'sangrando', stacks: 2 }] } });
        expect(final.direto.empurrao).toBe(3);
    });
});
