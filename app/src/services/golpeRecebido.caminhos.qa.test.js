import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
    aplicarDanoDireto: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));
vi.mock('./empurrao', () => ({ pedirEmpurrao: vi.fn(() => []) }));

import useStore from '../stores/useStore';
import { salvarCamposPersonagem } from './firebase-sync';
import { aplicarDanoEmPersonagem, gravarVidaDoAlvo } from './danoAlvo';
import { criarPosGolpe } from './posGolpe';
import { aplicarDanoRapidoNaMesa } from './danoRapidoMesa';
import { aplicarEfeitosDaHabilidade } from './habilidadesEfeitos';
import { normalizarHabilidade } from '../core/habilidadesPoder';
import { normalizarGatilhos } from '../core/gatilhos';
import { FATOR_EXIBICAO_VITAIS as F } from '../core/vitals';

const vital = (atual = 0) => ({ base: 100000000, atual });
const ficha = (condicao) => ({
    vida: { base: 100000000, atual: 100000 * F }, mana: vital(), aura: vital(), chakra: vital(), corpo: vital(),
    inventario: [], passivas: [], combate: {},
    poderes: [{
        id: 1, nome: 'Absorver', ativa: true,
        gatilhos: normalizarGatilhos([{ id: 'g', nome: 'A', evento: { tipo: 'atingido' }, condicoes: [condicao], acoes: [{ tipo: 'restaurarEnergia', energia: 'mana', modo: 'fixo', valor: 50 }] }]).gatilhos,
    }],
});
const atacante = () => ({ vida: { base: 100000000, atual: 100000 * F }, poderes: [], inventario: [], passivas: [], combate: {} });
const manaGravada = () => salvarCamposPersonagem.mock.calls.filter(c => c[0] === 'Vilao' && c[1]['mana/atual'] !== undefined).map(c => c[1]['mana/atual']);
const montar = (condicao = 'golpe_recebido:fogo') => {
    const heroi = ficha(condicao); const vilao = ficha(condicao); const aliado = atacante();
    useStore.setState({ meuNome: 'Heroi', isMestre: true, minhaFicha: heroi, personagens: { Heroi: heroi, Vilao: vilao, Aliado: aliado }, cenario: {}, divisorPoderMesa: 1 });
};
const eu = () => useStore.getState().minhaFicha;
const vilao = () => useStore.getState().personagens.Vilao;

beforeEach(() => vi.clearAllMocks());

describe('services/danoAlvo', () => {
    const bater = (elemento) => aplicarDanoEmPersonagem('Vilao', vilao(), 100, 100 * F, { elemento, golpe: { nivel: 'normal' } });
    it('o elemento da opcao chega na condicao', () => {
        montar(); bater('fogo');
        expect(manaGravada()).toEqual([50 * F]);
    });
    it.each(['raio', null])('elemento %s nao dispara', (el) => {
        montar(); bater(el);
        expect(manaGravada()).toEqual([]);
    });
    it('sem golpe nao vale', () => {
        montar(); aplicarDanoEmPersonagem('Vilao', vilao(), 100, 100 * F, { elemento: 'fogo' });
        expect(manaGravada()).toEqual([]);
    });
});

describe('golpe de Ataque (posGolpe -> gravarVidaDoAlvo)', () => {
    it.each([['golpe_recebido:dano:energetico'], ['golpe_recebido:tipo:projetil'], ['golpe_recebido:fogo']])('%s', (condicao) => {
        montar(condicao);
        const pos = criarPosGolpe({ tiposDano: ['energetico'], tipoGolpe: 'projetil', nomeAtacante: 'Aliado' });
        gravarVidaDoAlvo('pj:Vilao', { isPersonagem: true, personagemNome: 'Vilao', nome: 'Vilao', ficha: vilao() }, 99900 * F, { elemento: 'fogo', golpe: pos.golpe() });
        expect(manaGravada()).toEqual([50 * F]);
    });
});

describe('services/danoRapidoMesa', () => {
    const rapido = (nome, elemento, extras) => aplicarDanoRapidoNaMesa(
        { meuNome: 'Heroi', minhaFicha: eu(), updateFicha: useStore.getState().updateFicha },
        { nome, ficha: useStore.getState().personagens[nome] }, 100, elemento, null, 0, null, false, false, extras);
    it('em mim: elemento', () => {
        montar(); rapido('Heroi', 'fogo');
        expect(eu().mana.atual).toBe(50 * F);
    });
    it('em mim: outro elemento nao dispara', () => {
        montar(); rapido('Heroi', 'raio');
        expect(eu().mana.atual).toBe(0);
    });
    it('em outro personagem: elemento', () => {
        montar(); rapido('Vilao', 'fogo');
        expect(manaGravada()).toEqual([50 * F]);
    });
    it('Tipo de Dano em extras.tiposDano', () => {
        montar('golpe_recebido:dano:energetico'); rapido('Heroi', '', { tiposDano: ['energetico'] });
        expect(eu().mana.atual).toBe(50 * F);
    });
});

describe('services/habilidadesEfeitos', () => {
    const usar = (alvo, dano) => aplicarEfeitosDaHabilidade({
        hab: normalizarHabilidade({ id: 'h', nome: 'Bola', tipo: 'acao', alvo: 'um', dano }), poder: { id: 'p' }, alvos: [alvo],
        usuario: { nome: 'Aliado', souEuMesmo: false, comoMestre: true, updateFicha: vi.fn(), salvar: vi.fn() },
    });
    it('alvo remoto: elemento', () => {
        montar(); usar('Vilao', { valor: '100', elemento: 'fogo' });
        expect(manaGravada()).toEqual([50 * F]);
    });
    it('alvo remoto: outro elemento nao dispara', () => {
        montar(); usar('Vilao', { valor: '100', elemento: 'raio' });
        expect(manaGravada()).toEqual([]);
    });
    it('alvo local (eu): elemento', () => {
        montar(); usar('Heroi', { valor: '100', elemento: 'fogo' });
        expect(eu().mana.atual).toBe(50 * F);
    });
    it('alvo local (eu): Tipo de Dano da Habilidade', () => {
        montar('golpe_recebido:dano:energetico'); usar('Heroi', { valor: '100', tiposDano: ['energetico'] });
        expect(eu().mana.atual).toBe(50 * F);
    });
});
