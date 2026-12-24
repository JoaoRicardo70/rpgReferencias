import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useStore from '../stores/useStore';
import { enviarParaFeed } from './firebase-sync';
import { abrirPedidoDeDefesa, resolverPendentes, lerPendentes } from './escolhaDefesa';
import { absorverGastoDoGolpe } from './absorverGasto';

vi.mock('./firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCenarioCompleto: vi.fn() }));
vi.mock('./gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

const ef = (atributo, valor) => ({ atributo, propriedade: 'base', valor });
const ficha = (efeitos = [], extra = {}) => ({ poderes: [], inventario: [], passivas: [{ nome: 'P', efeitos }], vida: { atual: 10 }, ...extra });
const arco = { inventario: [{ id: 'a', tipo: 'arma', armaTipo: 'arco', equipado: true }] };
const enviados = () => enviarParaFeed.mock.calls.map(c => c[0]);
const frasesDesvio = () => enviados().filter(e => String(e.texto || '').startsWith('🏹'));

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); vi.spyOn(Math, 'random').mockReturnValue(0.95); });
afterEach(() => vi.restoreAllMocks());

function golpe({ atacante, nomes = ['Aliado'], alvo = ficha([ef('desviar_projetil', 15)]) }) {
    useStore.setState({ mesaId: 'm', meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, feedCombate: [], minhaFicha: atacante, personagens: { Aliado: alvo }, cenario: { ativa: 'default', lista: { default: { escala: 1.5 } } } });
    expect(abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 1, nome: 'Heroi', acertoTotal: 999999, areaEf: nomes.length > 1 ? 3 : 0 }, itens: nomes.map(nome => ({ nome })), fichaAtacante: atacante, poderAtacante: null })).toBe(true);
    const id = lerPendentes()[0].id;
    resolverPendentes([{ tipo: 'sistema', nome: 'Aliado', defesaEscolha: { id, alvo: 'Aliado', escolha: 'evasiva' } }]);
    return enviados().find(e => e.tipo === 'acerto').alvosArea;
}

describe('escolhaDefesa: desviar de projetil', () => {
    it('publica a frase do desvio e o alvo nao e atingido', () => {
        const [item] = golpe({ atacante: ficha([], arco) });
        expect(item).toMatchObject({ nome: 'Aliado', acertou: false, desviou: true });
        expect(frasesDesvio().map(e => e.texto)).toEqual(['🏹 Aliado desviou do projétil de Heroi.']);
    });
    it('golpe corpo a corpo: sem desvio', () => {
        const [item] = golpe({ atacante: ficha() });
        expect(item.acertou).toBe(true);
        expect(frasesDesvio()).toEqual([]);
    });
    it('falhou no teste: atingido', () => {
        Math.random.mockReturnValue(0);
        const [item] = golpe({ atacante: ficha([], arco) });
        expect(item.acertou).toBe(true);
        expect(frasesDesvio()).toEqual([]);
    });
    it('o atacante pego na propria area nao desvia', () => {
        const atacante = ficha([ef('desviar_projetil', 1)], arco);
        const itens = golpe({ atacante, nomes: ['Heroi', 'Aliado'] });
        const eu = itens.find(i => i.nome === 'Heroi');
        expect(eu.acertou).toBe(true);
        expect('desviou' in eu).toBe(false);
        expect(frasesDesvio()).toHaveLength(1);
    });
});

const vital = (atual) => ({ base: 1000000, atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' });
function absorver(efeitosDoAtacante) {
    const personagem = (x, extra = {}) => ({ posicoes: { c1: { x, y: 0, z: 0 } }, poderes: [], vida: vital(500000), mana: vital(1000), aura: vital(1000), chakra: vital(1000), corpo: vital(1000), ...extra });
    useStore.setState({ meuNome: 'Heroi', personagens: { Aliado: personagem(0, { poderes: [{ id: 'd', nome: 'Barreira', categoria: 'habilidade', ativa: true, dominioSimples: { raio: 3, absorve: true } }] }) }, cenario: { ativa: 'c1', combates: { c1: { ativo: true, rodada: 1, iniciadoEm: 5 } }, tokensOcultos: [] } });
    absorverGastoDoGolpe([{ key: 'aura', valor: 5000 }], { atacante: 'Heroi', fichaAtacante: personagem(1, { passivas: [{ nome: 'P', efeitos: efeitosDoAtacante }] }) });
    return enviados()[0];
}

describe('absorverGasto: energia escondida vira segredo', () => {
    it('com esconder_aura o texto publico nao cita a Aura', () => {
        const f = absorver([ef('esconder_aura', 1)]);
        expect(f.texto).toBe('🌀 A energia do golpe foi absorvida por alguém.');
        expect(f.textoMestre).toContain('de Aura');
    });
    it('sem o efeito (ou escondendo outra) segue publico', () => {
        const f = absorver([ef('esconder_mana', 1)]);
        expect(f.texto).toContain('de Aura');
        expect(f.textoMestre).toBeUndefined();
    });
});
